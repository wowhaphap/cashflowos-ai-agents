import { requireUser } from '@/lib/auth'

export const dynamic = 'force-dynamic'

export default async function NoAccess() {
  await requireUser()
  return (
    <>
      <h1 className="ph">No access yet</h1>
      <p className="cap">Your account works, but no tabs are switched on for you. Ask your admin to give you access in the Admin tab.</p>
    </>
  )
}
