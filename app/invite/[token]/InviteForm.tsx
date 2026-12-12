'use client'
import { useActionState } from 'react'
import { acceptInviteAction } from './actions'

export default function InviteForm({ token, name, email }: { token: string; name: string; email: string }) {
  const [state, act, busy] = useActionState(acceptInviteAction, {} as { error?: string })
  return (
    <form action={act} className="auth-form">
      <h1>Hi {name.split(' ')[0] || 'there'} 👋</h1>
      <p className="cap">Set a password for <b>{email}</b>. You&apos;ll use it to log in from now on.</p>
      <input type="hidden" name="token" value={token} />
      <label>New password<input className="input" name="password" type="password" autoComplete="new-password" minLength={8} required autoFocus /></label>
      <label>Confirm password<input className="input" name="confirm" type="password" autoComplete="new-password" minLength={8} required /></label>
      {state.error ? <p className="login-error">{state.error}</p> : null}
      <button className="btn block" disabled={busy}>{busy ? 'Please wait…' : 'Set password & log in'}</button>
    </form>
  )
}
