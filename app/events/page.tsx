// Events: profit per event, from the bank ledger's Event column (Google Sheet sync).
// Income = money in that isn't investor money. Investment is shown on its own, so a
// cheque from an investor never looks like event profit. Profit = income − costs.
import { getRecords, rm, type Rec } from '@/lib/records'
import Empty from '@/app/_components/Empty'
import Stat from '@/app/_components/Stat'
import { requireTab } from '@/lib/auth'

export const dynamic = 'force-dynamic'

const NO_EVENT = 'No event (company overhead)'
const isInvestment = (r: Rec) => String(r.meta?.category || '').toLowerCase() === 'investment'

type Ev = { name: string; income: number; investment: number; costs: number; rows: Rec[]; last: string }

export default async function Events() {
  await requireTab('events')
  const all = await getRecords()
  const money = all.filter(r => r.category === 'cash_in' || r.category === 'cash_out')

  const map = new Map<string, Ev>()
  for (const r of money) {
    const name = String(r.meta?.event || '').trim() || NO_EVENT
    const e = map.get(name) ?? { name, income: 0, investment: 0, costs: 0, rows: [], last: '' }
    const amt = Number(r.amount || 0)
    if (r.category === 'cash_out') e.costs += amt
    else if (isInvestment(r)) e.investment += amt
    else e.income += amt
    e.rows.push(r)
    if ((r.due_date || '') > e.last) e.last = r.due_date || ''
    map.set(name, e)
  }
  const events = [...map.values()]
    .filter(e => e.name !== NO_EVENT)
    .sort((a, b) => b.last.localeCompare(a.last))
  const overhead = map.get(NO_EVENT)

  const income = events.reduce((s, e) => s + e.income, 0)
  const costs = events.reduce((s, e) => s + e.costs, 0)

  return (
    <>
      <h1 className="ph">Events</h1>
      <p className="cap">Profit per event, in HKD, from the Jikasei bank ledger. Tap an event to see every payment.</p>

      <div className="grid">
        <Stat label="Events" value={events.length} />
        <Stat label="Event income" value={rm(income)} />
        <Stat label="Event costs" value={rm(costs)} />
        <Stat label="Event profit" value={rm(income - costs)} />
      </div>

      {money.length === 0 ? (
        <Empty />
      ) : (
        <>
          <p className="rowlabel">By event, newest first</p>
          {events.map(e => <EventCard key={e.name} e={e} />)}
          {overhead ? (
            <>
              <p className="rowlabel">Not tied to an event</p>
              <EventCard e={overhead} />
            </>
          ) : null}
        </>
      )}
    </>
  )
}

function EventCard({ e }: { e: Ev }) {
  const profit = e.income - e.costs
  const rows = [...e.rows].sort((a, b) => (b.due_date || '').localeCompare(a.due_date || ''))
  return (
    <details className="card ev">
      <summary>
        <span>
          <b>{e.name}</b>
          <span className="sub">{e.rows.length} payments{e.last ? ` · last ${e.last}` : ''}{e.investment ? ` · investment ${rm(e.investment)}` : ''}</span>
        </span>
        <span className="num"><span className="sub">Income</span>{rm(e.income)}</span>
        <span className="num"><span className="sub">Costs</span>{rm(e.costs)}</span>
        <span className={`num ${profit >= 0 ? 'pos' : 'neg'}`}><span className="sub">Profit</span>{rm(profit)}</span>
      </summary>
      <table className="tbl">
        <thead>
          <tr><th>Date</th><th>What</th><th>Type</th><th>Account</th><th>Amount</th></tr>
        </thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.id}>
              <td data-label="Date">{r.due_date || '—'}</td>
              <td data-label="What">{r.title}</td>
              <td data-label="Type">{r.meta?.category || (r.category === 'cash_in' ? 'In' : 'Out')}</td>
              <td data-label="Account">{r.meta?.account || '—'}</td>
              <td data-label="Amount" className={`num ${r.category === 'cash_in' ? 'pos' : 'neg'}`}>
                {r.category === 'cash_in' ? '+' : '−'}{rm(r.amount)}
                {r.meta?.currency && r.meta.currency !== 'HKD' ? <span className="sub">{r.meta.currency} {Number(r.meta.original).toLocaleString('en-HK')}</span> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  )
}
