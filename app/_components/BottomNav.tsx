'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import Icon from './Icon'
import MoreSheet from './MoreSheet'
import type { NavItem } from './Nav'

// The phone bottom bar (≤768px): the first four allowed tabs, then "More" for the rest.
export default function BottomNav({ items }: { items: NavItem[] }) {
  const path = usePathname()
  const [moreOpen, setMoreOpen] = useState(false)
  const isActive = (href: string) => (href === '/' ? path === '/' : path.startsWith(href))
  const primary = items.length <= 5 ? items : items.slice(0, 4)
  const more = items.length <= 5 ? [] : items.slice(4)
  const moreActive = more.some(t => isActive(t.href))
  return (
    <>
      <nav className="bottomnav">
        {primary.map(t => (
          <Link key={t.href} href={t.href} className={isActive(t.href) ? 'active' : ''} onClick={() => setMoreOpen(false)}>
            <Icon name={t.key} size={21} />
            {t.label}
          </Link>
        ))}
        {more.length ? (
          <button
            type="button"
            className={`bn-more${moreActive ? ' active' : ''}`}
            onClick={() => setMoreOpen(v => !v)}
            aria-haspopup="dialog"
            aria-expanded={moreOpen}
          >
            <Icon name="more" size={21} />
            More
          </button>
        ) : null}
      </nav>
      <MoreSheet tabs={more} open={moreOpen} onClose={() => setMoreOpen(false)} />
    </>
  )
}
