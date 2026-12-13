'use server'

import { revalidatePath } from 'next/cache'
import { getCurrentUser, toPublic } from '@/lib/auth'
import { canEdit } from '@/lib/tabs'
import { createQuoteLink, saveEdits, resubmit, closeQuote } from '@/lib/quotes'

export type QState = { ok?: boolean; message?: string; error?: string; url?: string }

async function editor() {
  const me = await getCurrentUser()
  if (!me || !canEdit(toPublic(me), 'quotes')) throw new Error("You don't have Edit rights on Quotes.")
  return me
}
const fail = (e: any): QState => ({ error: String(e?.message || e) })

/** 🟢 Make a client form link (from the app). */
export async function newLinkAction(_: QState, fd: FormData): Promise<QState> {
  try {
    const me = await editor()
    const company = String(fd.get('company') || '').trim()
    if (!company) return { error: 'Type the company name first.' }
    const { url } = await createQuoteLink({ company, userId: me.id, chatId: me.telegram_id ? Number(me.telegram_id) : null })
    revalidatePath('/quotes')
    return { ok: true, url, message: 'Send this link to the client:' }
  } catch (e) { return fail(e) }
}

/** Save qty / price / fee edits, then re-ask approval (new version). */
export async function saveQuoteAction(_: QState, fd: FormData): Promise<QState> {
  try {
    const me = await editor()
    const id = Number(fd.get('id'))
    const keys = fd.getAll('key').map(String)
    const edits = keys.map(k => ({ key: k, qty: Number(fd.get(`qty:${k}`)), unit: Number(fd.get(`unit:${k}`)) }))
    await saveEdits(id, edits, Number(fd.get('fee_rate')), me.is_admin)
    const q = await resubmit(id)
    revalidatePath(`/quotes/${id}`)
    revalidatePath('/quotes')
    return { ok: true, message: `Saved as ${q.quote_no} and sent for approval in Telegram.` }
  } catch (e) { return fail(e) }
}

/** A human marks the outcome — the robot never does. */
export async function closeQuoteAction(_: QState, fd: FormData): Promise<QState> {
  try {
    await editor()
    const id = Number(fd.get('id'))
    const outcome = fd.get('outcome') === 'accepted' ? 'accepted' : 'lost'
    await closeQuote(id, outcome)
    revalidatePath(`/quotes/${id}`)
    revalidatePath('/quotes')
    return { ok: true, message: outcome === 'accepted' ? 'Marked as won 🎉' : 'Marked as lost.' }
  } catch (e) { return fail(e) }
}
