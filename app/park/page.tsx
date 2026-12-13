// 🎠 The park: Happy's 3D home page. Each ride is one section of the OS and shows
// one live number. Only for the park owner (admins); everyone else goes to their home tab.
import { redirect } from 'next/navigation'
import { getRecords, totals, fmtTotals, getPendingCount, todayISO, type Rec } from '@/lib/records'
import { requireUser, toPublic, homeFor, listUsers } from '@/lib/auth'
import { TABS, canView } from '@/lib/tabs'
import { AGENTS } from '@/agents/registry'
import ParkClient from './ParkClient'
import type { Ride } from './Park3D'

export const dynamic = 'force-dynamic'

const WAITING = ['waiting', 'overdue', 'unpaid', 'pending', 'to pay']
const isWaiting = (r: Rec) => WAITING.includes((r.status || '').toLowerCase())
const isDone = (r: Rec) => ['done', 'closed'].includes((r.status || '').toLowerCase())
const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`

export default async function Park() {
  const me = await requireUser()
  if (!me.is_admin) redirect(homeFor(me))
  const pub = toPublic(me)

  const [rows, waiting, users] = await Promise.all([
    getRecords().catch(() => [] as Rec[]),
    getPendingCount().catch(() => 0),
    listUsers().catch(() => []),
  ])
  const today = todayISO()
  const cat = (c: string) => rows.filter(r => r.category === c)

  // Next event (Events tab plan rows, else anything tagged with an event).
  const plans = cat('event').filter(r => (r.due_date ?? '') >= today).sort((a, b) => (a.due_date ?? '').localeCompare(b.due_date ?? ''))
  const next = plans[0]
  const days = next?.due_date ? Math.round((Date.parse(next.due_date) - Date.parse(today)) / 86_400_000) : null

  const owed = cat('cash_in').filter(isWaiting)
  const toPay = cat('cash_out').filter(isWaiting)
  const tasks = cat('task')
  const openTasks = tasks.filter(r => !isDone(r))
  const overdue = openTasks.filter(r => r.due_date && r.due_date < today)
  const leads = cat('lead').filter(r => !['closed'].includes((r.status || '').toLowerCase()))

  const info: Record<string, { line: string; sub?: string }> = {
    events: next
      ? { line: String(next.meta?.event || next.title), sub: days === 0 ? 'Show day is today! 🎉' : `${plural(days ?? 0, 'day')} to go · ${next.due_date}` }
      : { line: 'No upcoming events yet', sub: 'Add one on the Events page' },
    'cash-in': owed.length ? { line: `Who owes me: ${fmtTotals(totals(owed))}`, sub: plural(owed.length, 'unpaid invoice') } : { line: 'Nobody owes you right now ✨' },
    'cash-out': toPay.length ? { line: `To pay: ${fmtTotals(totals(toPay))}`, sub: plural(toPay.length, 'unpaid bill') } : { line: 'No bills waiting ✨' },
    leads: { line: plural(leads.length, 'open lead') },
    customers: { line: plural(cat('customer').length, 'customer') },
    content: { line: plural(cat('content').length, 'content piece') },
    tasks: { line: plural(openTasks.length, 'open task'), sub: overdue.length ? `${overdue.length} overdue ⏰` : 'Nothing overdue 👍' },
    approvals: { line: waiting ? `${waiting} waiting for your YES` : 'All clear right now ✨' },
    employees: { line: plural(AGENTS.length, 'AI employee') + ' on your team' },
    vault: { line: plural(cat('doc').length, 'document') + ' in the vault' },
    admin: { line: plural(users.filter(u => u.active).length, 'team member') },
  }

  const rides: Ride[] = TABS.filter(t => t.key !== 'dashboard' && canView(pub, t.key) && info[t.key])
    .map(t => ({ key: t.key, label: t.label, href: t.href, ...info[t.key] }))
  rides.push({ key: 'admin', label: 'Admin', href: '/admin', ...info.admin })

  const first = (me.name || '').split(' ')[0] || 'there'
  return <ParkClient rides={rides} name={first} />
}
