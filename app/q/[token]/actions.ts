'use server'

import { after } from 'next/server'
import { cleanAnswers, submitAnswers, draftAndPropose } from '@/lib/quotes'

export type FormState = { ok?: boolean; problems?: string[]; error?: string }

// The client's one-time submit. Saves the answers, then (after the page has
// answered) the Quotation Agent drafts the quote and asks the PM / Happy to approve.
export async function submitQuoteForm(_: FormState, fd: FormData): Promise<FormState> {
  const token = String(fd.get('token') || '')
  const raw: Record<string, any> = {}
  for (const k of new Set(fd.keys())) {
    if (k === 'token' || k.startsWith('$')) continue
    const all = fd.getAll(k).map(String)
    raw[k] = k === 'services' || k === 'booths' ? all : all[0]
  }
  const { answers, problems } = cleanAnswers(raw)
  if (problems.length) return { problems }
  const q = await submitAnswers(token, answers)
  if (!q) return { error: 'This link has already been used or is no longer valid. Please contact 43 for a new one.' }
  after(() => draftAndPropose(q.id).catch(e => console.error('[CFO] quote draft failed:', e)))
  return { ok: true }
}
