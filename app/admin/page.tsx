import { listUsers, requireAdmin } from '@/lib/auth'
import { fmtDateTime } from '@/lib/records'
import { InviteForm, UserCard, type AdminUserRow } from './AdminForms'
import { getSettings, listRewards, pendingRedemptions, RULE_LABELS } from '@/lib/game'
import { RulesForm, RewardRow, DecideRedemption } from '@/app/game/GameForms'

export const dynamic = 'force-dynamic'

export default async function Admin() {
  const me = await requireAdmin()
  const [users, settings, rewards, pending] = await Promise.all([
    listUsers(), getSettings(), listRewards().catch(() => []), pendingRedemptions().catch(() => []),
  ])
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
        <InviteForm />
      </div>

      <h2 className="ph2">Team game</h2>
      <p className="cap">Points per action, the rewards shop, and reward requests. Requests are also sent to admins on Telegram with Approve / Reject buttons.</p>
      <div className="admin-grid">
        <RulesForm rules={settings.rules as any} labels={RULE_LABELS} levelSize={settings.levelSize} />
        <div>
          <div className="card pad" style={{ marginBottom: 16 }}>
            <p className="rowlabel" style={{ marginTop: 0 }}>Rewards shop</p>
            {rewards.map(r => <RewardRow key={r.id} r={r} />)}
            <RewardRow />
          </div>
          <div className="card pad">
            <p className="rowlabel" style={{ marginTop: 0 }}>Waiting for approval ({pending.length})</p>
            {pending.length === 0 ? <p className="cap" style={{ margin: 0 }}>Nothing waiting.</p> : pending.map((r: any) => (
              <div key={r.id} className="reward-row">
                <span style={{ flex: 1 }}><b>{r.who}</b>: {r.reward_name} · {r.cost} pts</span>
                <DecideRedemption id={r.id} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  )
}
