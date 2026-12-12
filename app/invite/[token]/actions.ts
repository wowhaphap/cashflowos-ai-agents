'use server'

import { redirect } from 'next/navigation'
import { acceptInvite, homeFor, passwordProblem, startSession } from '@/lib/auth'

export async function acceptInviteAction(_: { error?: string }, f: FormData): Promise<{ error?: string }> {
  const token = String(f.get('token') ?? '')
  const password = String(f.get('password') ?? '')
  const bad = passwordProblem(password, String(f.get('confirm') ?? ''))
  if (bad) return { error: bad }
  const user = await acceptInvite(token, password)
  if (!user) return { error: 'This invite link has expired or was already used. Ask your admin for a new one.' }
  await startSession(user.id)
  redirect(homeFor(user))
}
