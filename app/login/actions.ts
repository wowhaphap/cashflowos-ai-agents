'use server'

import crypto from 'crypto'
import { redirect } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import {
  endSession, getUserByEmail, hashPassword, homeFor, passwordProblem,
  startSession, userCount, verifyPassword,
} from '@/lib/auth'

export type FormState = { error?: string }

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim()
const slow = () => new Promise(r => setTimeout(r, 600)) // blunts password guessing

export async function loginAction(_: FormState, f: FormData): Promise<FormState> {
  const email = str(f, 'email').toLowerCase()
  const password = String(f.get('password') ?? '')
  const u = email ? await getUserByEmail(email) : null
  if (!u || !u.active || !verifyPassword(password, u.password_hash)) {
    await slow()
    return { error: "That email and password don't match." }
  }
  await startSession(u.id)
  redirect(u.is_admin ? '/park' : homeFor(u))
}

// First run only: creates the first Admin. Needs the old app passcode, so a
// stranger can't claim the empty app before the owner does.
export async function setupAction(_: FormState, f: FormData): Promise<FormState> {
  if ((await userCount()) !== 0) return { error: 'Setup is already done. Please log in.' }

  const passcode = (process.env.APP_PASSCODE ?? '').trim()
  const given = str(f, 'passcode')
  const a = crypto.createHash('sha256').update(given).digest()
  const b = crypto.createHash('sha256').update(passcode).digest()
  if (!passcode || !crypto.timingSafeEqual(a, b)) {
    await slow()
    return { error: "That app passcode doesn't match." }
  }

  const name = str(f, 'name')
  const email = str(f, 'email').toLowerCase()
  const password = String(f.get('password') ?? '')
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) return { error: 'Enter your name and a valid email.' }
  const bad = passwordProblem(password, String(f.get('confirm') ?? ''))
  if (bad) return { error: bad }

  const owner = (process.env.OWNER_CHAT_ID ?? '').trim()
  const { data, error } = await supabase
    .from('app_users')
    .insert({
      name, email, password_hash: hashPassword(password), is_admin: true, active: true,
      perms: {}, telegram_id: /^-?\d+$/.test(owner) ? owner : null,
    })
    .select('id')
    .single()
  if (error || !data) return { error: `Couldn't create the account: ${error?.message ?? 'unknown error'}` }

  await startSession(data.id)
  redirect('/')
}

export async function logoutAction() {
  await endSession()
  redirect('/login')
}
