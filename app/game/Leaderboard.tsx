'use client'
import { useState } from 'react'

type Row = { id: number; name: string; week: number; earned: number; level: number }

export default function Leaderboard({ players, meId }: { players: Row[]; meId: number }) {
  const [mode, setMode] = useState<'week' | 'all'>('week')
  const key = mode === 'week' ? 'week' : 'earned'
  const list = [...players].sort((a, b) => b[key] - a[key]).slice(0, 8)
  const medal = ['🥇', '🥈', '🥉']
  return (
    <div className="card pad lb">
      <div className="lb-head">
        <p className="card-title">Leaderboard</p>
        <div className="seg-mini" role="tablist">
          <button className={mode === 'week' ? 'on' : ''} onClick={() => setMode('week')} role="tab" aria-selected={mode === 'week'}>This week</button>
          <button className={mode === 'all' ? 'on' : ''} onClick={() => setMode('all')} role="tab" aria-selected={mode === 'all'}>All time</button>
        </div>
      </div>
      {list.length === 0 ? <p className="cap" style={{ margin: 0 }}>No points yet. Finish a task to get on the board.</p> : (
        <ol className="lb-list">
          {list.map((p, i) => (
            <li key={p.id} className={p.id === meId ? 'me' : ''}>
              <span className="lb-rank">{medal[i] ?? i + 1}</span>
              <span className="lb-name">{p.name}<small>Level {p.level}</small></span>
              <b>{p[key].toLocaleString()} pts</b>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
