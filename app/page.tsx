import Link from 'next/link'
import { getRecords, getFunnel, rm } from '@/lib/records'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import { requireTab, toPublic } from '@/lib/auth'
import { canView, initials } from '@/lib/tabs'
import FunnelBar from '@/app/_components/FunnelBar'
import Stat from '@/app/_components/Stat'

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

  const [rows, waiting] = await Promise.all([getRecords(), seeApprovals ? proposedCount() : Promise.resolve(0)])
  const funnel = getFunnel(rows)

  const sum = (cat: string, statuses?: string[]) =>
    rows
      .filter(r => r.category === cat && (!statuses || statuses.includes((r.status || '').toLowerCase())))
      .reduce((s, r) => s + Number(r.amount || 0), 0)

  const cashIn = sum('cash_in')
  const cashOut = sum('cash_out')
  const net = cashIn - cashOut
  const owed = sum('cash_in', ['waiting', 'overdue', 'unpaid', 'pending'])
  const firstName = (me.name || '').split(' ')[0] || 'there'

  return (
    <>
      <h1 className="ph">Dashboard</h1>
      <p className="cap">Hi {firstName}. The river, the money, and what needs your YES.</p>

      <div className="dash">
        <div className="dash-main">
          <FunnelBar funnel={funnel} />

          {seeMoney ? (
            <>
              <p className="rowlabel">The Money</p>
              <div className="grid">
                <Stat label="Cash In" value={rm(cashIn)} />
                <Stat label="Cash Out" value={rm(cashOut)} />
                <Stat label="Net" value={rm(net)} />
                <Stat label="Who Owes Me" value={rm(owed)} />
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
              <p className="pf-balance">{rm(net)}</p>
              <p className="pf-cap">Current net balance</p>
              <div className="pf-split">
                <div><small>Cash in</small><b className="in">{rm(cashIn)}</b></div>
                <div><small>Cash out</small><b className="out">{rm(cashOut)}</b></div>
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
