'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import Icon from './Icon'

// The black icon rail (desktop). Only shows the tabs this person may open.
export type NavItem = { key: string; href: string; label: string }

export default function Nav({ items, pendingCount }: { items: NavItem[]; pendingCount?: number }) {
  const path = usePathname()
  return (
    <nav className="rail-nav">
      {items.map(t => {
        const active = t.href === '/' ? path === '/' : path.startsWith(t.href)
        return (
          <Link key={t.href} href={t.href} className={active ? 'active' : ''} title={t.label}>
            <Icon name={t.key} />
            <span className="rail-label">{t.label}</span>
            {t.key === 'approvals' && pendingCount ? (
              <span className="rail-badge" aria-label={`${pendingCount} pending`}>{pendingCount}</span>
            ) : null}
          </Link>
        )
      })}
    </nav>
  )
}
