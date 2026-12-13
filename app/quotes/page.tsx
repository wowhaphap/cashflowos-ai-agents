import { requireTab, toPublic } from '@/lib/auth'
import { canEdit } from '@/lib/tabs'
import { listQuotes, STATUS_LABEL } from '@/lib/quotes'
import { fmtMYR, venueLabel } from '@/lib/quote-book'
import { fmtDate } from '@/lib/records'
import Stat from '@/app/_components/Stat'
import Empty from '@/app/_components/Empty'
import { NewLinkForm } from './QuoteForms'

export const dynamic = 'force-dynamic'

const PILL: Record<string, string> = { open: 'open', submitted: 'pending', pending: 'pending', approved: 'approved', sent: 'scheduled', accepted: 'won', lost: 'lost', rejected: 'rejected' }

// The Quotation Agent's desk: every client enquiry from form link to won / lost.
export default async function Quotes() {
  const me = await requireTab('quotes')
  const edit = canEdit(toPublic(me), 'quotes')
  const qs = await listQuotes()
  const n = (st: string) => qs.filter(q => q.status === st).length

  return (
    <>
      <h1 className="ph">Quotes</h1>
      <p className="cap">Client form → DRAFT from past quotes → PM / Happy approves → email to client. Nothing goes to a client without a tap.</p>

      <div className="grid">
        <Stat label="Waiting for client" value={n('open')} />
        <Stat label="Need approval" value={n('pending')} yes={n('pending') > 0} />
        <Stat label="Sent" value={n('sent')} />
        <Stat label="Won" value={n('accepted')} />
      </div>

      {edit ? <NewLinkForm /> : null}

      {qs.length === 0 ? (
        <Empty label="quotes" />
      ) : (
        <table className="tbl">
          <thead><tr><th>Quote</th><th>Client</th><th>Event</th><th>Total local</th><th>Status</th></tr></thead>
          <tbody>
            {qs.map(q => (
              <tr key={q.id}>
                <td data-label="Quote"><a href={`/quotes/${q.id}`}>#{q.id} {q.quote_no || ''}</a><span className="sub">{fmtDate(q.created_at)}</span></td>
                <td data-label="Client">{q.company || '—'}{q.answers?.contact_person ? <span className="sub">{q.answers.contact_person}</span> : null}</td>
                <td data-label="Event">{q.answers?.artist ? `${q.answers.artist} · ${venueLabel(q.answers)}` : '—'}{q.answers?.show_date ? <span className="sub">{q.answers.show_date}</span> : null}</td>
                <td data-label="Total local">{Number(q.total_local) ? fmtMYR(Number(q.total_local)) : '—'}</td>
                <td data-label="Status"><span className={`pill ${PILL[q.status] || ''}`}>{STATUS_LABEL[q.status] || q.status}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  )
}
