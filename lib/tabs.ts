// The app's tabs, in one place. Shared by the sidebar, the phone bar, the Admin
// rights grid and the permission checks. No secrets here, so it is safe in the browser.

export type TabKey =
  | 'dashboard' | 'cash-in' | 'cash-out' | 'events' | 'leads' | 'customers'
  | 'content' | 'tasks' | 'approvals' | 'employees' | 'vault' | 'quotes'

export type Level = 'off' | 'view' | 'edit'

export type TabDef = {
  key: TabKey
  href: string
  label: string
  group: string
  /** records.category values this tab owns (used to filter what the bot may read). */
  categories: string[]
}

export const TABS: TabDef[] = [
  { key: 'dashboard', href: '/',          label: 'Dashboard',    group: 'Overview', categories: [] },
  { key: 'cash-in',   href: '/cash-in',   label: 'Cash In',      group: 'Money',    categories: ['cash_in'] },
  { key: 'cash-out',  href: '/cash-out',  label: 'Cash Out',     group: 'Money',    categories: ['cash_out'] },
  { key: 'events',    href: '/events',    label: 'Events',       group: 'Money',    categories: [] },
  { key: 'quotes',    href: '/quotes',    label: 'Quotes',       group: 'Pipeline', categories: [] },
  { key: 'leads',     href: '/leads',     label: 'Leads',        group: 'Pipeline', categories: ['lead'] },
  { key: 'customers', href: '/customers', label: 'Customers',    group: 'Pipeline', categories: ['customer'] },
  { key: 'content',   href: '/content',   label: 'Content',      group: 'Work',     categories: ['content'] },
  { key: 'tasks',     href: '/tasks',     label: 'Tasks',        group: 'Work',     categories: ['task'] },
  { key: 'approvals', href: '/approvals', label: 'Approvals',    group: 'Robot',    categories: [] },
  { key: 'employees', href: '/employees', label: 'AI Employees', group: 'Robot',    categories: [] },
  { key: 'vault',     href: '/vault',     label: 'Vault',        group: 'Robot',    categories: ['doc'] },
]

export const TAB_KEYS = TABS.map(t => t.key)

export type Perms = Partial<Record<TabKey, Level>>

/** What the browser needs to know about the signed-in person. */
export type PublicUser = {
  id: number
  name: string
  email: string
  isAdmin: boolean
  perms: Perms
}

export const levelOf = (u: Pick<PublicUser, 'isAdmin' | 'perms'> | null, key: TabKey): Level =>
  !u ? 'off' : u.isAdmin ? 'edit' : (u.perms[key] ?? 'off')

export const canView = (u: Pick<PublicUser, 'isAdmin' | 'perms'> | null, key: TabKey) => levelOf(u, key) !== 'off'
export const canEdit = (u: Pick<PublicUser, 'isAdmin' | 'perms'> | null, key: TabKey) => levelOf(u, key) === 'edit'

export const initials = (name: string, email = '') =>
  (name.trim() || email).split(/[\s@.]+/).filter(Boolean).slice(0, 2).map(s => s[0]!.toUpperCase()).join('') || '?'
