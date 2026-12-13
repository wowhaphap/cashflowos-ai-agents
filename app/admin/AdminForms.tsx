'use client'
import { useActionState, useState } from 'react'
import { TABS, initials, type Level, type Perms } from '@/lib/tabs'
import { inviteUserAction, newInviteLinkAction, saveUserAction, syncSheetAction, type AdminState } from "./actions"

// ---------- the Off / View / Edit grid ----------
function RightsGrid({ perms, disabled }: { perms: Perms; disabled?: boolean }) {
  return (
    <div className="rights">
      {TABS.map(t => (
        <div className="right-row" key={t.key}>
          <span className="right-name">{t.label}</span>
          <span className="seg">
            {(['off', 'view', 'edit'] as Level[]).map(l => (
              <label key={l} className={`seg-opt ${l}`}>
                <input type="radio" name={`perm_${t.key}`} value={l} defaultChecked={(perms[t.key] ?? 'off') === l} disabled={disabled} />
                <span>{l === 'off' ? 'Off' : l === 'view' ? 'View' : 'Edit'}</span>
              </label>
            ))}
          </span>
        </div>
      ))}
    </div>
  )
}

function LinkBox({ state }: { state: AdminState }) {
  const [copied, setCopied] = useState(false)
  if (state.error) return <p className="login-error">{state.error}</p>
  if (!state.message) return null
  return (
    <div className="notice">
      <p>{state.message}</p>
      {state.link ? (
        <div className="linkrow">
          <input className="input" readOnly value={state.link} onFocus={e => e.currentTarget.select()} />
          <button
            type="button"
            className="btn"
            onClick={async () => {
              await navigator.clipboard.writeText(state.link!)
              setCopied(true)
              setTimeout(() => setCopied(false), 2000)
            }}
          >
            {copied ? 'Copied ✓' : 'Copy link'}
          </button>
        </div>
      ) : null}
    </div>
  )
}

// ---------- invite a new person ----------
export function InviteForm() {
  const [state, act, busy] = useActionState(inviteUserAction, {} as AdminState)
  const [key, setKey] = useState(0)
  return (
    <div className="card pad">
      <h2 className="card-title">Invite someone</h2>
      <p className="cap" style={{ marginBottom: 16 }}>
        They get a one-time link (valid 7 days) to set their own password. Send it by WhatsApp or email.
      </p>
      <form action={act} key={key} className="admin-form">
        <div className="two">
          <label>Name<input className="input" name="name" required /></label>
          <label>Email<input className="input" name="email" type="email" required /></label>
        </div>
        <div className="two">
          <label>Telegram ID <small>(optional, lets them use the bot)</small><input className="input" name="telegram_id" inputMode="numeric" /></label>
          <label className="check"><input type="checkbox" name="is_admin" /> Make Admin <small>(full access + this tab)</small></label>
        </div>
        <p className="rowlabel" style={{ marginTop: 6 }}>What they can open</p>
        <RightsGrid perms={{}} />
        <div className="btnrow" style={{ marginTop: 16 }}>
          <button className="btn" disabled={busy}>{busy ? 'Creating…' : 'Create invite link'}</button>
          {state.ok ? <button type="button" className="btn ghost" onClick={() => setKey(k => k + 1)}>Invite another</button> : null}
        </div>
      </form>
      <LinkBox state={state} />
    </div>
  )
}

// ---------- one existing person ----------
export type AdminUserRow = {
  id: number
  name: string
  email: string
  isAdmin: boolean
  perms: Perms
  telegramId: string
  status: 'active' | 'invited'
  lastLogin: string
  isMe: boolean
}

export function UserCard({ u }: { u: AdminUserRow }) {
  const [open, setOpen] = useState(false)
  const [saveState, save, saving] = useActionState(saveUserAction, {} as AdminState)
  const [linkState, makeLink, linking] = useActionState(newInviteLinkAction, {} as AdminState)
  const on = TABS.filter(t => u.isAdmin || u.perms[t.key]).length

  return (
    <div className="card user-card">
      <button type="button" className="uc-head" onClick={() => setOpen(o => !o)} aria-expanded={open}>
        <span className="avatar">{initials(u.name, u.email)}</span>
        <span className="uc-who">
          <b>{u.name}{u.isMe ? ' (you)' : ''}</b>
          <small>{u.email}</small>
        </span>
        <span className="uc-tags">
          {u.isAdmin ? <span className="pill admin">Admin</span> : <span className="pill">{on} of {TABS.length} tabs</span>}
          <span className={`pill ${u.status === 'active' ? 'paid' : 'pending'}`}>{u.status === 'active' ? 'Active' : 'Invite sent'}</span>
          {u.telegramId ? <span className="pill open">Telegram ✓</span> : null}
        </span>
        <span className="uc-chev" aria-hidden="true">{open ? '–' : '+'}</span>
      </button>

      {open ? (
        <div className="uc-body">
          <form action={save} className="admin-form">
            <input type="hidden" name="id" value={u.id} />
            <div className="two">
              <label>Name<input className="input" name="name" defaultValue={u.name} required /></label>
              <label>Telegram ID<input className="input" name="telegram_id" defaultValue={u.telegramId} inputMode="numeric" /></label>
            </div>
            <label className="check">
              <input type="checkbox" name="is_admin" defaultChecked={u.isAdmin} disabled={u.isMe} /> Admin
              <small>{u.isMe ? ' (you can’t remove your own Admin)' : ' (full access to every tab + Admin)'}</small>
            </label>
            <p className="rowlabel" style={{ marginTop: 6 }}>What they can open {u.isAdmin ? <small>(Admins get everything)</small> : null}</p>
            <RightsGrid perms={u.perms} />
            <p className="cap" style={{ margin: '12px 0 0' }}>Last login: {u.lastLogin}</p>
            <div className="btnrow" style={{ marginTop: 14 }}>
              <button className="btn" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
            </div>
            {saveState.error ? <p className="login-error">{saveState.error}</p> : saveState.ok ? <p className="ok-note">Saved ✓</p> : null}
          </form>
          <form action={makeLink} className="btnrow" style={{ marginTop: 14 }}>
            <input type="hidden" name="id" value={u.id} />
            <button className="btn ghost" disabled={linking}>
              {linking ? 'Making link…' : u.status === 'active' ? 'New password link' : 'New invite link'}
            </button>
          </form>
          <LinkBox state={linkState} />
        </div>
      ) : null}
    </div>
  )
}

export function SyncBox({ configured }: { configured: boolean }) {
  const [state, act, busy] = useActionState(syncSheetAction, {} as AdminState)
  return (
    <form action={act} className="card" style={{ marginBottom: 16 }}>
      <p className="rowlabel" style={{ marginTop: 0 }}>Google Sheet sync</p>
      <p className="cap" style={{ margin: '4px 0 12px' }}>
        Jikasei ledger → Cash In, Cash Out and Events. Runs every morning by itself.
        {configured ? '' : ' Not connected yet: the Google key is missing.'}
      </p>
      <button className="btn" disabled={busy || !configured}>{busy ? 'Syncing…' : 'Sync now'}</button>
      {state.error ? <p className="login-error">{state.error}</p> : null}
      {state.ok ? <p className="ok-note">{state.message}</p> : null}
    </form>
  )
}
