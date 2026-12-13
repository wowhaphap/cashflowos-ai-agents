import 'server-only'
import { createHash, randomBytes } from 'crypto'
import { supabase, supabaseConfigured } from './supabase'
import { proposeAndNotify } from './actions'
import { logRun } from './runs'
import { sendMessage, sendDocument } from './telegram'
import { sendMail, mailConfigured } from './mailer'
import { renderQuotePdf, quoteFileName } from './quote-pdf'
import { todayISO } from './records'
import { getUserById } from './auth'
import {
  DEFAULT_FEE_RATE, PM_MIN_FEE_RATE, approvalNeeds, draftLines, fmtMYR, quoteTotals, venueLabel,
  type Answers, type Line, type PriceBook,
} from './quote-book'

// The Quotation Agent (rules: docs/quotation-agent-rules.md).
//   🟢 makes the form link, drafts the quote + DRAFT PDF, sends the 9am summary
//   🟡 finalise (PM < MYR 50k & fee ≥ 10% & no line discount; otherwise Happy),
//      email the client, send a follow-up — each only after an Approve tap
//   🔴 never contacts a client without a tap, never deletes, never moves money.

export type Quote = {
  id: number
  token_hash: string | null
  status: 'open' | 'submitted' | 'pending' | 'approved' | 'sent' | 'accepted' | 'lost' | 'rejected'
  company: string
  answers: Answers
  lines: Line[]
  fee_rate: number
  total_local: number
  quote_no: string | null
  version: number
  created_by_user: number | null
  created_by_chat: number | null
  submitted_at: string | null
  approved_at: string | null
  sent_at: string | null
  last_followup_at: string | null
  closed_at: string | null
  created_at: string
  updated_at: string
}

export const STATUS_LABEL: Record<string, string> = {
  open: 'Waiting for client', submitted: 'Drafting', pending: 'Waiting for approval',
  approved: 'Approved – ready to send', sent: 'Sent to client', accepted: 'Won', lost: 'Lost', rejected: 'Rejected',
}

const sha = (s: string) => createHash('sha256').update(s).digest('hex')
const nowISO = () => new Date().toISOString()
const ownerChat = () => process.env.OWNER_CHAT_ID?.trim() || null

export function appUrl(): string {
  const set = process.env.APP_URL?.trim().replace(/\/+$/, '')
  if (set) return set
  const v = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()
  return v ? `https://${v}` : 'http://localhost:3000'
}

// ------------------------------------------------------------------ reads
export async function getQuote(id: number): Promise<Quote | null> {
  if (!supabaseConfigured) return null
  const { data } = await supabase.from('quotes').select('*').eq('id', id).maybeSingle()
  return (data as Quote) ?? null
}

export async function getQuoteByToken(token: string): Promise<Quote | null> {
  if (!supabaseConfigured || !/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null
  const { data } = await supabase.from('quotes').select('*').eq('token_hash', sha(token)).maybeSingle()
  return (data as Quote) ?? null
}

export async function listQuotes(): Promise<Quote[]> {
  if (!supabaseConfigured) return []
  const { data, error } = await supabase.from('quotes').select('*').order('created_at', { ascending: false }).limit(200)
  if (error) console.warn('[CFO] could not read quotes:', error.message)
  return (data as Quote[]) ?? []
}

async function patch(id: number, p: Partial<Quote>): Promise<Quote> {
  const { data, error } = await supabase.from('quotes').update({ ...p, updated_at: nowISO() }).eq('id', id).select().single()
  if (error) throw new Error(`could not save quote #${id}: ${error.message}`)
  return data as Quote
}

// ------------------------------------------------------------------ 🟢 1. the form link
export async function createQuoteLink(args: { company: string; userId: number | null; chatId: number | null }) {
  if (!supabaseConfigured) throw new Error('Database not connected.')
  const token = randomBytes(18).toString('base64url')
  const { data, error } = await supabase
    .from('quotes')
    .insert({ token_hash: sha(token), company: args.company.trim().slice(0, 120), created_by_user: args.userId, created_by_chat: args.chatId })
    .select()
    .single()
  if (error) throw new Error(`could not create the form link: ${error.message}`)
  await logRun('quote', 'ok', { step: 'form_link', quote_id: data.id, company: args.company })
  return { id: data.id as number, url: `${appUrl()}/q/${token}` }
}

// ------------------------------------------------------------------ client submits the form
const s = (v: unknown, max = 200) => String(v ?? '').trim().slice(0, max)
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v)

export function cleanAnswers(raw: Record<string, any>): { answers: Answers; problems: string[] } {
  const list = (v: unknown) => (Array.isArray(v) ? v : v ? [v] : []).map(x => s(x, 40)).filter(Boolean)
  const a: Answers = {
    company: s(raw.company, 120),
    contact_person: s(raw.contact_person, 120),
    email: s(raw.email, 160).toLowerCase(),
    phone: s(raw.phone, 40),
    artist: s(raw.artist, 160),
    event_type: s(raw.event_type, 30),
    venue: s(raw.venue, 30),
    venue_other: s(raw.venue_other, 120),
    setup_date: s(raw.setup_date, 10),
    rehearsal_date: s(raw.rehearsal_date, 10),
    show_date: s(raw.show_date, 10),
    capacity: Math.max(0, Math.min(200000, Math.round(Number(raw.capacity) || 0))),
    seating: raw.seating === 'seated' || raw.seating === 'standing' ? raw.seating : '',
    services: list(raw.services),
    crew_size: s(raw.crew_size, 10),
    booths: list(raw.booths),
    deadline: s(raw.deadline, 10),
    notes: s(raw.notes, 2000),
  }
  const problems: string[] = []
  if (!a.company) problems.push('Company name')
  if (!a.contact_person) problems.push('Contact person')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.email)) problems.push('A valid email')
  if (!/^[+\d][\d\s-]{6,}$/.test(a.phone)) problems.push('A valid phone number')
  if (!a.artist) problems.push('Artist / show name')
  if (!a.event_type) problems.push('Event type')
  if (!a.venue) problems.push('Venue')
  if (a.venue === 'others' && !a.venue_other) problems.push('Venue name (Others)')
  if (!isDate(a.show_date)) problems.push('Show date')
  if (!a.capacity) problems.push('Expected capacity')
  if (!a.seating) problems.push('Seated or standing')
  if (!a.services.length) problems.push('At least one service')
  if (a.services.includes('crew_meal') && !a.crew_size) problems.push('Crew size (for crew meal)')
  if (!isDate(a.deadline)) problems.push('Deadline for the quote')
  return { answers: a, problems }
}

/** Saves the client's answers ONCE (status open → submitted). Returns null if the link was already used. */
export async function submitAnswers(token: string, answers: Answers): Promise<Quote | null> {
  const q = await getQuoteByToken(token)
  if (!q) return null
  const { data } = await supabase
    .from('quotes')
    .update({ answers, company: answers.company, status: 'submitted', submitted_at: nowISO(), updated_at: nowISO() })
    .eq('id', q.id)
    .eq('status', 'open') // one-time link: a second submit changes nothing
    .select()
  return (data?.[0] as Quote) ?? null
}

// ------------------------------------------------------------------ 🟢 2. draft + 🟡 ask to finalise
const ddmmyy = (iso: string) => { const [y, m, d] = iso.split('-'); return `${d}${m}${y.slice(2)}` }
const linesHash = (lines: Line[], rate: number) => sha(JSON.stringify([rate, lines.map(l => [l.key, l.qty, l.unit, l.amount])]))

async function picName(q: Quote): Promise<string> {
  if (q.created_by_user) {
    const u = await getUserById(q.created_by_user)
    if (u?.name) return u.name
  }
  return 'Happy'
}

export async function pdfFor(q: Quote, draft: boolean) {
  const bytes = await renderQuotePdf(
    { quote_no: q.quote_no, answers: q.answers, lines: q.lines, fee_rate: Number(q.fee_rate), pic: await picName(q), issued: todayISO() },
    { draft },
  )
  const name = quoteFileName(q.answers, draft ? null : q.quote_no, q.answers.show_date)
  return { bytes, name }
}

const homeChat = (q: Quote) => (q.created_by_chat ? String(q.created_by_chat) : ownerChat())

/** The price book lives in the private Supabase table quote_price_book (not in code). */
export async function getPriceBook(): Promise<PriceBook> {
  const { data, error } = await supabase.from('quote_price_book').select('data').eq('id', 'main').maybeSingle()
  if (error || !data?.data) throw new Error('price book missing (Supabase table quote_price_book)')
  return data.data as PriceBook
}

/** 🟢 Draft from the price book, then 🟡 send it for approval (to the PM, or to Happy if the rules say so). */
export async function draftAndPropose(id: number): Promise<void> {
  let q = await getQuote(id)
  if (!q || q.status !== 'submitted') return
  const lines = draftLines(q.answers, await getPriceBook())
  const version = 1
  q = await patch(id, {
    lines, fee_rate: DEFAULT_FEE_RATE, version, status: 'pending',
    quote_no: `V${ddmmyy(todayISO())}_V${version}`,
    total_local: quoteTotals(lines, DEFAULT_FEE_RATE).local,
  })
  await logRun('quote', 'ok', { step: 'drafted', quote_id: id, lines: lines.length, total_local: q.total_local })
  await askToFinalise(q)
}

/** Re-ask after a PM / Happy edited lines or the fee: new version, new number, fresh proposal. */
export async function resubmit(id: number): Promise<Quote> {
  const q0 = await getQuote(id)
  if (!q0) throw new Error('Quote not found.')
  if (!['pending', 'rejected', 'approved'].includes(q0.status)) throw new Error(`This quote is "${STATUS_LABEL[q0.status]}" — it can't be re-submitted.`)
  const version = (q0.version || 1) + 1
  const q = await patch(id, {
    version, status: 'pending', approved_at: null,
    quote_no: `V${ddmmyy(todayISO())}_V${version}`,
    total_local: quoteTotals(q0.lines, Number(q0.fee_rate)).local,
  })
  await askToFinalise(q)
  return q
}

async function askToFinalise(q: Quote) {
  const rate = Number(q.fee_rate)
  const t = quoteTotals(q.lines, rate)
  const need = approvalNeeds(q.lines, rate)
  const tbc = q.lines.filter(l => l.flagged && !Number(l.amount)).length
  const home = homeChat(q)
  const owner = ownerChat()
  const target = need.owner ? owner || home : home || owner
  if (!target) { console.warn('[CFO] quote: no Telegram chat to notify'); return }

  // The DRAFT PDF goes to whoever made the link (the PM), so they can check it.
  try {
    const { bytes, name } = await pdfFor(q, true)
    if (home) await sendDocument(home, bytes, name, `📝 DRAFT ${q.quote_no} · ${q.company}`)
  } catch (e) { console.error('[CFO] draft pdf failed:', e) }

  const a = q.answers
  const text =
    `🧾 <b>Quote ${q.quote_no}</b> — ${esc(q.company)}\n` +
    `${esc(a.artist)} · ${esc(venueLabel(a))} · ${a.capacity} pax · show ${a.show_date}\n\n` +
    `Local expenses ${fmtMYR(t.sub)} + fee ${rate}% ${fmtMYR(t.fee)} + SST ${fmtMYR(t.sst)}\n` +
    `<b>Total local ${fmtMYR(t.local)}</b>` +
    (t.reimb ? ` · Reimbursements ${fmtMYR(t.reimb)}` : '') +
    (t.deposit ? ` · Deposit ${fmtMYR(t.deposit)}` : '') + `\n` +
    (tbc ? `⚠️ ${tbc} line(s) have no past price (TBC) — fill them in the app first.\n` : '') +
    (need.owner ? `🔒 Needs <b>Happy</b>: ${esc(need.reasons.join('; '))}.\n` : `✅ A PM can approve this one.\n`) +
    `Edit: ${appUrl()}/quotes/${q.id}\n\nApprove = finalise this quote (nothing is sent yet).`

  await proposeAndNotify({
    agentKey: 'quote-final',
    idempotencyKey: `quote-final:${q.id}:v${q.version}`,
    payload: { quote_id: q.id, version: q.version, quote_no: q.quote_no, total_local: t.local, fee_rate: rate, owner: need.owner, reasons: need.reasons, hash: linesHash(q.lines, rate), home_chat: home },
    chatId: target,
    text,
    expiresInH: 24 * 7,
  })
  if (need.owner && home && home !== target) {
    await sendMessage(home, `🔒 Quote ${q.quote_no} needs Happy's approval (${esc(need.reasons.join('; '))}). I've sent it to Happy.`)
  }
}

// Only Happy (an Admin) may approve quotes the rules mark owner-only. Checked by BOTH
// front doors (Telegram tap + in-app button) before the claim.
export async function quoteApprovalBlock(actionId: number, isAdmin: boolean): Promise<string | null> {
  if (isAdmin || !supabaseConfigured) return null
  const { data } = await supabase.from('agent_actions').select('agent_key,payload').eq('id', actionId).maybeSingle()
  if (data?.agent_key === 'quote-final' && data.payload?.owner) {
    return `Only Happy can approve this quote: ${(data.payload.reasons || []).join('; ')}.`
  }
  return null
}

// ------------------------------------------------------------------ executors (run once, after a YES)
export async function execFinalise(p: any) {
  const q = await getQuote(Number(p?.quote_id))
  if (!q) throw new Error('quote not found')
  if (q.status !== 'pending' || q.version !== p.version || linesHash(q.lines, Number(q.fee_rate)) !== p.hash) {
    throw new Error(`quote ${p.quote_no} changed after this was proposed — use the newest approval message`)
  }
  if (q.lines.some(l => l.flagged && !Number(l.amount))) {
    throw new Error('some lines are still TBC (no price) — fill them in the app, then re-submit')
  }
  const done = await patch(q.id, { status: 'approved', approved_at: nowISO() })
  await logRun('quote', 'ok', { step: 'finalised', quote_id: q.id, quote_no: q.quote_no, total_local: q.total_local })

  // Next 🟡 step: email the final PDF to the client — again only after a tap.
  const home = p.home_chat || homeChat(done)
  if (home) {
    try {
      const { bytes, name } = await pdfFor(done, false)
      await sendDocument(home, bytes, name, `✅ FINAL ${done.quote_no} · ${done.company}`)
    } catch (e) { console.error('[CFO] final pdf failed:', e) }
    await proposeAndNotify({
      agentKey: 'quote-send',
      idempotencyKey: `quote-send:${q.id}:v${q.version}`,
      payload: { quote_id: q.id, version: q.version, quote_no: q.quote_no, to: done.answers.email },
      chatId: home,
      text:
        `📧 Email the final quote <b>${done.quote_no}</b> (${fmtMYR(done.total_local)}) to ` +
        `<b>${esc(done.answers.contact_person)}</b> &lt;${esc(done.answers.email)}&gt;?` +
        (mailConfigured() ? '' : `\n⚠️ Gmail isn't connected yet — approving will fail safely; send the PDF above yourself.`),
      expiresInH: 24 * 7,
    })
  }
  return { kind: 'quote_final', quote_id: q.id, quote_no: q.quote_no, total_local: q.total_local }
}

export async function execSend(p: any) {
  const q = await getQuote(Number(p?.quote_id))
  if (!q) throw new Error('quote not found')
  if (q.status !== 'approved' || q.version !== p.version) throw new Error(`quote ${p.quote_no} is no longer approved/unchanged — nothing sent`)
  if (q.answers.email !== p.to) throw new Error('client email changed since approval — nothing sent')
  const { bytes, name } = await pdfFor(q, false)
  const a = q.answers
  await sendMail({
    to: a.email,
    subject: `Quotation ${q.quote_no} — ${a.artist} @ ${venueLabel(a)} | 43 报价单`,
    text:
      `Dear ${a.contact_person},\n\nThank you for your enquiry. Please find attached our quotation ${q.quote_no} for ` +
      `${a.artist} at ${venueLabel(a)} (show date ${a.show_date}).\n\nTotal local expenses (incl. tax): ${fmtMYR(q.total_local)}.\n` +
      `The prices are valid for 30 days. Please let us know if you have any questions.\n\n` +
      `感谢您的询价，附件为本次报价单，有效期30天。如有任何疑问，欢迎随时联系我们。\n\nBest regards,\n${await picName(q)}\n43`,
    attachments: [{ filename: name, content: Buffer.from(bytes), contentType: 'application/pdf' }],
  })
  await patch(q.id, { status: 'sent', sent_at: nowISO() })
  await logRun('quote', 'ok', { step: 'sent', quote_id: q.id, quote_no: q.quote_no })
  return { kind: 'quote_sent', quote_id: q.id, quote_no: q.quote_no, to: a.email }
}

export async function execFollowup(p: any) {
  const q = await getQuote(Number(p?.quote_id))
  if (!q) throw new Error('quote not found')
  if (q.status !== 'sent') throw new Error(`quote ${q.quote_no} is "${STATUS_LABEL[q.status]}" — no follow-up sent`)
  await sendMail({ to: q.answers.email, subject: `Re: Quotation ${q.quote_no} — ${q.answers.artist}`, text: String(p.text || '') })
  await patch(q.id, { last_followup_at: nowISO() })
  await logRun('quote', 'ok', { step: 'followup', quote_id: q.id })
  return { kind: 'quote_followup', quote_id: q.id, quote_no: q.quote_no, to: q.answers.email }
}

// ------------------------------------------------------------------ 🟢 9am summary + 🟡 follow-ups
const DAY = 86_400_000
export async function quoteDaily(): Promise<string> {
  const qs = await listQuotes()
  if (!qs.length) return ''
  const by = (st: string) => qs.filter(q => q.status === st)
  const today = todayISO()
  const quiet = by('sent').filter(q => {
    const last = Date.parse(q.last_followup_at || q.sent_at || '')
    return Number.isFinite(last) && Date.now() - last >= 3 * DAY
  })
  for (const q of quiet) {
    const a = q.answers
    const days = Math.floor((Date.now() - Date.parse(q.sent_at!)) / DAY)
    const text =
      `Dear ${a.contact_person},\n\nJust following up on our quotation ${q.quote_no} for ${a.artist} at ${venueLabel(a)}, ` +
      `sent ${days} days ago. Do you have any questions, or anything you'd like us to adjust? ` +
      `We'd be glad to help lock in your dates.\n\n想跟进一下我们之前发送的报价单，如有任何问题或需要调整，欢迎随时告诉我们。\n\nBest regards,\n43`
    const chat = homeChat(q)
    if (!chat) continue
    await proposeAndNotify({
      agentKey: 'quote-followup',
      idempotencyKey: `quote-followup:${q.id}:${today}`,
      payload: { quote_id: q.id, text },
      chatId: chat,
      text: `⏰ <b>${q.quote_no}</b> · ${esc(q.company)} — sent ${days}d ago, no reply.\nSend this follow-up email to ${esc(a.email)}?\n\n<i>${esc(text)}</i>`,
      expiresInH: 24,
    })
  }
  const n = (st: string) => by(st).length
  return (
    `🧾 <b>Quotes</b>: ${n('open')} waiting for client · ${n('pending')} need approval · ${n('approved')} ready to send · ` +
    `${n('sent')} sent · ${n('accepted')} won · ${n('lost')} lost` +
    (quiet.length ? `\n⏰ ${quiet.length} quiet 3+ days — follow-up drafts sent for your tap.` : '')
  )
}

// ------------------------------------------------------------------ edits (app)
export async function saveEdits(id: number, edits: { key: string; qty: number; unit: number }[], feeRate: number, isAdmin: boolean) {
  const q = await getQuote(id)
  if (!q) throw new Error('Quote not found.')
  if (!['pending', 'rejected', 'approved'].includes(q.status)) throw new Error('This quote can no longer be edited.')
  if (!Number.isFinite(feeRate) || feeRate < 0 || feeRate > 30) throw new Error('Fee must be between 0% and 30%.')
  if (!isAdmin && feeRate < PM_MIN_FEE_RATE) throw new Error('PMs can lower the operation fee to 10% at most. Ask Happy for more.')
  const byKey = new Map(edits.map(e => [e.key, e]))
  const lines = q.lines.map(l => {
    const e = byKey.get(l.key)
    if (!e) return l
    const qty = Math.max(0, Math.round(Number(e.qty) || 0))
    const unit = Math.max(0, Math.round((Number(e.unit) || 0) * 100) / 100)
    return { ...l, qty, unit, amount: Math.round(qty * unit * 100) / 100, flagged: l.flagged && !(qty * unit) }
  })
  await patch(id, { lines, fee_rate: feeRate, total_local: quoteTotals(lines, feeRate).local })
}

export async function closeQuote(id: number, outcome: 'accepted' | 'lost') {
  const q = await getQuote(id)
  if (!q || q.status !== 'sent') throw new Error('Only a sent quote can be marked won or lost.')
  await patch(id, { status: outcome, closed_at: nowISO() })
  await logRun('quote', 'ok', { step: outcome, quote_id: id, by: 'human' })
}

function esc(v: unknown) {
  return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}
