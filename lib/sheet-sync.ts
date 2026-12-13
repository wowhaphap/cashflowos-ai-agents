import 'server-only'
import crypto from 'node:crypto'
import { supabase, supabaseConfigured } from './supabase'

// Pulls the Jikasei bank ledger (Google Sheet) into `records`, once a day (cron) or
// on demand (Admin → Sync now). The sheet is the source of truth: every sync
// replaces all rows that came from the sheet (meta.source = 'sheet'). Rows added
// by hand or by the bot are never touched.
//
// Needs two env vars:
//   GOOGLE_SERVICE_ACCOUNT_JSON — the robot account's key (whole JSON, one line)
//   LEDGER_SHEET_ID            — optional, defaults to the Jikasei ledger below
// The sheet must be shared with the robot's email (Viewer).

const DEFAULT_SHEET = '1OWwtJwNIheDq7xQLCJZiNJIEb2r3jOg10O45_Eq6F3I'

const ACCOUNTS: { tab: string; account: string }[] = [
  { tab: 'HKD Transactions', account: 'DBS multi-currency HKD' },
  { tab: 'USD Transactions', account: 'DBS multi-currency USD' },
  { tab: 'CNY Transactions', account: 'DBS multi-currency CNY' },
  { tab: 'Current a-c Transactions', account: 'DBS current a/c' },
  { tab: 'Wise THB Transactions', account: 'Wise THB' },
  { tab: 'Airwallex Transactions', account: 'Airwallex HKD' },
]
const JOURNAL_TAB = 'Journal for Bukku'

// Money moving between Jikasei's own accounts: not real income or cost.
const SKIP_CATEGORIES = new Set(['transfers in', 'transfers out'])

// Last-resort rates if a line is missing from the journal (HKD per 1 unit).
const FALLBACK_RATE: Record<string, number> = { HKD: 1, USD: 7.8, CNY: 1.08, CNH: 1.08, THB: 0.24 }

export type SyncResult = { ok: boolean; inserted: number; removed: number; skipped: number; message: string }

export const sheetSyncConfigured = () => !!process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim()

const b64url = (b: Buffer | string) => Buffer.from(b).toString('base64url')

async function googleToken(): Promise<string> {
  const sa = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON!.trim())
  const now = Math.floor(Date.now() / 1000)
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const claim = b64url(JSON.stringify({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/spreadsheets.readonly',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  }))
  const sig = crypto.createSign('RSA-SHA256').update(`${head}.${claim}`).sign(sa.private_key)
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${head}.${claim}.${b64url(sig)}`,
    }),
  })
  const j = await res.json()
  if (!res.ok || !j.access_token) throw new Error(`Google sign-in failed: ${j.error_description || j.error || res.status}`)
  return j.access_token
}

async function readTabs(token: string, sheetId: string, ranges: string[]): Promise<string[][][]> {
  const qs = ranges.map(r => 'ranges=' + encodeURIComponent(r)).join('&')
  const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values:batchGet?${qs}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  const j = await res.json()
  if (!res.ok) throw new Error(`Could not read the sheet: ${j.error?.message || res.status}`)
  return (j.valueRanges ?? []).map((v: any) => (v.values ?? []) as string[][])
}

const num = (s: unknown) => {
  const n = Number(String(s ?? '').replace(/[^0-9.\-]/g, ''))
  return Number.isFinite(n) ? n : 0
}
// "17/04/2026" → "2026-04-17"
const isoDate = (s: unknown) => {
  const mt = String(s ?? '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  return mt ? `${mt[3]}-${mt[2].padStart(2, '0')}-${mt[1].padStart(2, '0')}` : null
}
const cleanRef = (s: unknown) => String(s ?? '').replace(/^'/, '').trim()

/** Turn the sheet into rows ready for `records`. Pure, so it can be checked offline. */
export function buildRows(tabs: string[][][], journal: string[][], batch: string) {
  // FX rates from the Bukku journal: exact line first, then the nearest earlier rate.
  const exact = new Map<string, number>()
  const byCcy = new Map<string, { date: string; rate: number }[]>()
  for (const r of journal) {
    const date = isoDate(r[0]), ccy = String(r[6] ?? '').trim().toUpperCase(), rate = num(r[8])
    if (!date || !ccy || !rate || ccy === 'HKD') continue
    exact.set(`${date}|${ccy}|${num(r[7]).toFixed(2)}`, rate)
    if (!byCcy.has(ccy)) byCcy.set(ccy, [])
    byCcy.get(ccy)!.push({ date, rate })
  }
  for (const list of byCcy.values()) list.sort((a, b) => a.date.localeCompare(b.date))
  const rateFor = (date: string, ccy: string, amt: number) => {
    if (ccy === 'HKD') return 1
    const hit = exact.get(`${date}|${ccy}|${amt.toFixed(2)}`)
    if (hit) return hit
    const list = byCcy.get(ccy) ?? []
    const before = list.filter(x => x.date <= date).pop() ?? list[0]
    return before?.rate ?? FALLBACK_RATE[ccy] ?? 1
  }

  const rows: any[] = []
  let skipped = 0
  tabs.forEach((values, i) => {
    const { tab, account } = ACCOUNTS[i]
    const header = values[0] ?? []
    const ccy = (String(header[6] ?? '').match(/\(([A-Z]{3})\)/)?.[1] ?? 'HKD').toUpperCase()
    values.slice(1).forEach((r, idx) => {
      const date = isoDate(r[2])
      const debit = num(r[6]), credit = num(r[7])
      const ledgerCat = String(r[9] ?? '').trim()
      if (!date || (!debit && !credit)) return
      if (!date.startsWith('2026') || SKIP_CATEGORIES.has(ledgerCat.toLowerCase())) { skipped++; return }
      const original = credit || debit
      const rate = rateFor(date, ccy, original)
      const detail = String(r[10] ?? '').trim()
      const desc = String(r[4] ?? '').trim()
      rows.push({
        title: detail || desc,
        status: 'paid',
        amount: Math.round(original * rate * 100) / 100,
        category: credit ? 'cash_in' : 'cash_out',
        due_date: date,
        notes: desc,
        meta: {
          source: 'sheet',
          sync: batch,
          ext: `${tab}#${idx + 2}`,
          entity: 'Jikasei HK',
          account,
          currency: ccy,
          original,
          rate,
          category: ledgerCat || null,
          customer: credit ? detail || desc : undefined,
          event: String(r[11] ?? '').trim() || null,
          reference: cleanRef(r[5]) || null,
        },
      })
    })
  })
  return { rows, skipped }
}

export async function syncLedger(): Promise<SyncResult> {
  if (!supabaseConfigured) return { ok: false, inserted: 0, removed: 0, skipped: 0, message: 'Supabase is not set up.' }
  if (!sheetSyncConfigured()) return { ok: false, inserted: 0, removed: 0, skipped: 0, message: 'Google key (GOOGLE_SERVICE_ACCOUNT_JSON) is not set.' }
  try {
    const sheetId = process.env.LEDGER_SHEET_ID?.trim() || DEFAULT_SHEET
    const token = await googleToken()
    const ranges = [...ACCOUNTS.map(a => `'${a.tab}'!A1:L3000`), `'${JOURNAL_TAB}'!A5:L20000`]
    const data = await readTabs(token, sheetId, ranges)
    const batch = new Date().toISOString()
    const { rows, skipped } = buildRows(data.slice(0, ACCOUNTS.length), data[ACCOUNTS.length] ?? [], batch)
    // Never wipe good data because of a bad read.
    if (rows.length === 0) return { ok: false, inserted: 0, removed: 0, skipped, message: 'The sheet returned no transactions, so nothing was changed.' }

    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await supabase.from('records').insert(rows.slice(i, i + 500))
      if (error) {
        // Roll back this half-done batch; the previous sync's rows stay as they were.
        await supabase.from('records').delete().eq('meta->>source', 'sheet').eq('meta->>sync', batch)
        throw new Error(error.message)
      }
    }
    const { data: gone, error } = await supabase
      .from('records').delete()
      .eq('meta->>source', 'sheet').neq('meta->>sync', batch)
      .select('id')
    if (error) throw new Error(error.message)
    const removed = gone?.length ?? 0
    return { ok: true, inserted: rows.length, removed, skipped, message: `Synced ${rows.length} transactions from the ledger.` }
  } catch (e: any) {
    console.warn('[sheet-sync]', e?.message)
    return { ok: false, inserted: 0, removed: 0, skipped: 0, message: e?.message || 'Sync failed.' }
  }
}
