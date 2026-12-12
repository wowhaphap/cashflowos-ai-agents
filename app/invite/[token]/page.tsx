import { findInvite } from '@/lib/auth'
import InviteForm from './InviteForm'

export const dynamic = 'force-dynamic'

export default async function Invite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const inv = await findInvite(token)
  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="auth-brand">
          <img src="/icons/logo-mark.png" alt="" aria-hidden="true" /> 43 Office
        </div>
        {inv ? (
          <InviteForm token={token} name={inv.user.name} email={inv.user.email} />
        ) : (
          <div className="auth-form">
            <h1>This link has expired</h1>
            <p className="cap">Invite links work once and last 7 days. Ask your admin for a new one.</p>
            <a className="btn block" href="/login">Go to log in</a>
          </div>
        )}
      </div>
    </div>
  )
}
