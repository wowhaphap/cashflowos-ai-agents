'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import Icon from './Icon'
import type { NavItem } from './Nav'

// The slide-up "More" sheet for phones: every tab that doesn't fit on the bottom bar.
export default function MoreSheet({ tabs, open, onClose }: { tabs: NavItem[]; open: boolean; onClose: () => void }) {
  const path = usePathname()
  if (!open) return null
  return (
    <div className="ms-backdrop" onClick={onClose} role="presentation">
      <div className="ms-panel" role="dialog" aria-modal="true" aria-label="More sections" onClick={e => e.stopPropagation()}>
        <div className="ms-handle" aria-hidden="true" />
        <p className="ms-title">All sections</p>
        <div className="ms-grid">
          {tabs.map(t => (
            <Link key={t.href} href={t.href} className={path.startsWith(t.href) ? 'active' : ''} onClick={onClose}>
              <span className="ms-ico"><Icon name={t.key} /></span>
              <span>{t.label}</span>
            </Link>
          ))}
        </div>
        <button type="button" className="ms-close" onClick={onClose}>Close</button>
      </div>
    </div>
  )
}
