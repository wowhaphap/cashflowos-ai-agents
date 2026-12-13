import { notFound } from 'next/navigation'
import { requireTab, toPublic } from '@/lib/auth'
import { canEdit } from '@/lib/tabs'
import { getQuote, STATUS_LABEL } from '@/lib/quotes'
import { BOOTHS, EVENT_TYPES, SERVICES, venueLabel } from '@/lib/quote-book'
import { fmtDateTime } from '@/lib/records'
import { QuoteEditor, CloseButtons } from '../QuoteForms'

export const dynamic = 'force-dynamic'

export default async function QuoteDetail({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireTab('quotes')
  const { id } = await params
  const q = await getQuote(Number(id))
  if (!q) notFound()
  const edit = canEdit(toPublic(me), 'quotes')
  const a = q.answers || ({} as any)
  const editable = edit && ['pending', 'rejected', 'approved'].includes(q.status)
  const label = (list: readonly { key: string; en: string }[], keys: string[] = []) =>
    keys.map(k => list.find(x => x.key === k)?.en || k).join(', ') || '—'

  return (
    <>
      <h1 className="ph">{q.quote_no || `Quote #${q.id}`} · {q.company || '—'}</h1>
      <p className="cap">
        <span className="pill">{STATUS_LABEL[q.status]}</span>{' '}
        {q.sent_at ? `Sent ${fmtDateTime(q.sent_at)}` : q.submitted_at ? `Form submitted ${fmtDateTime(q.submitted_at)}` : 'Waiting for the client to fill in the form.'}
        {q.lines?.length ? <> · <a href={`/quotes/${q.id}/pdf`} target="_blank" rel="noreferrer">Download PDF</a></> : null}
      </p>

      {q.status !== 'open' ? (
        <div className="card pad" style={{ marginBottom: 22 }}>
          <div className="card-title">Client's answers</div>
          <table className="tbl" style={{ boxShadow: 'none' }}>
            <tbody>
              <tr><td>Contact</td><td>{a.contact_person} · {a.email} · {a.phone}</td></tr>
              <tr><td>Artist / show</td><td>{a.artist} · {EVENT_TYPES.find(e => e.key === a.event_type)?.en || a.event_type}</td></tr>
              <tr><td>Venue</td><td>{venueLabel(a)}</td></tr>
              <tr><td>Dates</td><td>Set-up {a.setup_date || '—'} · Rehearsal {a.rehearsal_date || '—'} · Show {a.show_date}</td></tr>
              <tr><td>Capacity</td><td>{a.capacity} · {a.seating}</td></tr>
              <tr><td>Services</td><td>{label(SERVICES, a.services)}{a.crew_size ? ` (crew ${a.crew_size})` : ''}</td></tr>
              <tr><td>Booths</td><td>{label(BOOTHS, a.booths)}</td></tr>
              <tr><td>Quote needed by</td><td>{a.deadline}</td></tr>
              <tr><td>Notes</td><td style={{ whiteSpace: 'pre-wrap' }}>{a.notes || '—'}</td></tr>
            </tbody>
          </table>
        </div>
      ) : null}

      {q.lines?.length ? (
        <QuoteEditor id={q.id} lines={q.lines} feeRate={Number(q.fee_rate)} editable={editable} isAdmin={me.is_admin} />
      ) : null}

      {edit && q.status === 'sent' ? <div style={{ marginTop: 18 }}><CloseButtons id={q.id} /></div> : null}
    </>
  )
}
