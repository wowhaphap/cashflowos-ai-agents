'use server'

import { revalidatePath } from 'next/cache'
import { supabase } from '@/lib/supabase'
import { getCurrentUser, toPublic } from '@/lib/auth'
import { canEdit, type TabKey } from '@/lib/tabs'
import {
  award, awardForDone, decideRedemption, getPlayers, getSettings, MILESTONES,
  notifyAdminsOfRedemption, DEFAULT_RULES, type PointRules,
} from '@/lib/game'

export type GameState = { ok?: boolean; error?: string; message?: string }

const TAB_FOR: Record<string, TabKey> = { task: 'tasks', cash_in: 'cash-in', cash_out: 'cash-out' }
const DONE_STATUS: Record<string, string> = { task: 'done', cash_in: 'paid', cash_out: 'paid' }
const refresh = () => { for (const p of ['/', '/tasks', '/cash-in', '/cash-out', '/events', '/rewards', '/admin']) revalidatePath(p) }

/** The Done / Mark paid button. Whoever clicks it gets the points. */
export async function markDoneAction(_prev: GameState, f: FormData): Promise<GameState> {
  const me = await getCurrentUser()
  if (!me) return { error: 'Please log in again.' }
  const id = Number(f.get('id'))
  const { data: rec } = await supabase.from('records').select('id,title,category,status,due_date').eq('id', id).maybeSingle()
  if (!rec || !TAB_FOR[rec.category]) return { error: 'Not found.' }
  if (!canEdit(toPublic(me), TAB_FOR[rec.category])) return { error: 'You need Edit rights on this tab.' }

  const to = DONE_STATUS[rec.category]
  // Flip only if it isn't already done — two people clicking can't both win.
  const { data: flipped } = await supabase
    .from('records').update({ status: to }).eq('id', id).neq('status', to).select('id')
  if (!flipped?.length) return { error: 'Someone already marked this.' }

  const pts = await awardForDone(me.id, rec)
  refresh()
  return { ok: true, message: pts ? `+${pts} pts 🎉` : 'Done ✓' }
}

/** Spend points on a reward. Points are held until an admin decides on Telegram. */
export async function redeemAction(_prev: GameState, f: FormData): Promise<GameState> {
  const me = await getCurrentUser()
  if (!me) return { error: 'Please log in again.' }
  const rewardId = Number(f.get('reward_id'))
  const { data: reward } = await supabase.from('game_rewards').select('*').eq('id', rewardId).eq('active', true).maybeSingle()
  if (!reward) return { error: 'That reward is no longer available.' }
  const mine = (await getPlayers()).find(p => p.id === me.id)
  if (!mine || mine.balance < reward.cost) return { error: `You need ${reward.cost} pts (you have ${mine?.balance ?? 0}).` }

  const { data, error } = await supabase
    .from('game_redemptions')
    .insert({ user_id: me.id, reward_id: reward.id, reward_name: reward.name, cost: reward.cost })
    .select('*')
  if (error || !data?.[0]) return { error: 'Could not send the request. Try again.' }
  const sent = await notifyAdminsOfRedemption(data[0], me.name || me.email)
  refresh()
  return { ok: true, message: sent ? 'Sent to your admin on Telegram for approval.' : 'Request saved. No admin has Telegram linked, so approve it in Admin.' }
}

async function adminOnly() {
  const me = await getCurrentUser()
  return me && me.is_admin ? me : null
}

/** Admins tick an event milestone on the Events page; the first tick pays once. */
export async function toggleMilestoneAction(_prev: GameState, f: FormData): Promise<GameState> {
  const me = await adminOnly()
  if (!me) return { error: 'Admins only.' }
  const planId = Number(f.get('plan_id')), key = String(f.get('key'))
  if (!MILESTONES.some(m => m.key === key)) return { error: 'Unknown milestone.' }
  const { data: plan } = await supabase.from('records').select('id,title,meta').eq('id', planId).eq('category', 'event').maybeSingle()
  if (!plan) return { error: 'Event not found.' }
  const milestones = { ...(plan.meta?.milestones ?? {}) }
  const on = !milestones[key]
  milestones[key] = on
  await supabase.from('records').update({ meta: { ...plan.meta, milestones } }).eq('id', planId)
  let pts = 0
  if (on) {
    const { rules } = await getSettings()
    const label = MILESTONES.find(m => m.key === key)!.label
    pts = await award({ userId: me.id, kind: 'milestone', points: rules.milestone, ref: `milestone:${planId}:${key}`, recordId: planId, reason: `${label}: ${plan.meta?.event || plan.title}` })
  }
  refresh()
  return { ok: true, message: pts ? `+${pts} pts 🎉` : 'Saved ✓' }
}

export async function saveRulesAction(_prev: GameState, f: FormData): Promise<GameState> {
  if (!(await adminOnly())) return { error: 'Admins only.' }
  const points: Partial<PointRules> = {}
  for (const k of Object.keys(DEFAULT_RULES) as (keyof PointRules)[]) {
    const v = Math.round(Number(f.get(k)))
    if (!Number.isFinite(v) || v < 0 || v > 100000) return { error: 'Points must be whole numbers, 0 or more.' }
    points[k] = v
  }
  const levelSize = Math.round(Number(f.get('level_size')))
  if (!Number.isFinite(levelSize) || levelSize < 10) return { error: 'Points per level must be at least 10.' }
  const { error } = await supabase.from('game_settings').upsert({ id: 1, points, level_size: levelSize })
  if (error) return { error: error.message }
  refresh()
  return { ok: true, message: 'Saved ✓' }
}

export async function saveRewardAction(_prev: GameState, f: FormData): Promise<GameState> {
  if (!(await adminOnly())) return { error: 'Admins only.' }
  const id = Number(f.get('id')) || null
  const name = String(f.get('name') ?? '').trim()
  const cost = Math.round(Number(f.get('cost')))
  const remove = f.get('remove') === '1'
  if (id && remove) {
    await supabase.from('game_rewards').update({ active: false }).eq('id', id)
    refresh()
    return { ok: true, message: 'Removed ✓' }
  }
  if (!name) return { error: 'Give the reward a name.' }
  if (!Number.isFinite(cost) || cost <= 0) return { error: 'Cost must be more than 0 pts.' }
  const { error } = id
    ? await supabase.from('game_rewards').update({ name, cost }).eq('id', id)
    : await supabase.from('game_rewards').insert({ name, cost })
  if (error) return { error: error.message }
  refresh()
  return { ok: true, message: id ? 'Saved ✓' : 'Added ✓' }
}

/** Fallback for admins without Telegram: decide in Admin. */
export async function decideRedemptionAction(_prev: GameState, f: FormData): Promise<GameState> {
  const me = await adminOnly()
  if (!me) return { error: 'Admins only.' }
  const r = await decideRedemption(Number(f.get('id')), f.get('approve') === '1', me.id)
  refresh()
  return r ? { ok: true, message: r.status === 'approved' ? 'Approved ✓' : 'Rejected ✓' } : { error: 'Already handled.' }
}
