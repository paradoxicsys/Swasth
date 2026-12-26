import { useState } from 'react'
import { Icon, type IconName } from './Icon.tsx'
import { summarise, type Session, type SummaryRow } from '../shared/engine.ts'

const OUTCOME: Record<SummaryRow['outcome'], string> = {
  completed: 'Completed', skipped: 'Skipped', stopped_pain: 'Stopped because of pain or a problem', stopped_user: 'Ended early', not_started: 'Not started', started: 'Not finished',
}

const MARK: Record<SummaryRow['outcome'], IconName> = { completed: 'check', skipped: 'skip', stopped_pain: 'stop', stopped_user: 'pause', not_started: 'wait', started: 'pause' }

const ASKED = { side: 'which side to use', left: 'how many to do' }

export function describe(r: SummaryRow): string {
  const bits: string[] = []
  if (r.outcome !== 'not_started') {
    bits.push(r.sets_planned ? `${r.sets_done} of ${r.sets_planned} sets finished` : r.sets_done ? 'Finished once' : 'Not finished')
    if (r.reps_done !== null) bits.push(`${r.reps_done} of ${r.reps_planned} repetitions${r.self_reported ? ' (as told by the patient)' : ''}`)
    else if (r.self_reported) bits.push('As told by the patient')
  }
  if (r.pain_at) bits.push(`Reported during set ${r.pain_at.set}, repetition ${r.pain_at.rep}${r.pain_at.severe ? '. Patient reported a serious symptom' : ''}`)
  for (const q of r.unanswered) bits.push(q ? `Asked ${ASKED[q]}, which the confirmed plan does not say` : 'Asked a question the app could not answer')
  return bits.join('. ')
}

export function Summary({ session, onReset }: { session: Session; onReset: () => void }) {
  const [notes, setNotes] = useState('')
  const [sendFailed, setSendFailed] = useState(false)
  const rows = summarise(session)
  const began = new Date(session.log[0]?.at ?? Date.now())
  const minutes = Math.max(1, Math.round(((session.log.at(-1)?.at ?? began.getTime()) - began.getTime()) / 60_000))
  const when = began.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
  const pain = rows.some((r) => r.pain_at)

  const asText = () => ['Swasth: home session', `${when}, about ${minutes} min`, '', ...rows.map((r, i) => [`${i + 1}. ${r.name}: ${OUTCOME[r.outcome]}`, describe(r)].filter(Boolean).join('\n   ')), '', `Patient's notes: ${notes.trim() || 'none'}`, '', 'A record of what the app guided and what the patient reported. Not a medical assessment.'].join('\n')

  async function send() {
    try {
      await navigator.share({ title: 'Home exercise session', text: asText() })
      setSendFailed(false)
    } catch (e) {
      // Closing the share menu is not a failure.
      setSendFailed((e as Error).name !== 'AbortError')
    }
  }

  function download() {
    const url = URL.createObjectURL(new Blob(['\ufeff', asText()], { type: 'text/plain;charset=utf-8' }))
    const a = Object.assign(document.createElement('a'), { href: url, download: `physio-session-${began.toISOString().slice(0, 10)}.txt` })
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }

  return (
    <main className="summary">
      <p className="printonly">Swasth: home exercise session</p>
      <h1>Show this to your physio</h1>
      <p className="lead">{when}, about {minutes} min</p>
      {pain && <p className="notice bad">You reported pain or a problem. Speak to your physio before you exercise again.</p>}
      <p className="tally"><b>{rows.filter((r) => r.outcome === 'completed').length}</b> of {rows.length} exercises completed</p>
      <ol>
        {rows.map((r, i) => (
          <li key={i} className={r.outcome}>
            <span className="mark"><Icon name={MARK[r.outcome]} /></span>
            <div>
              <h2>{r.name}</h2>
              <p className="outcome">{OUTCOME[r.outcome]}</p>
              {r.reps_done !== null && !!r.reps_planned && r.outcome !== 'not_started' && <div className="track" aria-hidden="true"><i style={{ width: `${Math.min(100, (100 * r.reps_done) / r.reps_planned)}%` }} /></div>}
              <p className="small">{describe(r)}</p>
            </div>
          </li>
        ))}
      </ol>
      <label className="notes noprint">Your notes for the physio<textarea rows={3} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
      {/* A text box prints only the lines that fit in it. */}
      <div className="printonly"><b>Patient’s notes</b><p className="written">{notes.trim() || 'None'}</p></div>
      <p className="small">A record of what the app guided and what you reported. It is not a medical assessment.<span className="noprint"> It disappears when you close this page.</span></p>
      <div className="stack noprint">
        {'share' in navigator && <button className="primary" onClick={() => void send()}>Send to your physio</button>}
        {sendFailed && <p className="notice bad" role="alert">Your phone could not open the share menu. Print it or download it instead.</p>}
        <button className={'share' in navigator ? '' : 'primary'} onClick={() => window.print()}>Print or save as PDF</button>
        <button onClick={download}>Download as text</button>
        <button className="link" onClick={onReset}>Delete and start over</button>
      </div>
    </main>
  )
}
