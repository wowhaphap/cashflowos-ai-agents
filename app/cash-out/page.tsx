// 👉 This is your Cash Out tab — money going OUT, including receipts your robot
// files for you. Safe to edit the columns/labels. It reads the ONE `records`
// table, filtered to category='cash_out'. Rows with meta.auto_filed = the Vault
// agent filed them on autopilot (🟢) — we badge those so you can spot them.
import { getRecords, m, todayISO, totals, fmtTotals, recMoney } from '@/lib/records'
import Empty from '@/app/_components/Empty'
import Stat from '@/app/_components/Stat'
import { requireTab, toPublic } from '@/lib/auth'
import { canEdit } from '@/lib/tabs'
import { DoneButton } from '@/app/game/GameForms'

export const dynamic = 'force-dynamic'

export default async function CashOut() {
  const me = await requireTab('cash-out')
  const edit = canEdit(toPublic(me), 'cash-out')
  const all = await getRecords()
  const rows = all.filter(r => r.category === 'cash_out')

  const total = totals(rows)
  // Spend so far this calendar month (by due_date, the date the money moved).
  const monthPrefix = todayISO().slice(0, 7) // YYYY-MM
  const thisMonth = rows
    .filter(r => (r.due_date || '').slice(0, 7) === monthPrefix)

  // How many the robot filed for you without asking (the autopilot count).
  const autoFiled = rows.filter(r => r.meta?.auto_filed).length

  // Newest spend first (most recent due_date at the top).
  const sorted = [...rows].sort((a, b) => (b.due_date || '').localeCompare(a.due_date || ''))

  return (
    <>
      <h1 className="ph">Cash Out</h1>
      <p className="cap">Money going out — including receipts your robot files for you.</p>

      <div className="grid">
        <Stat label="Total out" value={fmtTotals(total)} />
        <Stat label="This month" value={fmtTotals(totals(thisMonth))} />
        <Stat label="🤖 Auto-filed" value={autoFiled} />
      </div>

      {all.length === 0 ? (
        <Empty />
      ) : rows.length === 0 ? (
        <Empty label="money-out" />
      ) : (
        <table className="tbl">
          <thead>
            <tr>
              <th>What</th>
              <th>Category</th>
              <th>Status</th>
              <th>Date</th>
              <th>Amount</th>
              {edit ? <th></th> : null}
            </tr>
          </thead>
          <tbody>
            {sorted.map(r => (
              <tr key={r.id}>
                <td data-label="What">
                  {r.title}
                  {r.meta?.event ? <div className="sub">{r.meta.event}</div> : null}
                  {r.meta?.auto_filed ? (
                    <span className="pill filed" style={{ marginLeft: 8 }}>🤖 auto-filed</span>
                  ) : null}
                </td>
                <td data-label="Category">{m(r, 'category')}</td>
                <td data-label="Status">
                  <span className={`pill ${r.status || '—'}`}>{r.status || '—'}</span>
                </td>
                <td data-label="Date">{r.due_date || '—'}</td>
                <td data-label="Amount">{recMoney(r)}</td>
                {edit ? <td data-label="">{!['paid', 'filed', 'done', 'closed', 'received', 'reversed'].includes((r.status || '').toLowerCase()) ? <DoneButton id={r.id} label="Mark paid" /> : null}</td> : null}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  )
}
