import './globals.css'
import type { Metadata, Viewport } from 'next'
import { Poppins } from 'next/font/google'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import Nav, { type NavItem } from './_components/Nav'
import BottomNav from './_components/BottomNav'
import ConnStatus from './_components/ConnStatus'
import Icon from './_components/Icon'
import { getPendingCount } from '@/lib/records'
import { getCurrentUser, toPublic } from '@/lib/auth'
import { TABS, canView, initials } from '@/lib/tabs'
import { logoutAction } from './login/actions'

const poppins = Poppins({ subsets: ['latin'], weight: ['400', '500', '600', '700'], display: 'swap' })

export const metadata: Metadata = {
  title: '43 Office',
  description: '43 Office — one AI HQ for the whole business.',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: '43 Office', statusBarStyle: 'default' },
  icons: {
    icon: [{ url: '/icons/favicon-64.png', sizes: '64x64', type: 'image/png' }],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
}

// theme-color drives the phone status-bar tint when installed to the home screen.
export const viewport: Viewport = {
  themeColor: '#E9EDF2',
  width: 'device-width',
  initialScale: 1,
}

const PUBLIC = (p: string) => p === '/login' || p.startsWith('/invite/') || p.startsWith('/q/')

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const path = (await headers()).get('x-pathname') ?? ''
  // The client quotation form is always a bare page (no 43 Office menu), even for staff.
  if (path.startsWith('/q/')) {
    return <html lang="en"><body className={poppins.className}>{children}</body></html>
  }
  const me = await getCurrentUser()

  // Not signed in: only the login / invite pages may render.
  if (!me) {
    if (path && !PUBLIC(path)) redirect('/login')
    return (
      <html lang="en"><body className={poppins.className}>{children}</body></html>
    )
  }

  // 🎠 The park is the owner's full-screen home: no menu chrome around it.
  if (path === '/park') {
    return <html lang="en"><body className={`${poppins.className} park-body`}>{children}</body></html>
  }
  const park = me.is_admin // park owner gets the pastel touch + a way back to the park

  const pub = toPublic(me)
  const items: NavItem[] = TABS.filter(t => canView(pub, t.key)).map(t => ({ key: t.key, href: t.href, label: t.label }))
  if (me.is_admin) items.push({ key: 'admin', href: '/admin', label: 'Admin' })
  const pending = canView(pub, 'approvals') ? await getPendingCount() : 0

  return (
    <html lang="en">
      <body className={park ? `${poppins.className} pastel` : poppins.className}>
        <div className="shell">
          {/* Desktop: black icon rail. Hidden on phones (BottomNav takes over ≤768px). */}
          <aside className="rail">
            <a href={park ? '/park' : '/'} className="rail-logo" aria-label="43 Office home">
              <img src="/icons/logo-mark-white.png" alt="43 Office" />
            </a>
            <Nav items={items} pendingCount={pending} />
            <form action={logoutAction} className="rail-foot">
              <button type="submit" title="Log out" aria-label="Log out"><Icon name="logout" /></button>
            </form>
          </aside>
          <div className="panel">
            {park ? <a href="/park" className="to-park">🎠 Back to park</a> : null}
            <div className="userchip" title={me.email}>
              <span className="uc-name">{me.name || me.email}</span>
              <span className="avatar sm">{initials(me.name, me.email)}</span>
              <form action={logoutAction} className="uc-logout">
                <button type="submit" aria-label="Log out"><Icon name="logout" size={18} /></button>
              </form>
            </div>
            <main className="main"><ConnStatus />{children}</main>
          </div>
        </div>
        <BottomNav items={items} />
      </body>
    </html>
  )
}
