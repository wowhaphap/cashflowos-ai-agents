'use client'
import { useActionState, useState } from 'react'
import { newLinkAction, saveQuoteAction, closeQuoteAction, type QState } from './actions'
import { quoteTotals, approvalNeeds, fmtMYR, SECTIONS, type Line } from '@/lib/quote-book'

const Note = ({ s }: { s: QState }) =>
  s.error ? <p className="login-error">{s.error}</p> : s.message ? <p className="ok-note">{s.message}</p> : null

export function NewLinkForm() {
  const [s, act, busy] = useActionState(newLinkAction, {} as QState)
  return (
    <form action={act} className="card pad" style={{ marginBottom: 22 }}>
      <div className="card-title">🟢 New quotation request</div>
      <p className="cap" style={{ marginBottom: 12 }}>Type the client's company. You get a form link to send them; when they submit, the agent drafts the quote.</p>
      <div className="inline-form" style={{ width: '100%' }}>
        <input className="input" name="company" placeholder="Company name, e.g. ABC Entertainment" style={{ maxWidth: 360 }} />
        <button className="btn" disabled={busy}>{busy ? '…' : 'Make form link'}</button>
      </div>
      <Note s={s} />
      {s.url ? <p style={{ margin: '6px 0 0', wordBreak: 'break-all' }}><a href={s.url} target="_blank" rel="noreferrer">{s.url}</a></p> : null}
    </form>
  )
}

export function QuoteEditor({ id, lines, feeRate, editable, isAdmin }: { id: number; lines: Line[]; feeRate: number; editable: boolean; isAdmin: boolean }) {
  const [s, act, busy] = useActionState(saveQuoteAction, {} as QState)
  const [rows, setRows] = useState(lines)
  const [fee, setFee] = useState(feeRate)
  const t = quoteTotals(rows, fee)
  const need = approvalNeeds(rows, fee)
  const set = (k: string, f: 'qty' | 'unit', v: number) =>
    setRows(rs => rs.map(l => (l.key === k ? { ...l, [f]: v, amount: Math.round((f === 'qty' ? v * l.unit : l.qty * v) * 100) / 100 } : l)))

  let last = ''
  return (
    <form action={act}>
      <input type="hidden" name="id" value={id} />
      <table className="tbl q-edit">
        <thead><tr><th>Item</th><th>Qty</th><th>Unit (MYR)</th><th>Amount</th></tr></thead>
        <tbody>
          {rows.map(l => {
            const head = l.section !== last ? (last = l.section) : null
            return [
              head ? <tr key={`h-${l.key}`}><td colSpan={4}><b>Part {l.part} · {l.section} {SECTIONS[l.section]}</b></td></tr> : null,
              <tr key={l.key}>
                <td data-label="Item">
                  {l.en} {l.zh}
                  {l.flagged && !l.amount ? <span className="q-flag"> · TBC – no past price</span> : null}
                  <span className="q-basis">{l.basis ? `based on ${l.basis}` : 'no past quote'}</span>
                </td>
                <td data-label="Qty">
                  <input type="hidden" name="key" value={l.key} />
                  {editable ? <input className="input" name={`qty:${l.key}`} type="number" min={0} value={l.qty} onChange={e => set(l.key, 'qty', Number(e.target.value))} /> : l.qty}
                </td>
                <td data-label="Unit">
                  {editable ? <input className="input" name={`unit:${l.key}`} type="number" min={0} step="0.01" value={l.unit} onChange={e => set(l.key, 'unit', Number(e.target.value))} /> : l.unit}
                </td>
                <td data-label="Amount">{fmtMYR(l.amount)}</td>
              </tr>,
            ]
          })}
        </tbody>
      </table>

      <div className="q-tot">
        <span>Local expenses</span><span>{fmtMYR(t.sub)}</span>
        <span>
          Operation handling fee{' '}
          {editable ? (
            <input className="input" name="fee_rate" type="number" step="0.5" min={isAdmin ? 0 : 10} max={30} value={fee} onChange={e => setFee(Number(e.target.value))} style={{ width: 80, display: 'inline-block', padding: '5px 8px' }} />
          ) : <input type="hidden" name="fee_rate" value={fee} />}
          %
        </span><span>{fmtMYR(t.fee)}</span>
        <span>SST 8%</span><span>{fmtMYR(t.sst)}</span>
        <b>Total local (incl. tax)</b><b>{fmtMYR(t.local)}</b>
        {t.reimb ? <><span>Reimbursements</span><span>{fmtMYR(t.reimb)}</span></> : null}
        {t.deposit ? <><span>Refundable deposit</span><span>{fmtMYR(t.deposit)}</span></> : null}
      </div>
      <p className="cap" style={{ textAlign: 'right', margin: '10px 0' }}>
        {need.owner ? `🔒 Needs Happy: ${need.reasons.join('; ')}` : '✅ A PM can approve this'}
        {!isAdmin ? ' · PMs may lower the fee to 10%, not below.' : ''}
      </p>
      {editable ? (
        <div className="btnrow" style={{ justifyContent: 'flex-end' }}>
          <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save & send for approval'}</button>
        </div>
      ) : null}
      <Note s={s} />
    </form>
  )
}

export function CloseButtons({ id }: { id: number }) {
  const [s, act, busy] = useActionState(closeQuoteAction, {} as QState)
  if (s.ok) return <Note s={s} />
  return (
    <form action={act} className="inline-form">
      <input type="hidden" name="id" value={id} />
      <button className="btn sm" name="outcome" value="accepted" disabled={busy}>Mark won</button>
      <button className="btn sm ghost" name="outcome" value="lost" disabled={busy}>Mark lost</button>
      <Note s={s} />
    </form>
  )
}
