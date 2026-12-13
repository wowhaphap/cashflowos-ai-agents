'use client'
import { useActionState, useState } from 'react'
import { submitQuoteForm, type FormState } from './actions'
import { BOOTHS, CREW_SIZES, EVENT_TYPES, SERVICES, VENUES } from '@/lib/quote-book'

// The 10 questions agreed with Happy (docs/quotation-agent-rules.md → Client form).
export default function QuoteForm({ token, company }: { token: string; company: string }) {
  const [s, act, busy] = useActionState(submitQuoteForm, {} as FormState)
  const [venue, setVenue] = useState('')
  const [meal, setMeal] = useState(false)

  if (s.ok) {
    return (
      <div>
        <h1>Thank you! 谢谢！</h1>
        <p className="cap">We've received your answers. Our team will send your quotation soon. 我们已收到您的资料，团队将尽快发送报价单。</p>
      </div>
    )
  }

  return (
    <form action={act}>
      <h1>Tell us about your event</h1>
      <p className="cap">About 3 minutes. Fields marked * are required. 约3分钟，*为必填。</p>
      {s.error ? <div className="qf-err">{s.error}</div> : null}
      {s.problems?.length ? <div className="qf-err">Please fill in 请填写: {s.problems.join(' · ')}</div> : null}
      <input type="hidden" name="token" value={token} />

      <div className="qf-q">
        <span className="qf-t">1. Company & contact 公司及联系人 *</span>
        <div className="qf-row">
          <label>Company name 公司名称<input className="input" name="company" defaultValue={company} required /></label>
          <label>Contact person 联系人<input className="input" name="contact_person" required /></label>
          <label>Email 电邮<input className="input" name="email" type="email" required /></label>
          <label>Phone 电话<input className="input" name="phone" type="tel" placeholder="+60 12-345 6789" required /></label>
        </div>
      </div>

      <div className="qf-q">
        <span className="qf-t">2. Artist / show name 艺人 / 演出名称 *</span>
        <input className="input" name="artist" required />
      </div>

      <div className="qf-q">
        <span className="qf-t">3. Event type 活动类型 *</span>
        <div className="qf-opts">
          {EVENT_TYPES.map(e => (
            <label key={e.key}><input type="radio" name="event_type" value={e.key} required /> {e.en} {e.zh}</label>
          ))}
        </div>
      </div>

      <div className="qf-q">
        <span className="qf-t">4. Venue 场地 *</span>
        <div className="qf-opts">
          {VENUES.map(v => (
            <label key={v.key}><input type="radio" name="venue" value={v.key} required onChange={() => setVenue(v.key)} /> {v.en}</label>
          ))}
        </div>
        {venue === 'others' ? <input className="input" name="venue_other" placeholder="Venue name 场地名称" style={{ marginTop: 8 }} required /> : null}
      </div>

      <div className="qf-q">
        <span className="qf-t">5. Dates 日期 <small>(show date required 演出日必填)</small></span>
        <div className="qf-row">
          <label>Set-up date 入场日<input className="input" name="setup_date" type="date" /></label>
          <label>Rehearsal date 彩排日<input className="input" name="rehearsal_date" type="date" /></label>
          <label>Show date 演出日 *<input className="input" name="show_date" type="date" required /></label>
        </div>
      </div>

      <div className="qf-q">
        <span className="qf-t">6. Expected capacity 预计人数 *</span>
        <div className="qf-row">
          <label>Number of audience 观众人数<input className="input" name="capacity" type="number" min={1} required /></label>
          <div className="qf-opts" style={{ alignItems: 'end' }}>
            <label><input type="radio" name="seating" value="seated" required /> Seated 坐席</label>
            <label><input type="radio" name="seating" value="standing" /> Standing 站席</label>
          </div>
        </div>
      </div>

      <div className="qf-q">
        <span className="qf-t">7. Services needed 所需服务 * <small>(tick all that apply 可多选)</small></span>
        <div className="qf-opts">
          {SERVICES.map(sv => (
            <label key={sv.key}>
              <input type="checkbox" name="services" value={sv.key} onChange={sv.key === 'crew_meal' ? e => setMeal(e.target.checked) : undefined} /> {sv.en} {sv.zh}
            </label>
          ))}
        </div>
        {meal ? (
          <div className="qf-opts" style={{ marginTop: 8 }}>
            <span className="cap" style={{ margin: 0, alignSelf: 'center' }}>Crew size 工作人员人数:</span>
            {CREW_SIZES.map(c => <label key={c}><input type="radio" name="crew_size" value={c} required /> {c}</label>)}
          </div>
        ) : null}
      </div>

      <div className="qf-q">
        <span className="qf-t">8. Booth type 摊位类型 <small>(optional 选填)</small></span>
        <div className="qf-opts">
          {BOOTHS.map(b => <label key={b.key}><input type="checkbox" name="booths" value={b.key} /> {b.en} {b.zh}</label>)}
        </div>
      </div>

      <div className="qf-q">
        <span className="qf-t">9. When do you need the quote? 报价截止日期 *</span>
        <input className="input" name="deadline" type="date" required style={{ maxWidth: 220 }} />
      </div>

      <div className="qf-q">
        <span className="qf-t">10. Anything else? 其他备注 <small>(e.g. number of artists / crew, hotel nights 例如艺人及工作人员人数、酒店晚数)</small></span>
        <textarea className="input" name="notes" rows={4} />
      </div>

      <button className="btn block" disabled={busy}>{busy ? 'Sending… 提交中' : 'Submit 提交'}</button>
    </form>
  )
}
