import 'server-only'
import nodemailer from 'nodemailer'

// Sends email from your Gmail — ONLY ever called by an executor after a human
// tapped ✅ Approve (the Quotation Agent's 🟡 send / follow-up steps).
// Needs two Vercel env vars (secrets — you paste them, never in code):
//   GMAIL_USER          the Gmail / Google Workspace address to send from
//   GMAIL_APP_PASSWORD  a 16-letter Google "App password" (not your normal password)
// Not set → sending FAILS CLOSED with a clear message; nothing half-happens.

export const mailConfigured = () => !!(process.env.GMAIL_USER?.trim() && process.env.GMAIL_APP_PASSWORD?.trim())

export async function sendMail(m: {
  to: string
  subject: string
  text: string
  attachments?: { filename: string; content: Buffer; contentType?: string }[]
}): Promise<void> {
  if (!mailConfigured()) {
    throw new Error('Gmail is not connected yet (GMAIL_USER / GMAIL_APP_PASSWORD) — nothing was sent. Send the PDF yourself, or connect Gmail and approve again.')
  }
  const user = process.env.GMAIL_USER!.trim()
  const transport = nodemailer.createTransport({
    service: 'gmail',
    auth: { user, pass: process.env.GMAIL_APP_PASSWORD!.replace(/\s+/g, '') },
  })
  await transport.sendMail({
    from: `${process.env.QUOTE_FROM_NAME?.trim() || '43'} <${user}>`,
    to: m.to,
    bcc: user, // a copy lands in your own inbox/Sent as the paper trail
    subject: m.subject,
    text: m.text,
    attachments: m.attachments,
  })
}
