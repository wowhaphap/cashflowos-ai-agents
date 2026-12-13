// Events: one card per event (concert, fan meeting, pop-up). Shows the budget (from
// the event's plan row, category 'event') next to what really happened (cash rows
// tagged with meta.event). Money still waiting is shown as "to collect" / "to pay"
// and never counted as profit until it is paid. Currencies are never converted:
// totals are kept per currency (budgets are in MYR).
import { getRecords, rm, recMoney, fmtTotals, minus, curOf, type Rec, type Totals } from '@/lib/records'
import Empty from '@/app/_components/Empty'
import Stat from '@/app/_components/Stat'
import { requireTab } from '@/lib/auth'
import { MILESTONES } from '@/lib/game'
import { MilestoneToggle } from '@/app/game/GameForms'

export const dynamic = 'force-dynamic'

const NO_EVENT = 'No event (company overhead)'
const WAITING = new Set(['waiting', 'unpaid', 'overdue', 'pending', 'to pay', 'to collect'])
const isWaiting = (r: Rec) => WAITING.has((r.status || '').toLowerCase())
const isInvestment = (r: Rec) => String(r.meta?.category || '').toLowerCase() === 'investment'

type Line = { item: string; cost: number; quote: number }
type Ev = {
  name: string
  plan: Rec | null
  income: Totals; investment: Totals; costs: Totals
  toCollect: Totals; toPay: Totals
  rows: Rec[]
  date: string
}

const blank = (name: string): Ev => ({ name, plan: null, income: {}, investment: {}, costs: {}, toCollect: {}, toPay: {}, rows: [], date: '' })
const add = (t: Totals, r: Rec) => { t[curOf(r)] = (t[curOf(r)] ?? 0) + Number(r.amount || 0) }
const has = (t: Totals) => Object.values(t).some(v => v !== 0)
const merge = (list: Totals[]) => list.reduce<Totals>((acc, t) => { for (const [k, v] of Object.entries(t)) acc[k] = (acc[k] ?? 0) + v; return acc }, {})

export default async function Events() {
  const me = await requireTab('events')
  const all = await getRecords()

  const map = new Map<string, Ev>()
  const get = (name: string) => map.get(name) ?? (map.set(name, blank(name)), map.get(name)!)

  for (const r of all) {
    if (r.category === 'event') {
      const e = get(String(r.meta?.event || r.title))
      e.plan = r
      if (r.due_date) e.date = r.due_date
      continue
    }
    if (r.category !== 'cash_in' && r.category !== 'cash_out') continue
    const e = get(String(r.meta?.event || '').trim() || NO_EVENT)
    if (isWaiting(r)) {
      if (r.category === 'cash_in') add(e.toCollect, r)
      else add(e.toPay, r)
    } else if (r.category === 'cash_out') add(e.costs, r)
    else if (isInvestment(r)) add(e.investment, r)
    else add(e.income, r)
    e.rows.push(r)
    if (!e.plan && (r.due_date || '') > e.date) e.date = r.due_date || ''
  }

  const events = [...map.values()].filter(e => e.name !== NO_EVENT).sort((a, b) => b.date.localeCompare(a.date))
  const overhead = map.get(NO_EVENT)
  const sum = (k: 'income' | 'costs' | 'toCollect' | 'toPay') => merge(events.map(e => e[k]))

  return (
    <>
      <h1 className="ph">Events</h1>
      <p className="cap">Budget (MYR) vs actual for every event. Amounts stay in their own currency, never converted. Tap an event to see the budget lines and every payment.</p>

      <div className="grid">
        <Stat label="Events" value={events.length} />
        <Stat label="Profit so far" value={fmtTotals(minus(sum('income'), sum('costs')))} />
        <Stat label="To collect" value={fmtTotals(sum('toCollect'))} yes={has(sum('toCollect'))} />
        <Stat label="To pay" value={fmtTotals(sum('toPay'))} yes={has(sum('toPay'))} />
      </div>

      {events.length === 0 && !overhead ? (
        <Empty />
      ) : (
        <>
          <p className="rowlabel">By event, latest first</p>
          {events.map(e => <EventCard key={e.name} e={e} admin={me.is_admin} />)}
          {overhead ? (
            <>
              <p className="rowlabel">Not tied to an event</p>
              <EventCard e={overhead} admin={false} />
            </>
          ) : null}
        </>
      )}
    </>
  )
}

function Money({ label, v, tone }: { label: string; v: number | Totals; tone?: boolean }) {
  const neg = typeof v === 'number' ? v < 0 : Object.values(v).some(x => x < 0)
  return <span className={`num${tone ? (neg ? ' neg' : ' pos') : ''}`}><span className="sub">{label}</span>{typeof v === 'number' ? rm(v) : fmtTotals(v)}</span>
}

function EventCard({ e, admin }: { e: Ev; admin: boolean }) {
  const profit = minus(e.income, e.costs)
  const p = e.plan?.meta ?? null
  const lines: Line[] = Array.isArray(p?.lines) ? p!.lines : []
  const rows = [...e.rows].sort((a, b) => (b.due_date || '').localeCompare(a.due_date || ''))
  const facts = [
    e.date ? (e.plan ? `show ${e.date}` : `last ${e.date}`) : '',
    p?.venue, p?.client ? `client ${p.client}` : '', p?.entity,
    has(e.investment) ? `investment ${fmtTotals(e.investment)}` : '',
  ].filter(Boolean).join(' · ')

  return (
    <details className="card ev">
      <summary>
        <span>
          <b>{e.name}</b>
          {e.plan ? <span className="pill planned" style={{ marginLeft: 8 }}>{e.plan.status}</span> : null}
          <span className="sub">{facts}</span>
        </span>
        {p ? <Money label="Budget profit" v={Number(p.budget_profit || 0)} tone /> : <Money label="Income" v={e.income} />}
        {has(e.toCollect) || has(e.toPay) ? (
          <span className="num"><span className="sub">To collect / to pay</span>{fmtTotals(e.toCollect)} / {fmtTotals(e.toPay)}</span>
        ) : <Money label="Costs" v={e.costs} />}
        <Money label="Profit so far" v={profit} tone />
      </summary>

      {p && e.plan ? (
        <div className="ms-row">
          <span className="sub" style={{ marginRight: 6 }}>Milestones{admin ? ' (tap to tick, +pts)' : ''}:</span>
          {MILESTONES.map(m => admin
            ? <MilestoneToggle key={m.key} planId={e.plan!.id} k={m.key} label={m.label} on={!!p.milestones?.[m.key]} />
            : <span key={m.key} className={`ms-chip${p.milestones?.[m.key] ? ' on' : ''}`}>{p.milestones?.[m.key] ? '✓ ' : '○ '}{m.label}</span>)}
        </div>
      ) : null}

      {p ? (
        <>
          <p className="rowlabel" style={{ padding: '0 18px' }}>
            Budget: cost {rm(Number(p.budget_cost || 0))} · quoted {rm(Number(p.budget_income || 0))} · margin {rm(Number(p.budget_profit || 0))}
          </p>
          {lines.length ? (
            <table className="tbl">
              <thead><tr><th>Budget line</th><th>Our cost</th><th>Quoted</th><th>Margin</th></tr></thead>
              <tbody>
                {lines.map(l => (
                  <tr key={l.item}>
                    <td data-label="Budget line">{l.item}</td>
                    <td data-label="Our cost" className="num">{rm(l.cost)}</td>
                    <td data-label="Quoted" className="num">{rm(l.quote)}</td>
                    <td data-label="Margin" className={`num ${l.quote - l.cost >= 0 ? 'pos' : 'neg'}`}>{rm(l.quote - l.cost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
          {e.plan?.notes ? <p className="cap" style={{ padding: '0 18px' }}>{e.plan.notes}</p> : null}
        </>
      ) : null}

      {rows.length ? (
        <table className="tbl">
          <thead><tr><th>Date</th><th>Payment</th><th>Status</th><th>Amount</th></tr></thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.id}>
                <td data-label="Date">{r.due_date || '—'}</td>
                <td data-label="Payment">{r.title}{r.meta?.customer ? <span className="sub">{r.meta.customer}</span> : null}</td>
                <td data-label="Status"><span className={`pill ${r.status}`}>{r.status}</span></td>
                <td data-label="Amount" className={`num ${r.category === 'cash_in' ? 'pos' : 'neg'}`}>
                  {r.category === 'cash_in' ? '+' : '−'}{recMoney(r)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p className="cap" style={{ padding: '0 18px 18px' }}>No payments yet.</p>}
    </details>
  )
}
