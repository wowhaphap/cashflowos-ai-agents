'use client'
import { useActionState } from 'react'
import { loginAction, setupAction, type FormState } from './actions'

export default function AuthForm({ mode }: { mode: 'login' | 'setup' }) {
  const [state, act, busy] = useActionState<FormState, FormData>(
    mode === 'setup' ? setupAction : loginAction,
    {},
  )
  return (
    <form action={act} className="auth-form">
      {mode === 'setup' ? (
        <>
          <h1>Create the first Admin</h1>
          <p className="cap">One-time setup. You&apos;ll manage everyone else from the Admin tab.</p>
          <label>Your name<input className="input" name="name" autoComplete="name" required /></label>
          <label>Email<input className="input" name="email" type="email" autoComplete="email" required /></label>
          <label>Password<input className="input" name="password" type="password" autoComplete="new-password" minLength={8} required /></label>
          <label>Confirm password<input className="input" name="confirm" type="password" autoComplete="new-password" minLength={8} required /></label>
          <label>Current app passcode<input className="input" name="passcode" type="password" autoComplete="off" required /></label>
        </>
      ) : (
        <>
          <h1>Welcome back</h1>
          <p className="cap">Log in to 43 Office.</p>
          <label>Email<input className="input" name="email" type="email" autoComplete="email" required autoFocus /></label>
          <label>Password<input className="input" name="password" type="password" autoComplete="current-password" required /></label>
        </>
      )}
      {state.error ? <p className="login-error">{state.error}</p> : null}
      <button className="btn block" disabled={busy}>
        {busy ? 'Please wait…' : mode === 'setup' ? 'Create Admin account' : 'Log in'}
      </button>
      {mode === 'login' ? (
        <p className="auth-foot">Forgot your password? Ask your admin for a new invite link.</p>
      ) : null}
    </form>
  )
}
