'use server'

import { headers } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { supabase } from '@/lib/supabase'
import { createInvite, getCurrentUser } from '@/lib/auth'
import { TAB_KEYS, type Perms } from '@/lib/tabs'

export type AdminState = { ok?: boolean; error?: string; message?: string; link?: string }

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim()

async function adminOnly() {
  const me = await getCurrentUser()
  return me && me.is_admin ? me : null
}

function readPerms(f: FormData): Perms {
  const p: Perms = {}
  for (const k of TAB_KEYS) {
    const v = f.get(`perm_${k}`)
    if (v === 'view' || v === 'edit') p[k] = v
  }
  return p
}

function readTelegram(f: FormData): { id: string | null; error?: string } {
  const t = str(f, 'telegram_id')
  if (!t) return { id: null }
  return /^-?\d{4,20}$/.test(t) ? { id: t } : { id: null, error: 'Telegram ID must be numbers only (get it from @userinfobot).' }
}

const friendly = (msg: string) =>
  /app_users_email_key/.test(msg) ? 'Someone with that email already exists.'
  : /app_users_telegram_id_key/.test(msg) ? 'That Telegram ID is already linked to another user.'
  : msg

async function inviteLink(userId: number): Promise<string> {
  const token = await createInvite(userId)
  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000'
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')
  return `${proto}://${host}/invite/${token}`
}

export async function inviteUserAction(_: AdminState, f: FormData): Promise<AdminState> {
  if (!(await adminOnly())) return { error: 'Only admins can do this.' }
  const name = str(f, 'name')
  const email = str(f, 'email').toLowerCase()
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) return { error: 'Enter a name and a valid email.' }
  const tg = readTelegram(f)
  if (tg.error) return { error: tg.error }

  const { data, error } = await supabase
    .from('app_users')
    .insert({ name, email, is_admin: f.get('is_admin') === 'on', perms: readPerms(f), telegram_id: tg.id, active: true })
    .select('id')
    .single()
  if (error || !data) return { error: friendly(error?.message ?? 'Could not create the user.') }

  const link = await inviteLink(data.id)
  revalidatePath('/admin')
  return { ok: true, message: `Invite ready for ${name}. Copy the link and send it to them.`, link }
}

export async function saveUserAction(_: AdminState, f: FormData): Promise<AdminState> {
  const me = await adminOnly()
  if (!me) return { error: 'Only admins can do this.' }
  const id = Number(f.get('id'))
  if (!Number.isInteger(id)) return { error: 'Unknown user.' }
  const name = str(f, 'name')
  if (!name) return { error: 'Name cannot be empty.' }
  const tg = readTelegram(f)
  if (tg.error) return { error: tg.error }

  // You can't take Admin away from yourself (that would lock you out).
  const isAdmin = id === me.id ? true : f.get('is_admin') === 'on'
  const { error } = await supabase
    .from('app_users')
    .update({ name, is_admin: isAdmin, perms: readPerms(f), telegram_id: tg.id })
    .eq('id', id)
  if (error) return { error: friendly(error.message) }
  revalidatePath('/', 'layout')
  return { ok: true, message: 'Saved.' }
}

export async function newInviteLinkAction(_: AdminState, f: FormData): Promise<AdminState> {
  if (!(await adminOnly())) return { error: 'Only admins can do this.' }
  const id = Number(f.get('id'))
  if (!Number.isInteger(id)) return { error: 'Unknown user.' }
  const link = await inviteLink(id)
  return { ok: true, message: 'New link ready. When they open it they set a new password; old links stop working.', link }
}

export async function syncSheetAction(_prev: AdminState, _f: FormData): Promise<AdminState> {
  if (!(await adminOnly())) return { error: 'Admins only.' }
  const { syncLedger } = await import('@/lib/sheet-sync')
  const r = await syncLedger()
  if (r.ok) {
    for (const p of ['/', '/cash-in', '/cash-out', '/events']) revalidatePath(p)
    return { ok: true, message: r.message }
  }
  return { error: r.message }
}
