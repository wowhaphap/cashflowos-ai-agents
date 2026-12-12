import 'server-only'
import crypto from 'crypto'
import { cache } from 'react'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { supabase, supabaseConfigured } from './supabase'
import { TABS, TAB_KEYS, levelOf, type Level, type Perms, type PublicUser, type TabKey } from './tabs'

// 🔒 Logins for 43 Office.
// • Passwords: scrypt with a random salt. The plain password is never stored.
// • Session: an httpOnly cookie "<userId>.<expiry>.<HMAC>". The HMAC key is derived
//   from the server-only Supabase service key, so no extra secret is needed and the
//   cookie can't be forged. Every request re-reads the user from the database, so
//   rights changes in Admin apply at once.

export const SESSION_COOKIE = 'o43_session'
const SESSION_DAYS = 30
const INVITE_DAYS = 7

export type DbUser = {
  id: number
  email: string
  name: string
  password_hash: string | null
  is_admin: boolean
  active: boolean
  perms: Perms
  telegram_id: string | null
  created_at: string
  last_login_at: string | null
}

// ---------- passwords ----------
export function hashPassword(pw: string): string {
  const salt = crypto.randomBytes(16)
  const hash = crypto.scryptSync(pw, salt, 64)
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`
}

export function verifyPassword(pw: string, stored: string | null): boolean {
  if (!stored) return false
  const [algo, saltHex, hashHex] = stored.split('$')
  if (algo !== 'scrypt' || !saltHex || !hashHex) return false
  const want = Buffer.from(hashHex, 'hex')
  const got = crypto.scryptSync(pw, Buffer.from(saltHex, 'hex'), want.length)
  return crypto.timingSafeEqual(want, got)
}

export const passwordProblem = (pw: string, confirm: string): string | null =>
  pw.length < 8 ? 'Password must be at least 8 characters.'
  : pw !== confirm ? "The two passwords don't match."
  : null

// ---------- session cookie ----------
const sessionKey = () =>
  crypto.createHash('sha256').update('43office-session|' + (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim()).digest()

const sign = (payload: string) => crypto.createHmac('sha256', sessionKey()).update(payload).digest('hex')

function makeToken(uid: number): string {
  const exp = Date.now() + SESSION_DAYS * 86_400_000
  const payload = `${uid}.${exp}`
  return `${payload}.${sign(payload)}`
}

function readToken(token: string | undefined): number | null {
  if (!token) return null
  const parts = token.split('.')
  if (parts.length !== 3) return null
  const [uid, exp, sig] = parts
  const want = Buffer.from(sign(`${uid}.${exp}`), 'hex')
  const got = Buffer.from(sig, 'hex')
  if (got.length !== want.length || !crypto.timingSafeEqual(want, got)) return null
  if (!(Number(exp) > Date.now())) return null
  const id = Number(uid)
  return Number.isInteger(id) && id > 0 ? id : null
}

export async function startSession(uid: number) {
  const jar = await cookies()
  jar.set(SESSION_COOKIE, makeToken(uid), {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_DAYS * 86_400,
  })
  await supabase.from('app_users').update({ last_login_at: new Date().toISOString() }).eq('id', uid)
}

export async function endSession() {
  const jar = await cookies()
  jar.delete(SESSION_COOKIE)
}

// ---------- users ----------
const cleanPerms = (p: unknown): Perms => {
  const out: Perms = {}
  if (p && typeof p === 'object') {
    for (const k of TAB_KEYS) {
      const v = (p as any)[k]
      if (v === 'view' || v === 'edit') out[k] = v
    }
  }
  return out
}

const normalise = (r: any): DbUser => ({ ...r, perms: cleanPerms(r.perms) })

export async function getUserById(id: number): Promise<DbUser | null> {
  const { data } = await supabase.from('app_users').select('*').eq('id', id).maybeSingle()
  return data ? normalise(data) : null
}

export async function getUserByEmail(email: string): Promise<DbUser | null> {
  const { data } = await supabase.from('app_users').select('*').eq('email', email.trim().toLowerCase()).maybeSingle()
  return data ? normalise(data) : null
}

export async function getUserByTelegram(tgId: unknown): Promise<DbUser | null> {
  const id = String(tgId ?? '').trim()
  if (!/^-?\d+$/.test(id)) return null
  const { data } = await supabase.from('app_users').select('*').eq('telegram_id', id).maybeSingle()
  const u = data ? normalise(data) : null
  return u && u.active && u.password_hash ? u : null
}

export async function listUsers(): Promise<DbUser[]> {
  const { data } = await supabase.from('app_users').select('*').order('created_at', { ascending: true })
  return (data ?? []).map(normalise)
}

/** How many people exist. -1 means the table can't be read (not set up yet). */
export async function userCount(): Promise<number> {
  if (!supabaseConfigured) return -1
  const { count, error } = await supabase.from('app_users').select('id', { count: 'exact', head: true })
  return error ? -1 : (count ?? 0)
}

export const toPublic = (u: DbUser): PublicUser => ({
  id: u.id, name: u.name, email: u.email, isAdmin: u.is_admin, perms: u.perms,
})

/** The signed-in person for this request, or null. Cached per request. */
export const getCurrentUser = cache(async (): Promise<DbUser | null> => {
  const jar = await cookies()
  const uid = readToken(jar.get(SESSION_COOKIE)?.value)
  if (!uid) return null
  const u = await getUserById(uid)
  return u && u.active && u.password_hash ? u : null
})

export async function requireUser(): Promise<DbUser> {
  const u = await getCurrentUser()
  if (!u) redirect('/login')
  return u
}

/** First tab this person may open (where to send them when a tab is off). */
export function homeFor(u: DbUser): string {
  const t = TABS.find(t => levelOf(toPublic(u), t.key) !== 'off')
  return t ? t.href : '/no-access'
}

/** Gate a page: must be signed in and have at least `need` on this tab. */
export async function requireTab(key: TabKey, need: Exclude<Level, 'off'> = 'view'): Promise<DbUser> {
  const u = await requireUser()
  const lvl = levelOf(toPublic(u), key)
  const ok = need === 'view' ? lvl !== 'off' : lvl === 'edit'
  if (!ok) redirect(homeFor(u) === TABS.find(t => t.key === key)?.href ? '/no-access' : homeFor(u))
  return u
}

export async function requireAdmin(): Promise<DbUser> {
  const u = await requireUser()
  if (!u.is_admin) redirect(homeFor(u))
  return u
}

/** records.category values this person may read (the bot filters rows with this). */
export function allowedCategories(u: DbUser): Set<string> {
  const pub = toPublic(u)
  const set = new Set<string>()
  for (const t of TABS) if (levelOf(pub, t.key) !== 'off') t.categories.forEach(c => set.add(c))
  return set
}

// ---------- invites ----------
const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex')

/** A fresh one-time invite token for this user. Older unused links stop working. */
export async function createInvite(userId: number): Promise<string> {
  await supabase.from('app_invites').delete().eq('user_id', userId).is('used_at', null)
  const token = crypto.randomBytes(24).toString('base64url')
  const { error } = await supabase.from('app_invites').insert({
    user_id: userId,
    token_hash: sha(token),
    expires_at: new Date(Date.now() + INVITE_DAYS * 86_400_000).toISOString(),
  })
  if (error) throw new Error(error.message)
  return token
}

export async function findInvite(token: string): Promise<{ inviteId: number; user: DbUser } | null> {
  if (!token || token.length > 100) return null
  const { data } = await supabase
    .from('app_invites')
    .select('id, user_id, expires_at, used_at')
    .eq('token_hash', sha(token))
    .maybeSingle()
  if (!data || data.used_at || new Date(data.expires_at).getTime() < Date.now()) return null
  const user = await getUserById(data.user_id)
  return user && user.active ? { inviteId: data.id, user } : null
}

/** Accept an invite: set the password and burn the link (only the first use wins). */
export async function acceptInvite(token: string, password: string): Promise<DbUser | null> {
  const inv = await findInvite(token)
  if (!inv) return null
  const { data: burned } = await supabase
    .from('app_invites')
    .update({ used_at: new Date().toISOString() })
    .eq('id', inv.inviteId)
    .is('used_at', null)
    .select('id')
  if (!burned || burned.length === 0) return null
  await supabase.from('app_users').update({ password_hash: hashPassword(password) }).eq('id', inv.user.id)
  return inv.user
}
