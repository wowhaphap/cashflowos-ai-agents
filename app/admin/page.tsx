import { listUsers, requireAdmin } from '@/lib/auth'
import { fmtDateTime } from '@/lib/records'
import { InviteForm, SyncBox, UserCard, type AdminUserRow } from './AdminForms'
import { sheetSyncConfigured } from '@/lib/sheet-sync'

export const dynamic = 'force-dynamic'

export default async function Admin() {
  const me = await requireAdmin()
  const users = await listUsers()
  const rows: AdminUserRow[] = users.map(u => ({
    id: u.id,
    name: u.name,
    email: u.email,
    isAdmin: u.is_admin,
    perms: u.perms,
    telegramId: u.telegram_id ?? '',
    status: u.password_hash ? 'active' : 'invited',
    lastLogin: u.last_login_at ? fmtDateTime(u.last_login_at) : 'never',
    isMe: u.id === me.id,
  }))

  return (
    <>
      <h1 className="ph">Admin</h1>
      <p className="cap">Invite your team and choose what each person can open. <b>View</b> = read only. <b>Edit</b> = can add, change and approve. The Telegram bot follows the same rights.</p>

      <div className="admin-grid">
        <div>
          <p className="rowlabel">Team ({rows.length})</p>
          {rows.map(u => <UserCard key={u.id} u={u} />)}
        </div>
        <div>
          <SyncBox configured={sheetSyncConfigured()} />
          <InviteForm />
        </div>
      </div>
    </>
  )
}
