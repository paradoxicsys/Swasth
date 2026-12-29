import { useState, type CSSProperties } from 'react'
import { agreedName } from '../shared/library.ts'
import { moveFor } from '../shared/moves.ts'
import type { Mine } from '../shared/saved.ts'
import type { Lang } from '../shared/types.ts'
import { hasAccount } from './account.ts'
import { byDay, hurtIn, monthOf, shared, shareOf, stateOf, weekOf, whole, type DayState } from './days.ts'
import { dayOf, keyOf } from './done.ts'
import { deleteHistory, keepGone, loadGone, loadHistory, startKeeping } from './history.ts'
import { Icon } from './Icon.tsx'
import { lasting } from './Mine.tsx'
import type { Who } from './person.ts'
import { OUTCOME } from './Summary.tsx'
import { dateIn, monthIn, weekdaysIn, words } from './words.ts'

const NAMES: Record<DayState, string> = { done: 'All done', part: 'Partly done', hurt: 'Stopped for pain' }
/** A day as a round, like the exercises. Each state has its own shape, so it can be told without its colour. */
const Round = ({ n, is, share = .5 }: { n?: number; is: DayState | null; share?: number }) => <span className={`round ${is ?? ''}`} style={is === 'part' ? { '--share': `${Math.round(share * 100)}%` } as CSSProperties : undefined} aria-hidden="true"><b>{n}</b>{is === 'done' ? <i><Icon name="check" /></i> : is === 'hurt' && <i>!</i>}</span>

/** Today at a glance, beside the language. Not a streak: the sheet may ask for rest days, and pain is a reason to stop. */
export function Today({ mine, done, lang }: { mine: Mine | null; done: string[]; lang: Lang }) {
  const now = Date.now(), w = words(lang), active = mine?.plan.exercises.filter((e) => !e.excluded) ?? []
  const left = active.filter((e) => !done.includes(keyOf(e))).length
  // What was finished today is known even when no sessions are kept.
  const held = byDay(loadHistory().past).get(dayOf(now)), known = stateOf(held)
  const is = known ?? (active.length && !left ? 'done' : left < active.length ? 'part' : null)
  if (!active.length && !is) return null
  return (
    <button className="date" aria-label={`${w('Today')}: ${w(is ? NAMES[is] : 'Not done yet')}`} onClick={() => document.getElementById('calendar')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })}>
      <span className="leaf" aria-hidden="true"><b>{new Date(now).getDate()}</b></span>{is && <Round is={is} share={known ? shareOf(held) : 1 - left / active.length} />}
    </button>
  )
}

/** The days the user exercised, from the sessions kept on this phone. */
export function Calendar({ mine, lang, who, onKeep, onDelete }: { mine: Mine | null; lang: Lang; who: Who; onKeep: () => void; onDelete: () => void }) {
  const [{ on, past }, setKept] = useState(loadHistory)
  const [now] = useState(Date.now)
  const [month, setMonth] = useState(() => { const d = new Date(now); return { y: d.getFullYear(), m: d.getMonth() } })
  const [picked, setPicked] = useState<number | null>(null)
  const [sure, setSure] = useState(false)
  const [said, setSaid] = useState('')
  const w = words(lang)

  if (!past.length && !mine) return null
  if (!past.length && !on) return (
    <section className="calendar" aria-labelledby="calendar">
      <h2 id="calendar">{w('My calendar')}</h2>
      <p className="small">{w('See on which days you exercised. It is made from the sessions you keep.')}</p>
      <button onClick={() => { if (startKeeping()) { setKept(loadHistory()); onKeep() } else setSaid('This phone would not save it.') }}>{w('Keep my sessions on this phone')}</button>
      {said && <p className="notice bad" role="alert">{w(said)}</p>}
    </section>
  )

  const days = byDay(past), own = past.filter((p) => !p.sample)
  const exercises = mine?.plan.exercises ?? []
  const week = weekOf(now), shown = monthOf(month.y, month.m), blank = (7 - (shown.length % 7)) % 7
  const doneIn = (list: (Date | null)[], is: DayState) => list.filter((d) => d && stateOf(days.get(dayOf(+d))) === is).length
  const perWeek = shared(exercises, 'days_per_week'), perDay = shared(exercises, 'times_per_day'), length = shared(exercises, 'for_days')
  const today = (days.get(dayOf(now)) ?? []).filter((p) => !p.sample && whole(p)).length
  const first = own.length ? Math.min(...own.map((p) => p.at)) : null
  const here = new Date(now), last = month.y === here.getFullYear() && month.m === here.getMonth()
  const oldest = new Date(Math.min(now, ...past.map((p) => p.at))), start = month.y === oldest.getFullYear() && month.m === oldest.getMonth()
  const turn = (by: number) => { const d = new Date(month.y, month.m + by, 1, 12); setMonth({ y: d.getFullYear(), m: d.getMonth() }); setPicked(null); setSaid('') }
  // Until a day is chosen, the latest one with a session is open.
  const chosen = picked ?? +(shown.findLast((d) => d && days.has(dayOf(+d))) ?? 0)
  const sessions = days.get(dayOf(chosen)) ?? [], state = stateOf(sessions)

  const report = () => {
    const list = monthOf(month.y, month.m)
    const lines = list.flatMap((d) => (d ? (days.get(dayOf(+d)) ?? []) : []).filter((p) => !p.sample)).map((p) => {
      const hurt = hurtIn(p), left = p.rows.filter((r) => r.outcome !== 'completed' && r.outcome !== 'stopped_pain').map((r) => r.name)
      return [`${dateIn(p.at, lang, 'moment')}: ${w('{n} of {m} completed', { n: p.rows.filter((r) => r.outcome === 'completed').length, m: p.rows.length })}`,
        hurt.length && `  ${w('Stopped for pain')}: ${hurt.join(', ')}`, left.length && `  ${w('Not finished')}: ${left.join(', ')}`].filter(Boolean).join('\n')
    })
    return [`${w('My calendar')}: ${monthIn(new Date(month.y, month.m, 1, 12), lang)}`, (Object.keys(NAMES) as DayState[]).map((s) => `${w(NAMES[s])}: ${doneIn(list, s)}`).join(' · '), '', ...lines, '', w('A record of what the app guided and what the patient reported. Not a medical assessment.')].join('\n')
  }
  const share = async () => {
    const text = report()
    try {
      if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); setSaid('Copied. You can paste it in a message.') }
    } catch (e) { if ((e as Error).name !== 'AbortError') setSaid('That did not work. Please try again.') }
  }

  return (
    <section className="calendar" aria-labelledby="calendar">
      <h2 id="calendar">{w('My calendar')}</h2>
      {own.length > 0 && <p className="goal">{perWeek ? w('Days all done this week: {n} of {m}', { n: doneIn(week, 'done'), m: perWeek }) : w('Days all done this week: {n}', { n: doneIn(week, 'done') })}
        {perDay && perDay > 1 && <span>{w('Full sessions today: {n} of {m}', { n: today, m: perDay })}</span>}</p>}
      <div className="sheet">
        <div className="month">
          <h3 aria-live="polite">{monthIn(new Date(month.y, month.m, 1, 12), lang)}</h3>
          <button className="turn" aria-label={w('Previous month')} disabled={start} onClick={() => turn(-1)}><Icon name="back" /></button>
          <button className="turn next" aria-label={w('Next month')} disabled={last} onClick={() => turn(1)}><Icon name="back" /></button>
        </div>
        <div className="days">
          <div className="grid">
            {weekdaysIn(lang).map((d, i) => <span key={i} className="weekday" aria-hidden="true">{d}</span>)}
            {[...shown, ...Array<null>(blank).fill(null)].map((d, i) => {
              if (!d) return <span key={i} className="day" />
              const id = dayOf(+d), had = days.has(id), is = stateOf(days.get(id))
              return (
                <button key={i} className={`day ${is ?? (had ? 'sample' : '')}`} disabled={!had} {...(had && { 'aria-pressed': id === dayOf(chosen) })} {...(id === dayOf(now) && { 'aria-current': 'date' as const })}
                  aria-label={[dateIn(d, lang, 'day'), is ? w(NAMES[is]) : had && w('Sample')].filter(Boolean).join(': ')} onClick={() => setPicked(+d)}>
                  <Round n={d.getDate()} is={is} share={shareOf(days.get(id))} />
                </button>
              )
            })}
          </div>
          {own.length > 0 && <ul className="legend">{(Object.keys(NAMES) as DayState[]).map((s) => <li key={s}><Round is={s} />{w(NAMES[s])}</li>)}</ul>}
        </div>
        <div className="beside">
          {sessions.length > 0 && <div><h3>{dateIn(chosen, lang, 'day')}</h3>{state && <p className={state}>{w(NAMES[state])}</p>}</div>}
          {!sessions.length && <p className="small">{w(past.length ? 'Choose a day to see what you did.' : 'Your first session will show up here.')}</p>}
          {sessions.map((p) => (
            <div key={p.at} className="held">
              <p>{dateIn(p.at, lang, 'time')}{p.sample && <span className="pill">{w('Sample')}</span>}</p>
              <ul>{p.rows.map((r, i) => {
                const e = exercises.find((x) => x.name === r.name), move = e && mine!.figures.includes(e.id) ? moveFor(e) : null
                return <li key={i}>{move && <img src={`/moves/${who}-${move.id}.webp`} className={move.side === 'left' ? 'flip' : ''} alt="" width="480" height="400" />}<span><b>{(e && agreedName(e, lang, mine!.figures)) ?? r.name}</b><small className={r.outcome === 'stopped_pain' ? 'hurt' : ''}>{w(OUTCOME[r.outcome])}</small></span></li>
              })}</ul>
            </div>
          ))}
        </div>
      </div>

      <div className="under">
        <p className="small">{first && `${w('First session kept: {day}.', { day: dateIn(first, lang, 'day') })} `}{first && length && `${w('Your sheet says')}: ${lasting(length, w)}. `}{w(hasAccount() ? 'On this phone and in your account.' : 'Only on this phone. Nobody else can see them unless they use this phone.')}</p>
        <div className="row">
          {own.length > 0 && <button className="link" onClick={() => void share()}>{w('Share this month')}</button>}
          {past.length > 0 && !sure && <button className="link remove" onClick={() => setSure(true)}>{w('Delete all')}</button>}
        </div>
      </div>
      {said && <p className="small" role="status">{w(said)}</p>}
      {sure && (
        <div className="sure">
          <p role="alert">{w('Delete all recent sessions?')}</p>
          <div className="yesno"><button onClick={() => setSure(false)}>{w('Keep them')}</button><button className="danger" onClick={() => { const all = past.map((p) => p.at); if (deleteHistory()) { keepGone([...loadGone(), ...all]); setKept(loadHistory()); setSure(false); setPicked(null); onDelete() } }}>{w('Yes, delete')}</button></div>
        </div>
      )}
    </section>
  )
}
