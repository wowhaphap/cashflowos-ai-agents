import 'server-only'
import { supabase, supabaseConfigured } from './supabase'
import { sendMessage, sendWithButtons } from './telegram'
import { todayISO, type Rec } from './records'

// The team game. Points are earned for real work (tasks, payments, receipts, bot
// use, event milestones), spent in the rewards shop, and drive the 3D stage.
// Every award has a `ref` so the same piece of work never pays twice.

export type PointRules = {
  task_on_time: number; task_late: number; invoice_paid: number; bill_paid: number
  receipt: number; bot_action: number; bot_daily_cap: number; milestone: number
}
export const DEFAULT_RULES: PointRules = {
  task_on_time: 20, task_late: 5, invoice_paid: 30, bill_paid: 15,
  receipt: 5, bot_action: 2, bot_daily_cap: 10, milestone: 50,
}
export const RULE_LABELS: Record<keyof PointRules, string> = {
  task_on_time: 'Task done on time', task_late: 'Task done late', invoice_paid: 'Invoice marked paid',
  bill_paid: 'Bill marked paid', receipt: 'Receipt filed', bot_action: 'Bot action',
  bot_daily_cap: 'Bot points max per day', milestone: 'Event milestone',
}

export const MILESTONES = [
  { key: 'budget', label: 'Budget approved' },
  { key: 'venue', label: 'Venue booked' },
  { key: 'artist', label: 'Artist confirmed' },
  { key: 'show', label: 'Show day done' },
] as const

export type Settings = { rules: PointRules; levelSize: number }

export async function getSettings(): Promise<Settings> {
  if (!supabaseConfigured) return { rules: DEFAULT_RULES, levelSize: 200 }
  const { data } = await supabase.from('game_settings').select('*').eq('id', 1).maybeSingle()
  return {
    rules: { ...DEFAULT_RULES, ...(data?.points ?? {}) },
    levelSize: Math.max(10, Number(data?.level_size) || 200),
  }
}

export const levelFor = (earned: number, size: number) => ({
  level: Math.floor(Math.max(0, earned) / size) + 1,
  into: Math.max(0, earned) % size,
  size,
})

// ---------------------------------------------------------------- awarding

/** Give points once. A repeated `ref` is silently ignored. Returns points given (0 if not). */
export async function award(a: {
  userId: number; points: number; kind: string; reason: string; ref: string; recordId?: number | null
}): Promise<number> {
  if (!supabaseConfigured || !a.userId || a.points <= 0) return 0
  const { data, error } = await supabase
    .from('game_points')
    .upsert(
      { user_id: a.userId, points: a.points, kind: a.kind, reason: a.reason, ref: a.ref, record_id: a.recordId ?? null },
      { onConflict: 'ref', ignoreDuplicates: true },
    )
    .select('id')
  if (error) { console.warn('[game] award failed:', error.message); return 0 }
  return data && data.length ? a.points : 0
}

async function userIdForTelegram(tg: unknown): Promise<number | null> {
  const id = String(tg ?? '').trim()
  if (!/^-?\d+$/.test(id)) return null
  const { data } = await supabase.from('app_users').select('id').eq('telegram_id', id).eq('active', true).maybeSingle()
  return data?.id ?? null
}

const startOfTodaySG = () => new Date(`${todayISO()}T00:00:00+08:00`).toISOString()

/** Points for a task, invoice or bill a person marked done/paid. */
export async function awardForDone(userId: number, rec: Pick<Rec, 'id' | 'title' | 'category' | 'due_date'>, via: 'app' | 'bot' = 'app') {
  const { rules } = await getSettings()
  if (rec.category === 'task') {
    const onTime = !rec.due_date || rec.due_date >= todayISO()
    return award({
      userId, kind: 'task', recordId: rec.id, ref: `task:${rec.id}`,
      points: onTime ? rules.task_on_time : rules.task_late,
      reason: `${onTime ? 'Task done' : 'Task done (late)'}: ${rec.title}${via === 'bot' ? ' (bot)' : ''}`,
    })
  }
  if (rec.category === 'cash_in') {
    return award({ userId, kind: 'invoice', recordId: rec.id, ref: `paid:${rec.id}`, points: rules.invoice_paid, reason: `Invoice paid: ${rec.title}` })
  }
  if (rec.category === 'cash_out') {
    return award({ userId, kind: 'bill', recordId: rec.id, ref: `paid:${rec.id}`, points: rules.bill_paid, reason: `Bill paid: ${rec.title}` })
  }
  return 0
}

/**
 * Called once after any robot/bot action runs (lib/actions.ts executeClaimed).
 * Credits the Telegram user who asked for it. Never throws.
 */
export async function awardForAction(row: { id: number; agent_key: string; payload: any; notify_chat_id: number | null; approver_chat_id: number | null }, result: any) {
  try {
    if (!supabaseConfigured) return
    const tg = row.payload?.by_tg ?? row.payload?.uploaded_by_chat_id ?? row.notify_chat_id ?? row.approver_chat_id
    const userId = await userIdForTelegram(tg)
    if (!userId) return
    const { rules } = await getSettings()
    const key = row.agent_key

    if ((key === 'vault' || key === 'expense') && result?.record_id) {
      await award({ userId, kind: 'receipt', recordId: result.record_id, ref: `receipt:${result.record_id}`, points: rules.receipt, reason: `Receipt filed: ${result.title || ''}` })
      return
    }
    if ((key === 'mark-paid' || key === 'complete-task') && result?.record_id) {
      await awardForDone(userId, { id: result.record_id, title: result.title, category: result.category, due_date: result.due_date ?? null }, 'bot')
      return
    }
    if (['add-task', 'add-lead', 'log-cash-in', 'lead-status'].includes(key)) {
      // Daily cap on bot points so chatting can't out-earn real work.
      const { data } = await supabase
        .from('game_points').select('points').eq('user_id', userId).eq('kind', 'bot').gte('created_at', startOfTodaySG())
      const today = (data ?? []).reduce((s, r) => s + Number(r.points || 0), 0)
      const pts = Math.min(rules.bot_action, Math.max(0, rules.bot_daily_cap - today))
      if (pts > 0) await award({ userId, kind: 'bot', points: pts, ref: `bot:${row.id}`, reason: `Bot: ${key.replace('-', ' ')}` })
    }
  } catch (e: any) {
    console.warn('[game] awardForAction failed:', e?.message)
  }
}

// ---------------------------------------------------------------- reading

export type Player = {
  id: number; name: string; email: string
  earned: number; week: number; spent: number; balance: number
  level: number; into: number; size: number
}

/** Monday 00:00 Singapore time of the week `weeksAgo` back, as ISO. */
export function weekStartISO(weeksAgo = 0) {
  const d = todayISO()
  const today = new Date(`${d}T00:00:00+08:00`)
  const dow = (new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7 // Mon = 0, on the Singapore calendar
  return new Date(today.getTime() - (dow + 7 * weeksAgo) * 86_400_000).toISOString()
}

export async function getPlayers(): Promise<Player[]> {
  if (!supabaseConfigured) return []
  const [{ levelSize }, users, pts, reds] = await Promise.all([
    getSettings(),
    supabase.from('app_users').select('id,name,email,active').eq('active', true),
    supabase.from('game_points').select('user_id,points,created_at').limit(50000),
    supabase.from('game_redemptions').select('user_id,cost,status').in('status', ['pending', 'approved']),
  ])
  const wk = weekStartISO(0)
  return (users.data ?? []).map((u: any) => {
    const mine = (pts.data ?? []).filter((p: any) => p.user_id === u.id)
    const earned = mine.reduce((s: number, p: any) => s + p.points, 0)
    const week = mine.filter((p: any) => p.created_at >= wk).reduce((s: number, p: any) => s + p.points, 0)
    const spent = (reds.data ?? []).filter((r: any) => r.user_id === u.id).reduce((s: number, r: any) => s + r.cost, 0)
    return { id: u.id, name: u.name || u.email, email: u.email, earned, week, spent, balance: earned - spent, ...levelFor(earned, levelSize) }
  })
}

export async function recentPoints(userId: number, limit = 8) {
  const { data } = await supabase.from('game_points').select('points,reason,created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(limit)
  return data ?? []
}

/** Top 3 of last week (Mon–Sun, Singapore time). */
export async function lastWeekTop3() {
  if (!supabaseConfigured) return []
  const from = weekStartISO(1), to = weekStartISO(0)
  const [pts, users] = await Promise.all([
    supabase.from('game_points').select('user_id,points').gte('created_at', from).lt('created_at', to),
    supabase.from('app_users').select('id,name,email'),
  ])
  const sums = new Map<number, number>()
  for (const p of pts.data ?? []) sums.set(p.user_id, (sums.get(p.user_id) ?? 0) + p.points)
  return [...sums.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, points]) => {
    const u = (users.data ?? []).find((x: any) => x.id === id)
    return { name: u?.name || u?.email || `#${id}`, points }
  })
}

// ---------------------------------------------------------------- the stage

export type StageEvent = {
  name: string; date: string; planId: number | null; pct: number
  tasks: [number, number]; pay: [number, number]; ms: [number, number]
  milestones: Record<string, boolean>
}
const DONE = new Set(['done', 'closed'])
const SETTLED = new Set(['paid', 'filed', 'done', 'closed', 'received'])

/** Progress per event: 50% tasks done + 30% payments settled + 20% milestones. */
export function stageEvents(rows: Rec[]): StageEvent[] {
  const map = new Map<string, StageEvent>()
  const get = (name: string) => {
    if (!map.has(name)) map.set(name, { name, date: '', planId: null, pct: 0, tasks: [0, 0], pay: [0, 0], ms: [0, MILESTONES.length], milestones: {} })
    return map.get(name)!
  }
  for (const r of rows) {
    const ev = String(r.meta?.event || '').trim()
    if (r.category === 'event') {
      const e = get(ev || r.title)
      e.planId = r.id
      e.date = r.due_date || e.date
      e.milestones = r.meta?.milestones ?? {}
      e.ms[0] = MILESTONES.filter(m => e.milestones[m.key]).length
      continue
    }
    if (!ev) continue
    if (r.category === 'task') {
      const e = get(ev); e.tasks[1]++
      if (DONE.has((r.status || '').toLowerCase())) e.tasks[0]++
    } else if (r.category === 'cash_in' || r.category === 'cash_out') {
      const e = get(ev); e.pay[1]++
      if (SETTLED.has((r.status || '').toLowerCase())) e.pay[0]++
      if (!e.planId && (r.due_date || '') > e.date) e.date = r.due_date || ''
    }
  }
  const part = ([a, b]: [number, number]) => (b ? a / b : 0)
  return [...map.values()]
    .map(e => ({ ...e, pct: Math.round((0.5 * part(e.tasks) + 0.3 * part(e.pay) + 0.2 * part(e.ms)) * 100) }))
    .sort((a, b) => {
      // Upcoming events first (soonest), then past ones (latest first).
      const t = todayISO(), au = a.date >= t, bu = b.date >= t
      if (au !== bu) return au ? -1 : 1
      return au ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)
    })
}

// ---------------------------------------------------------------- rewards

export async function listRewards(activeOnly = true) {
  let q = supabase.from('game_rewards').select('*').order('cost', { ascending: true })
  if (activeOnly) q = q.eq('active', true)
  const { data } = await q
  return (data ?? []) as { id: number; name: string; cost: number; active: boolean }[]
}

export async function myRedemptions(userId: number) {
  const { data } = await supabase.from('game_redemptions').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(20)
  return data ?? []
}

export async function pendingRedemptions() {
  const [{ data }, { data: users }] = await Promise.all([
    supabase.from('game_redemptions').select('*').eq('status', 'pending').order('created_at'),
    supabase.from('app_users').select('id,name,email'),
  ])
  return (data ?? []).map((r: any) => {
    const u = (users ?? []).find((x: any) => x.id === r.user_id)
    return { ...r, who: u?.name || u?.email || `#${r.user_id}` }
  })
}

/** Send the Approve / Reject buttons to every admin with a linked Telegram. */
export async function notifyAdminsOfRedemption(r: { id: number; reward_name: string; cost: number }, who: string) {
  const { data: admins } = await supabase.from('app_users').select('telegram_id').eq('is_admin', true).eq('active', true).not('telegram_id', 'is', null)
  const text = `🎁 <b>${who}</b> wants to redeem <b>${r.reward_name}</b> for <b>${r.cost} pts</b>.`
  await Promise.allSettled((admins ?? []).map((a: any) =>
    sendWithButtons(a.telegram_id, text, [[
      { text: '✅ Approve', callback_data: `rdy:${r.id}` },
      { text: '❌ Reject', callback_data: `rdn:${r.id}` },
    ]]),
  ))
  return (admins ?? []).length
}

/** Decide a pending redemption once (CAS on status). Tells the person on Telegram. */
export async function decideRedemption(id: number, approve: boolean, deciderUserId: number | null) {
  const { data } = await supabase
    .from('game_redemptions')
    .update({ status: approve ? 'approved' : 'rejected', decided_at: new Date().toISOString(), decided_by: deciderUserId })
    .eq('id', id).eq('status', 'pending')
    .select('*')
  const r = data?.[0]
  if (!r) return null
  const { data: u } = await supabase.from('app_users').select('telegram_id,name').eq('id', r.user_id).maybeSingle()
  if (u?.telegram_id) {
    await sendMessage(u.telegram_id, approve
      ? `🎉 Your reward <b>${r.reward_name}</b> was approved! (${r.cost} pts)`
      : `Your request for <b>${r.reward_name}</b> was not approved. The ${r.cost} pts are back in your balance.`,
    ).catch(() => {})
  }
  return r
}
