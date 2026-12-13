import { getQuoteByToken } from '@/lib/quotes'
import QuoteForm from './QuoteForm'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Quotation request · 43', robots: { index: false, follow: false } }

// The client's quotation form — reached only through the secret one-time link the
// Quotation Agent made. No login; the token IS the permission.
export default async function QuoteRequestPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const q = await getQuoteByToken(token)

  return (
    <div className="qf-wrap">
      <div className="qf-card">
        <div className="auth-brand"><img src="/icons/logo-mark.png" alt="" aria-hidden="true" /> 43 · Quotation request 报价申请</div>
        {!q ? (
          <p className="cap">This link is not valid. Please contact 43 for a new one. 链接无效，请联系43获取新链接。</p>
        ) : q.status !== 'open' ? (
          <p className="cap">Thank you — we already have your answers and are preparing your quotation. 感谢您，我们已收到您的资料，正在准备报价。</p>
        ) : (
          <QuoteForm token={token} company={q.company} />
        )}
      </div>
    </div>
  )
}
