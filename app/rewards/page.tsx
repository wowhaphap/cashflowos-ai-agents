// Rewards shop: spend game points. Every request goes to an admin on Telegram
// (Approve / Reject). Points are held while pending and come back if rejected.
import { requireUser } from '@/lib/auth'
import { fmtDateTime } from '@/lib/records'
import { getPlayers, listRewards, myRedemptions, recentPoints } from '@/lib/game'
import { RedeemButton } from '@/app/game/GameForms'
import Stat from '@/app/_components/Stat'

export const dynamic = 'force-dynamic'

export default async function Rewards() {
  const me = await requireUser()
  const [players, rewards, reqs, recent] = await Promise.all([
    getPlayers().catch(() => []), listRewards().catch(() => []), myRedemptions(me.id).catch(() => []), recentPoints(me.id).catch(() => []),
  ])
  const mine = players.find(p => p.id === me.id)
  const balance = mine?.balance ?? 0

  return (
    <>
      <h1 className="ph">Rewards</h1>
      <p className="cap">Spend your points. Each request goes to an admin on Telegram to approve. Points are held while waiting and come back if it&apos;s rejected.</p>

      <div className="grid">
        <Stat label="Points to spend" value={balance.toLocaleString()} />
        <Stat label="Level" value={mine?.level ?? 1} />
        <Stat label="Earned this week" value={mine?.week ?? 0} />
        <Stat label="Earned all time" value={mine?.earned ?? 0} />
      </div>

      <p className="rowlabel">Shop</p>
      {rewards.length === 0 ? <p className="cap">No rewards yet. An admin can add them in Admin.</p> : (
        <div className="shop">
          {rewards.map(r => (
            <div key={r.id} className="card pad shop-item">
              <p className="shop-name">{r.name}</p>
              <p className="shop-cost">{r.cost.toLocaleString()} pts</p>
              <div className="stage3d-bar light"><span style={{ width: `${Math.min(100, Math.round((balance / r.cost) * 100))}%` }} /></div>
              <RedeemButton id={r.id} cost={r.cost} can={balance >= r.cost} />
            </div>
          ))}
        </div>
      )}

      <div className="game-row">
        <div className="card pad">
          <p className="card-title">My requests</p>
          {reqs.length === 0 ? <p className="cap" style={{ margin: 0 }}>None yet.</p> : (
            <ul className="plain-list">
              {reqs.map((r: any) => (
                <li key={r.id}><span>{r.reward_name}<small>{fmtDateTime(r.created_at)}</small></span><span className={`pill ${r.status === 'pending' ? 'pending' : r.status}`}>{r.status} · {r.cost} pts</span></li>
              ))}
            </ul>
          )}
        </div>
        <div className="card pad">
          <p className="card-title">Latest points</p>
          {recent.length === 0 ? <p className="cap" style={{ margin: 0 }}>Finish a task or mark an invoice paid to start earning.</p> : (
            <ul className="plain-list">
              {recent.map((p: any, i: number) => (
                <li key={i}><span>{p.reason}<small>{fmtDateTime(p.created_at)}</small></span><b className="pos">+{p.points}</b></li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  )
}
