// 👉 This is your Cash In tab — money coming IN. Safe to edit the columns/labels.
// It reads the ONE `records` table, filtered to category='cash_in'. Copy this file's
// shape when you add your own money tab.
import { getRecords, m, todayISO, totals, fmtTotals, recMoney } from '@/lib/records'
import Empty from '@/app/_components/Empty'
import Stat from '@/app/_components/Stat'
import { requireTab, toPublic } from '@/lib/auth'
import { canEdit } from '@/lib/tabs'
import { DoneButton } from '@/app/game/GameForms'

export const dynamic = 'force-dynamic'

// A cash-in row counts as "waiting" (not yet in the bank) if its status is one of
// these. Anything else (paid/received) is money that already landed.
const WAITING = ['waiting', 'unpaid', 'overdue', 'pending']

export default async function CashIn() {
  const me = await requireTab('cash-in')
  const edit = canEdit(toPublic(me), 'cash-in')
  const all = await getRecords()
  const rows = all.filter(r => r.category === 'cash_in')

  const isWaiting = (r: (typeof rows)[number]) => WAITING.includes((r.status || '').toLowerCase())
  // Overdue = still waiting AND the due date is in the past. We flag it, but never
  // change the stored status — the robot only surfaces it, the human decides.
  const isOverdue = (r: (typeof rows)[number]) =>
    isWaiting(r) && !!r.due_date && r.due_date < todayISO()

  const paid = totals(rows.filter(r => !isWaiting(r)))
  const waiting = totals(rows.filter(isWaiting))

  // Show the money still waiting first (that's what needs chasing), then the rest.
  const sorted = [...rows].sort((a, b) => Number(isWaiting(b)) - Number(isWaiting(a)) || (b.due_date || '').localeCompare(a.due_date || ''))

  return (
    <>
      <h1 className="ph">Cash In</h1>
      <p className="cap">Money coming in — paid vs waiting.</p>

      <div className="grid">
        <Stat label="Paid" value={fmtTotals(paid)} />
        <Stat label="Waiting" value={fmtTotals(waiting)} yes={Object.values(waiting).some(v => v > 0)} />
        <Stat label="Total tracked" value={fmtTotals(totals(rows))} />
      </div>

      {all.length === 0 ? (
        <Empty />
      ) : rows.length === 0 ? (
        <Empty label="money-in" />
      ) : (
        <table className="tbl">
          <thead>
            <tr>
              <th>What</th>
              <th>From</th>
              <th>Status</th>
              <th>Date</th>
              <th>Amount</th>
              {edit ? <th></th> : null}
            </tr>
          </thead>
          <tbody>
            {sorted.map(r => {
              const overdue = isOverdue(r)
              // An overdue row wears the red "overdue" pill even though its stored
              // status is still "waiting" — clearer for the human at a glance.
              const shownStatus = overdue ? 'overdue' : (r.status || '—')
              return (
                <tr key={r.id}>
                  <td data-label="What">{r.title}{r.meta?.event ? <div className="sub">{r.meta.event}</div> : null}</td>
                  <td data-label="From">{m(r, 'customer')}</td>
                  <td data-label="Status">
                    <span className={`pill ${shownStatus}`}>{shownStatus}</span>
                  </td>
                  <td data-label="Date">{r.due_date || '—'}</td>
                  <td data-label="Amount">{recMoney(r)}</td>
                  {edit ? <td data-label="">{isWaiting(r) ? <DoneButton id={r.id} label="Mark paid" /> : null}</td> : null}
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </>
  )
}
