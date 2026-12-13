import 'server-only'
import path from 'path'
import PDFDocument from 'pdfkit'
import {
  EVENT_TYPES, SECTIONS, VALID_DAYS, quoteTotals, venueLabel,
  type Answers, type Line,
} from './quote-book'

// Prints a quote in the 43 template: bilingual (EN / 中文), MYR, Part 1 Local
// Expenses (+ handling fee + 8% SST), Part 2 Reimbursements, Part 3 Refundable
// Deposit, 30-day validity, chop lines. draft=true stamps a big DRAFT watermark.
// pdfkit embeds only the glyphs used, so the 10 MB font becomes a ~100 KB PDF.

export type PdfQuote = {
  quote_no: string | null
  answers: Answers
  lines: Line[]
  fee_rate: number
  pic: string
  issued: string // YYYY-MM-DD
}

const FONT_DIR = path.join(process.cwd(), 'assets', 'fonts')
const REG = path.join(FONT_DIR, 'NotoSansSC-Regular.ttf')
const BOLD = path.join(FONT_DIR, 'NotoSansSC-Bold.ttf')

const W = 595.28, H = 841.89, M = 36
const INK = '#1A1A1F', GREY = '#72727F', LINE = '#D9D9E0', BAND = '#EEF0F7', ACCENT = '#D92640', WARN = '#BF7300'
const money = (n: number) => Number(n || 0).toLocaleString('en-MY', { maximumFractionDigits: 2 })
const dmy = (iso: string) => (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').reverse().join('/') : iso || '-')

export async function renderQuotePdf(q: PdfQuote, opts: { draft: boolean }): Promise<Uint8Array> {
  const doc = new PDFDocument({ size: 'A4', margin: 0, autoFirstPage: false, info: { Title: `43 Quotation ${q.quote_no || 'DRAFT'}`, Author: '43' } })
  doc.registerFont('reg', REG)
  doc.registerFont('bold', BOLD)
  const chunks: Buffer[] = []
  doc.on('data', (c: Buffer) => chunks.push(c))
  const done = new Promise<void>(res => doc.on('end', () => res()))

  // y grows DOWN in pdfkit (0 = top of page).
  let y = M
  const text = (s: string, x: number, yy: number, size = 8.5, font = 'reg', color = INK, width?: number) => {
    doc.font(font).fontSize(size).fillColor(color)
    doc.text(String(s ?? ''), x, yy, { lineBreak: false, width, ellipsis: width ? '…' : undefined, height: width ? size * 1.4 : undefined })
  }
  const right = (s: string, xr: number, yy: number, size = 8.5, font = 'reg', color = INK) => {
    doc.font(font).fontSize(size)
    text(s, xr - doc.widthOfString(String(s)), yy, size, font, color)
  }
  const watermark = () => {
    if (!opts.draft) return
    doc.save()
    doc.rotate(-35, { origin: [W / 2, H / 2] })
    doc.font('bold').fontSize(90).fillColor('#D9333F').fillOpacity(0.12)
    doc.text('DRAFT 草稿', W / 2 - 250, H / 2 - 60, { lineBreak: false })
    doc.restore()
    doc.fillOpacity(1)
  }
  const newPage = () => { doc.addPage({ size: 'A4', margin: 0 }); watermark(); y = M }
  const ensure = (need: number) => { if (y + need > H - M - 20) newPage() }

  // ---- header
  newPage()
  text('43', M, y - 4, 30, 'bold', ACCENT)
  right(opts.draft ? 'QUOTATION 报价单 · DRAFT 草稿' : 'QUOTATION 报价单', W - M, y, 14, 'bold')
  right(`Quotation No 报价编号: ${q.quote_no || 'DRAFT'}`, W - M, y + 20, 8.5, 'reg', GREY)
  right(`Date 日期: ${dmy(q.issued)}`, W - M, y + 32, 8.5, 'reg', GREY)
  y += 54

  const a = q.answers
  const ev = EVENT_TYPES.find(e => e.key === a.event_type)
  const info: [string, string][] = [
    ['Show Name 演出名称', a.artist || '-'],
    ['Event Type 活动类型', ev ? `${ev.en} ${ev.zh}` : a.event_type || '-'],
    ['Venue 场地', venueLabel(a)],
    ['Principal 委托甲方', a.company || '-'],
    ['Person in Charge 负责人', a.contact_person || '-'],
    ['Set Up Date 入场日', dmy(a.setup_date)],
    ['Rehearsal Date 彩排日', dmy(a.rehearsal_date)],
    ['Show Date 演出日', dmy(a.show_date)],
    ['Capacity 入场人数', `${a.capacity || '-'}${a.seating ? ` (${a.seating === 'seated' ? 'Seated 坐席' : 'Standing 站席'})` : ''}`],
    ['Provider 服务乙方', '43'],
    ['43 Person in Charge 负责人', q.pic || '-'],
  ]
  const rowsN = Math.ceil(info.length / 2)
  doc.rect(M, y, W - 2 * M, rowsN * 14 + 10).fill(BAND)
  info.forEach(([k, v], i) => {
    const x = M + 8 + (i % 2) * ((W - 2 * M) / 2)
    const yy = y + 6 + Math.floor(i / 2) * 14
    text(k, x, yy + 1, 7.5, 'reg', GREY)
    text(v, x + 112, yy, 8.5, 'bold', INK, 140)
  })
  y += rowsN * 14 + 24

  // ---- tables
  const COL_QTY = W - M - 120, COL_AMT = W - M - 6
  const partHeader = (title: string) => {
    ensure(44)
    doc.rect(M, y, W - 2 * M, 17).fill(INK)
    text(title, M + 6, y + 3, 9, 'bold', '#FFFFFF')
    right('Unit 单位', COL_QTY + 20, y + 4, 8, 'bold', '#FFFFFF')
    right('Amount 金额 (MYR)', COL_AMT, y + 4, 8, 'bold', '#FFFFFF')
    y += 23
  }
  const rows = (part: 1 | 2 | 3) => {
    let last = ''
    for (const l of q.lines.filter(x => x.part === part)) {
      if (l.section !== last) {
        ensure(30)
        last = l.section
        text(`${l.section} ${SECTIONS[l.section] || ''}`, M + 4, y, 8.5, 'bold')
        y += 14
      }
      ensure(14)
      text(`${l.en} ${l.zh}`, M + 14, y, 8, 'reg', INK, COL_QTY - M - 70)
      right(String(l.qty), COL_QTY + 20, y, 8)
      if (l.flagged && !Number(l.amount)) right('TBC 待定', COL_AMT, y, 8, 'bold', WARN)
      else right(money(l.amount), COL_AMT, y, 8)
      doc.moveTo(M + 14, y + 12).lineTo(W - M, y + 12).lineWidth(0.4).strokeColor(LINE).stroke()
      y += 14
    }
  }
  const totalRow = (label: string, value: string, strong = false) => {
    ensure(18)
    text(label, COL_QTY - 150, y, strong ? 9 : 8.5, strong ? 'bold' : 'reg')
    right(value, COL_AMT, y, strong ? 9.5 : 8.5, strong ? 'bold' : 'reg')
    y += strong ? 18 : 14
  }

  const t = quoteTotals(q.lines, q.fee_rate)
  partHeader('PART 1 : LOCAL EXPENSES 当地费用')
  rows(1)
  y += 4
  totalRow('Total Payable 应付总额', `MYR ${money(t.sub)}`)
  totalRow(`Operation Handling Fee 落地统筹费 ${q.fee_rate}%`, `MYR ${money(t.fee)}`)
  totalRow('Government Service Tax 政府服务税 8%', `MYR ${money(t.sst)}`)
  totalRow('TOTAL LOCAL EXPENSES 当地总费用 (含税)', `MYR ${money(t.local)}`, true)
  y += 8
  if (q.lines.some(l => l.part === 2)) {
    partHeader('PART 2 : REIMBURSEMENTS 报销')
    rows(2)
    y += 4
    totalRow('TOTAL REIMBURSEMENTS 报销总额', `MYR ${money(t.reimb)}`, true)
    y += 8
  }
  if (q.lines.some(l => l.part === 3)) {
    partHeader('PART 3 : REFUNDABLE DEPOSIT 可退还押金')
    rows(3)
    y += 4
    totalRow('TOTAL REFUNDABLE DEPOSIT 押金总额', `MYR ${money(t.deposit)}`, true)
    y += 8
  }

  // ---- terms + chops
  ensure(120)
  y += 6
  text(`*The prices stated are valid for ${VALID_DAYS} days from the date above. If you have any questions or need`, M, y, 7.5, 'reg', GREY)
  text('further clarification, please contact us. We will be pleased to assist you promptly.', M, y + 10, 7.5, 'reg', GREY)
  text(`上述报价自本文件载明之日起${VALID_DAYS}日内有效。如有任何疑问或需进一步说明，敬请随时联系我们，我们将竭诚为您提供及时协助。`, M, y + 22, 7.5, 'reg', GREY)
  if (q.lines.some(l => l.flagged && !Number(l.amount))) {
    text('TBC 待定 = to be confirmed by 43 before the final quotation. 最终报价前由43确认。', M, y + 34, 7.5, 'bold', WARN)
  }
  y += 90
  doc.moveTo(M, y).lineTo(M + 200, y).lineWidth(0.6).strokeColor(INK).stroke()
  doc.moveTo(W - M - 200, y).lineTo(W - M, y).stroke()
  text('Principal Chop 委托甲方印章', M, y + 5, 8, 'reg', GREY)
  text('Provider Chop 服务乙方印章', W - M - 200, y + 5, 8, 'reg', GREY)

  doc.end()
  await done
  return new Uint8Array(Buffer.concat(chunks))
}

export const quoteFileName = (a: Answers, quoteNo: string | null, showDate: string) => {
  const clean = (s: string) => (s || '').replace(/[^\p{L}\p{N}]+/gu, '').slice(0, 24) || 'Client'
  const d = /^\d{4}-\d{2}-\d{2}$/.test(showDate)
    ? new Date(showDate + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit', timeZone: 'UTC' }).replace(/\s/g, '').toUpperCase()
    : 'TBC'
  return `${clean(a.company)}_${clean(venueLabel(a))}_MY_${d}_quotation${quoteNo ? '' : '_DRAFT'}.pdf`
}
