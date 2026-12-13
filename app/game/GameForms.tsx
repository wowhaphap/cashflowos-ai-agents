'use client'
import { useActionState } from 'react'
import {
  markDoneAction, redeemAction, toggleMilestoneAction, saveRulesAction, saveRewardAction,
  decideRedemptionAction, type GameState,
} from './actions'

const Note = ({ s }: { s: GameState }) =>
  s.error ? <span className="game-note err">{s.error}</span> : s.message ? <span className="game-note ok">{s.message}</span> : null

/** "Done" on a task, "Mark paid" on an invoice or bill. Whoever clicks gets the points. */
export function DoneButton({ id, label = 'Done' }: { id: number; label?: string }) {
  const [s, act, busy] = useActionState(markDoneAction, {} as GameState)
  if (s.ok) return <Note s={s} />
  return (
    <form action={act} className="inline-form">
      <input type="hidden" name="id" value={id} />
      <button className="btn sm" disabled={busy}>{busy ? '…' : label}</button>
      <Note s={s} />
    </form>
  )
}

export function RedeemButton({ id, can, cost }: { id: number; can: boolean; cost: number }) {
  const [s, act, busy] = useActionState(redeemAction, {} as GameState)
  return (
    <form action={act} className="inline-form">
      <input type="hidden" name="reward_id" value={id} />
      <button className="btn sm" disabled={busy || !can || !!s.ok}>{busy ? 'Sending…' : s.ok ? 'Requested' : `Redeem · ${cost} pts`}</button>
      <Note s={s} />
    </form>
  )
}

export function MilestoneToggle({ planId, k, label, on }: { planId: number; k: string; label: string; on: boolean }) {
  const [s, act, busy] = useActionState(toggleMilestoneAction, {} as GameState)
  return (
    <form action={act} className="inline-form">
      <input type="hidden" name="plan_id" value={planId} />
      <input type="hidden" name="key" value={k} />
      <button className={`ms-chip${on ? ' on' : ''}`} disabled={busy}>{on ? '✓ ' : '○ '}{label}</button>
      <Note s={s} />
    </form>
  )
}

export function RulesForm({ rules, labels, levelSize }: { rules: Record<string, number>; labels: Record<string, string>; levelSize: number }) {
  const [s, act, busy] = useActionState(saveRulesAction, {} as GameState)
  return (
    <form action={act} className="card pad game-rules">
      <p className="rowlabel" style={{ marginTop: 0 }}>Points per action</p>
      <div className="rules-grid">
        {Object.keys(labels).map(k => (
          <label key={k}><span>{labels[k]}</span><input className="input" name={k} type="number" min={0} defaultValue={rules[k]} /></label>
        ))}
        <label><span>Points per level</span><input className="input" name="level_size" type="number" min={10} defaultValue={levelSize} /></label>
      </div>
      <div className="btnrow" style={{ marginTop: 14 }}>
        <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save points'}</button>
        <Note s={s} />
      </div>
    </form>
  )
}

export function RewardRow({ r }: { r?: { id: number; name: string; cost: number } }) {
  const [s, act, busy] = useActionState(saveRewardAction, {} as GameState)
  return (
    <form action={act} className="reward-row">
      {r ? <input type="hidden" name="id" value={r.id} /> : null}
      <input className="input" name="name" placeholder="Reward, e.g. Movie tickets" defaultValue={r?.name} />
      <input className="input pts" name="cost" type="number" min={1} placeholder="pts" defaultValue={r?.cost} />
      <button className="btn sm" disabled={busy}>{r ? 'Save' : 'Add'}</button>
      {r ? <button className="btn sm ghost" name="remove" value="1" disabled={busy}>Remove</button> : null}
      <Note s={s} />
    </form>
  )
}

export function DecideRedemption({ id }: { id: number }) {
  const [s, act, busy] = useActionState(decideRedemptionAction, {} as GameState)
  if (s.ok) return <Note s={s} />
  return (
    <form action={act} className="inline-form">
      <input type="hidden" name="id" value={id} />
      <button className="btn sm" name="approve" value="1" disabled={busy}>Approve</button>
      <button className="btn sm ghost" name="approve" value="0" disabled={busy}>Reject</button>
      <Note s={s} />
    </form>
  )
}
