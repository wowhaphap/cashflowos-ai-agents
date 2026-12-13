import { NextResponse, type NextRequest } from 'next/server'

// 🔒 The front door. No 43 Office session cookie → go to /login.
// This only checks the cookie is present; the signature and the person's rights
// are checked on the server for every page (lib/auth.ts), so a fake cookie gets nowhere.
// It also passes the path on (x-pathname) so the layout knows which page is open.
export function proxy(req: NextRequest) {
  const headers = new Headers(req.headers)
  headers.set('x-pathname', req.nextUrl.pathname)

  if (!req.cookies.get('o43_session')?.value) {
    const url = req.nextUrl.clone()
    url.pathname = '/login'
    url.search = ''
    return NextResponse.redirect(url)
  }
  return NextResponse.next({ request: { headers } })
}

// Reachable without a session:
//   • /login, /invite/*         — signing in and accepting an invite
//   • /q/*                      — the client's quotation form (one-time secret link)
//   • /api/telegram             — Telegram's webhook (own secret-header guard)
//   • /api/cron-daily           — the daily cron (own Bearer guard)
//   • /manifest.webmanifest, /manifest.json, /icons/*, /_next/*, /favicon.ico — install + assets
export const config = {
  matcher: [
    '/((?!login|invite|q/|api/telegram|api/cron-daily|manifest\\.webmanifest|manifest\\.json|icons|_next|favicon\\.ico).*)',
  ],
}
