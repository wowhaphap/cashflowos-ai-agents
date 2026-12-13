import { supabase, supabaseConfigured } from './supabase'

// One row of the business spine. The whole app reads this single table.
// `meta` is a free-form bag of extra fields each tab can use (a lead's next
// follow-up, a content item's platform/format/views) — so we stay ONE table.
export type Rec = {
  id: number
  title: string
  status: string
  amount: number
  category: string | null
  due_date: string | null
  notes: string | null
  meta: Record<string, any>
  created_at: string
}

// The 7 categories that make up a complete generic business. Each tab owns one
// (or two, for the money tabs) so the numbers never bleed across tabs.
export const CATEGORIES = ['cash_in', 'cash_out', 'lead', 'customer', 'content', 'task', 'doc'] as const
export type Category = (typeof CATEGORIES)[number]

// The lead funnel stages, in order. A lead's `status` moves down this ladder.
// ('new' and 'contacted' are both "top of funnel" and count together as Leads.)
export const LEAD_STAGES = ['new', 'contacted', 'appointment', 'closed', 'nurture'] as const

// Every tab calls this, then filters in its own way.
export async function getRecords(): Promise<Rec[]> {
  // Before Supabase is wired (placeholder env), skip the fetch entirely — a bad
  // or unreachable URL otherwise hangs ~7s per request before failing. The
  // ConnStatus banner tells the user to add their keys. (Found in the live run.)
  if (!supabaseConfigured) return []
  const { data, error } = await supabase
    .from('records')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) console.warn('[CFO] could not read records:', error.message)
  // Default meta to {} so a row added before the meta column existed never crashes a tab.
  return (data ?? []).map(r => ({ ...r, meta: r.meta ?? {} })) as Rec[]
}

// Read one field out of a record's meta bag, with a dash fallback for display.
export const m = (r: Rec, k: string) => {
  const v = r.meta?.[k]
  return v === undefined || v === null || v === '' ? '—' : v
}

// Money. The app's main currency is MYR, but amounts are NEVER auto-converted: a
// row in another currency sets meta.currency (e.g. 'HKD') and keeps its own amount.
// Totals are kept per currency and shown side by side ("RM 46,580 + HK$ 102,400").
const SYMBOL: Record<string, string> = { MYR: 'RM ', HKD: 'HK$ ', SGD: 'S$ ', USD: 'US$ ' }
const fmtNum = (n: number) => Number(n || 0).toLocaleString('en-MY', { maximumFractionDigits: 2 })

/** Format a number in a currency (default MYR). */
export const money = (n: number, ccy = 'MYR') => (SYMBOL[ccy] ?? ccy + ' ') + fmtNum(n)
/** Format a number as Malaysian Ringgit. */
export const rm = (n: number) => money(n, 'MYR')

/** A row's currency (MYR unless meta.currency says otherwise). */
export const curOf = (r: Pick<Rec, 'meta'>) => String(r.meta?.currency || 'MYR').toUpperCase()
/** A row's amount in its own currency. */
export const recMoney = (r: Pick<Rec, 'amount' | 'meta'>) => money(Number(r.amount || 0), curOf(r))

export type Totals = Record<string, number>
/** Add rows up, one total per currency. */
export const totals = (rows: Pick<Rec, 'amount' | 'meta'>[]): Totals => {
  const t: Totals = {}
  for (const r of rows) t[curOf(r)] = (t[curOf(r)] ?? 0) + Number(r.amount || 0)
  return t
}
/** a − b, per currency. */
export const minus = (a: Totals, b: Totals): Totals => {
  const t: Totals = { ...a }
  for (const [k, v] of Object.entries(b)) t[k] = (t[k] ?? 0) - v
  return t
}
/** "RM 1,000 + HK$ 102,400" (MYR first, zero currencies left out, "RM 0" when empty). */
export const fmtTotals = (t: Totals) => {
  const parts = Object.entries(t)
    .filter(([, v]) => v !== 0)
    .sort(([a], [b]) => (a === 'MYR' ? -1 : b === 'MYR' ? 1 : a.localeCompare(b)))
    .map(([k, v]) => money(v, k))
  return parts.length ? parts.join(' + ') : rm(0)
}
/** MYR-only sum, for places that need one number (non-MYR rows are left out, not converted). */
export const sumMYR = (rows: Pick<Rec, 'amount' | 'meta'>[]) => totals(rows).MYR ?? 0

// 🇸🇬 The business clock. Every "today", due date and displayed time uses
// Singapore time (UTC+8), never the server's UTC clock.
export const TZ = 'Asia/Singapore'

// A date (default: now) as YYYY-MM-DD on the Singapore calendar.
export const sgDateISO = (d: Date = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)

// Today as YYYY-MM-DD in Singapore (for due-date comparisons + seeds).
export const todayISO = () => sgDateISO()

// YYYY-MM-DD in Singapore, n days from today (negative = past).
export const daysFromTodayISO = (n: number) => sgDateISO(new Date(Date.now() + n * 86_400_000))

// Display helpers, always in Singapore time.
export const fmtDateTime = (v: string | number | Date) =>
  new Date(v).toLocaleString('en-SG', { timeZone: TZ })
export const fmtDate = (v: string | number | Date) =>
  new Date(v).toLocaleDateString('en-SG', { timeZone: TZ })

// How many proposals are waiting for a YES right now (status 'proposed', unexpired).
// Powers the 🙋 sidebar badge. Returns 0 before Supabase is wired (no hang).
export async function getPendingCount(): Promise<number> {
  if (!supabaseConfigured) return 0
  const { count, error } = await supabase
    .from('agent_actions')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'proposed')
    .gt('expires_at', new Date().toISOString())
  if (error) return 0
  return count ?? 0
}

// ============================================================
// THE FUNNEL — the whole-business river the Dashboard + morning brief show.
// Views → Leads → Appointments → Closed → Nurture.
//   • views        = sum of every `content` row's meta.views
//   • leads        = leads still at the top (status new OR contacted)
//   • appointments = leads at status 'appointment'
//   • closed       = leads at status 'closed'
//   • nurture      = leads at status 'nurture'
//   • pct[]        = stage-to-stage conversion %, one entry BETWEEN each pair of
//                    the 5 stages (so 4 numbers: views→leads, leads→appts,
//                    appts→closed, closed→nurture). 0 when the upstream stage is 0.
// ============================================================
export type Funnel = {
  views: number
  leads: number
  appointments: number
  closed: number
  nurture: number
  pct: number[]
}

export function getFunnel(rows: Rec[]): Funnel {
  const leadRows = rows.filter(r => r.category === 'lead')
  const countStatus = (...statuses: string[]) =>
    leadRows.filter(r => statuses.includes((r.status || '').toLowerCase())).length

  const views = rows
    .filter(r => r.category === 'content')
    .reduce((sum, r) => sum + Number(r.meta?.views || 0), 0)
  const leads = countStatus('new', 'contacted')
  const appointments = countStatus('appointment')
  const closed = countStatus('closed')
  const nurture = countStatus('nurture')

  const stages = [views, leads, appointments, closed, nurture]
  const pct: number[] = []
  for (let i = 0; i < stages.length - 1; i++) {
    // Conversion from this stage to the next. Guard divide-by-zero → 0%.
    pct.push(stages[i] > 0 ? Math.round((stages[i + 1] / stages[i]) * 100) : 0)
  }
  return { views, leads, appointments, closed, nurture, pct }
}
