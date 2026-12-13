import Link from 'next/link'
import { getRecords, getFunnel, totals, minus, fmtTotals } from '@/lib/records'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import { requireTab, toPublic } from '@/lib/auth'
import { canView, initials } from '@/lib/tabs'
import FunnelBar from '@/app/_components/FunnelBar'
import Stat from '@/app/_components/Stat'
import Stage3D from '@/app/_components/Stage3D'
import Leaderboard from '@/app/game/Leaderboard'
import { getPlayers, stageEvents } from '@/lib/game'

export const dynamic = 'force-dynamic'

// Count of proposals still waiting on a human YES — the 🙋 number.
async function proposedCount(): Promise<number> {
  if (!supabaseConfigured) return 0
  const { count, error } = await supabase
    .from('agent_actions')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'proposed')
  if (error) return 0
  return count ?? 0
}

export default async function Dashboard() {
  const me = await requireTab('dashboard')
  const pub = toPublic(me)
  const seeMoney = canView(pub, 'cash-in') && canView(pub, 'cash-out')
  const seeApprovals = canView(pub, 'approvals')

  const [rows, waiting, players] = await Promise.all([
    getRecords(),
    seeApprovals ? proposedCount() : Promise.resolve(0),
    getPlayers().catch(() => []),
  ])
  const stage = stageEvents(rows).map(({ name, date, pct, tasks, pay, ms }) => ({ name, date, pct, tasks, pay, ms }))
  const mine = players.find(p => p.id === me.id)
  const funnel = getFunnel(rows)

  // Money that hasn't moved yet (unpaid invoices / bills) is not counted as in or out.
  const WAITING = ['waiting', 'overdue', 'unpaid', 'pending', 'to pay']
  const waitingRow = (r: (typeof rows)[number]) => WAITING.includes((r.status || '').toLowerCase())
  const sum = (cat: string, waiting: boolean) =>
    rows.filter(r => r.category === cat && waitingRow(r) === waiting)

  const cashIn = totals(sum('cash_in', false))
  const cashOut = totals(sum('cash_out', false))
  const net = minus(cashIn, cashOut)
  const owed = totals(sum('cash_in', true))
  const firstName = (me.name || '').split(' ')[0] || 'there'

  return (
    <>
      <h1 className="ph">Dashboard</h1>
      <p className="cap">Hi {firstName}. Your event stage, your points, the money, and what needs your YES.</p>

      <Stage3D events={stage} />

      <div className="game-row">
        <div className="card pad mypts">
          <p className="card-title">My points</p>
          <p className="mypts-big">{(mine?.balance ?? 0).toLocaleString()}<small> pts to spend</small></p>
          <p className="mypts-lvl">Level {mine?.level ?? 1}<span>{mine?.into ?? 0} / {mine?.size ?? 200} to level {(mine?.level ?? 1) + 1}</span></p>
          <div className="stage3d-bar"><span style={{ width: `${Math.round(((mine?.into ?? 0) / (mine?.size ?? 200)) * 100)}%` }} /></div>
          <p className="mypts-sub">This week +{mine?.week ?? 0} · All time {mine?.earned ?? 0}</p>
          <Link href="/rewards" className="btn" style={{ marginTop: 14, display: 'inline-block' }}>Rewards shop ›</Link>
        </div>
        <Leaderboard players={players.map(({ id, name, week, earned, level }) => ({ id, name, week, earned, level }))} meId={me.id} />
      </div>

      <div className="dash">
        <div className="dash-main">
          <FunnelBar funnel={funnel} />

          {seeMoney ? (
            <>
              <p className="rowlabel">The Money</p>
              <div className="grid">
                <Stat label="Cash In" value={fmtTotals(cashIn)} />
                <Stat label="Cash Out" value={fmtTotals(cashOut)} />
                <Stat label="Net" value={fmtTotals(net)} />
                <Stat label="Who Owes Me" value={fmtTotals(owed)} />
              </div>
            </>
          ) : null}

          {seeApprovals ? (
            <Link href="/approvals" className="darkcard">
              <span className="ring" style={{ ['--p' as any]: waiting > 0 ? 75 : 100 }}>
                <span>{waiting}</span>
              </span>
              <span className="dc-body">
                <b>Needs your YES</b>
                <small>{waiting > 0 ? `${waiting} robot proposal${waiting > 1 ? 's' : ''} waiting` : 'All clear right now'}</small>
              </span>
              <span className="dc-go" aria-hidden="true">›</span>
            </Link>
          ) : null}
        </div>

        <aside className="profile card">
          <div className="pf-avatar">
            <span className="avatar lg">{initials(me.name, me.email)}</span>
          </div>
          <p className="pf-name">{me.name || me.email}</p>
          <p className="pf-role">{me.is_admin ? 'Admin' : 'Team member'}</p>
          {seeMoney ? (
            <>
              <p className="pf-balance">{fmtTotals(net)}</p>
              <p className="pf-cap">Current net balance</p>
              <div className="pf-split">
                <div><small>Cash in</small><b className="in">{fmtTotals(cashIn)}</b></div>
                <div><small>Cash out</small><b className="out">{fmtTotals(cashOut)}</b></div>
              </div>
            </>
          ) : (
            <p className="pf-cap" style={{ marginTop: 18 }}>Welcome to 43 Office.</p>
          )}
        </aside>
      </div>
    </>
  )
}
