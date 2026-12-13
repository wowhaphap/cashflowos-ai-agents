import { getCurrentUser, toPublic } from '@/lib/auth'
import { canView } from '@/lib/tabs'
import { getQuote, pdfFor } from '@/lib/quotes'

export const dynamic = 'force-dynamic'

// Download the quote PDF. DRAFT watermark until it has been approved.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getCurrentUser()
  if (!me || !canView(toPublic(me), 'quotes')) return new Response('forbidden', { status: 403 })
  const { id } = await params
  const q = await getQuote(Number(id))
  if (!q || !q.lines?.length) return new Response('not found', { status: 404 })
  const draft = !['approved', 'sent', 'accepted', 'lost'].includes(q.status)
  const { bytes, name } = await pdfFor(q, draft)
  return new Response(Buffer.from(bytes), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(name)}`,
      'Cache-Control': 'no-store',
    },
  })
}
