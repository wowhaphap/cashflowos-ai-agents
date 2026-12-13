import { redirect } from 'next/navigation'
import { getCurrentUser, homeFor, userCount } from '@/lib/auth'
import AuthForm from './AuthForm'

export const dynamic = 'force-dynamic'

// Log in with email + password. On the very first run (no users yet) this page
// instead creates the first Admin.
export default async function Login() {
  const me = await getCurrentUser()
  if (me) redirect(me.is_admin ? '/park' : homeFor(me))

  const count = await userCount()
  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="auth-brand">
          <img src="/icons/logo-mark.png" alt="" aria-hidden="true" /> 43 Office
        </div>
        {count === -1 ? (
          <p className="login-error">
            The users table isn&apos;t set up yet. Run <code>supabase/users.sql</code> in the Supabase SQL editor.
          </p>
        ) : count === 0 ? (
          <AuthForm mode="setup" />
        ) : (
          <AuthForm mode="login" />
        )}
      </div>
    </div>
  )
}
