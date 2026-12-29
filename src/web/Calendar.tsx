import { useEffect, useState, type CSSProperties } from 'react'
import { agreedName } from '../shared/library.ts'
import { moveFor } from '../shared/moves.ts'
import type { Mine } from '../shared/saved.ts'
import type { Exercise, Lang } from '../shared/types.ts'
import { hasAccount } from './account.ts'
import { byDay, bySheet, hurtIn, lastDay, monthOf, plannedOn, shared, shareOf as shareOfDay, spanOf, stateOf as stateOfDay, tally, timesOf, weekOf, whole, type DayState } from './days.ts'
import { dayOf, keyOf } from './done.ts'
import { loadHistory, startKeeping } from './history.ts'
import { Icon } from './Icon.tsx'
import { Length } from './Length.tsx'
import { amounts, lasting } from './Mine.tsx'
import type { PlanCard } from './plancard.ts'
import { Report } from './Report.tsx'
import type { Who } from './person.ts'
import { OUTCOME } from './Summary.tsx'
import { dateIn, monthIn, weekdaysIn, words } from './words.ts'

const NAMES: Record<DayState, string> = { done: 'All done', part: 'Partly done', hurt: 'Pain reported' }
/** A day as a round, like the exercises. Each state has its own shape, so it can be told without its colour. */
const Round = ({ n, is, share = .5 }: { n?: number; is: DayState | null; share?: number }) => <span className={`round ${is ?? ''}`} style={is === 'part' ? { '--share': `${Math.round(share * 100)}%` } as CSSProperties : undefined} aria-hidden="true"><b>{n}</b>{is === 'done' ? <i><Icon name="check" /></i> : is === 'hurt' && <i>!</i>}</span>

/** Today at a glance, beside the language. Not a streak: the sheet may ask for rest days, and pain is a reason to stop. */
export function Today({ mine, done, lang }: { mine: Mine | null; done: string[]; lang: Lang }) {
  const now = Date.now(), w = words(lang), active = mine?.plan.exercises.filter((e) => !e.excluded) ?? []
  const left = active.filter((e) => !done.includes(keyOf(e))).length
  // What was finished today is known even when no sessions are kept.
  const held = byDay(bySheet(loadHistory().past, active)).get(dayOf(now)), times = timesOf(active), known = stateOfDay(held, times)
  // Without them, once is known and twice is not.
  const is = known ?? (active.length && !left && active.every((e) => times(e.name!) === 1) ? 'done' : left < active.length ? 'part' : null), part = left ? 1 - left / active.length : .5
  if (!active.length && !is) return null
  return (
    <button className="date" aria-label={`${w('Today')}: ${w(is ? NAMES[is] : 'Not done yet')}`} onClick={() => document.getElementById('calendar')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })}>
      <span className="leaf" aria-hidden="true"><b>{new Date(now).getDate()}</b></span>{is && <Round is={is} share={known ? shareOfDay(held, times) : part} />}
    </button>
  )
}

/** The days the user exercised, from the sessions kept on this phone. */
export function Calendar({ mine, lang, who, onDays, onKeep }: { mine: Mine | null; lang: Lang; who: Who; onDays: (days: number, from: number) => void; onKeep: () => void }) {
  const [{ on, past: all }, setKept] = useState(loadHistory)
  const [now, setNow] = useState(Date.now)
  // Left open overnight, yesterday must not still be today.
  useEffect(() => { const look = () => setNow((was) => (dayOf(was) === dayOf(Date.now()) ? was : Date.now())); document.addEventListener('visibilitychange', look); return () => document.removeEventListener('visibilitychange', look) }, [])
  const [month, setMonth] = useState(() => { const d = new Date(now); return { y: d.getFullYear(), m: d.getMonth() } })
  const [picked, setPicked] = useState<number | null>(null)
  const [longer, setLonger] = useState(false)
  const [sharing, setSharing] = useState<{ card: PlanCard; name: string } | null>(null)
  const [said, setSaid] = useState('')
  const w = words(lang)

  if (!all.length && !mine) return null
  const exercises = mine?.plan.exercises ?? [], times = timesOf(exercises), past = bySheet(all, exercises)
  const stateOf = (held?: typeof past) => stateOfDay(held, times), shareOf = (held?: typeof past) => shareOfDay(held, times)
  const days = byDay(past), own = past.filter((p) => !p.sample)
  const week = weekOf(now), shown = monthOf(month.y, month.m), blank = (7 - (shown.length % 7)) % 7
  const doneIn = (list: (Date | null)[], is: DayState) => list.filter((d) => d && stateOf(days.get(dayOf(+d))) === is).length
  const perWeek = shared(exercises, 'days_per_week'), perDay = shared(exercises, 'times_per_day')
  const today = (days.get(dayOf(now)) ?? []).filter((p) => !p.sample && whole(p)).length
  const first = own.length ? Math.min(...own.map((p) => p.at)) : null
  const here = new Date(now)
  // The days ahead end with the exercises.
  const span = mine && spanOf(mine), end = span && lastDay(span), latest = end && +end > now ? end : here, last = month.y === latest.getFullYear() && month.m === latest.getMonth()
  const ahead = (d: Date) => (dayOf(+d) === dayOf(now) || +d > now ? plannedOn(mine, d) : [])
  const oldest = new Date(Math.min(now, ...past.map((p) => p.at))), start = month.y === oldest.getFullYear() && month.m === oldest.getMonth()
  const turn = (by: number) => { const d = new Date(month.y, month.m + by, 1, 12); setMonth({ y: d.getFullYear(), m: d.getMonth() }); setPicked(null); setSaid('') }
  // Until a day is chosen, today is open, or else the nearest day that has something on it.
  const chosen = picked ?? +(shown.find((d) => d && dayOf(+d) === dayOf(now) && (days.has(dayOf(+d)) || ahead(d).length)) ?? shown.findLast((d) => d && days.has(dayOf(+d))) ?? shown.find((d) => d && ahead(d).length) ?? 0)
  const sessions = days.get(dayOf(chosen)) ?? [], state = stateOf(sessions), coming = sessions.some((p) => !p.sample) ? [] : ahead(new Date(chosen))

  const called = (name: string) => { const e = exercises.find((x) => x.name === name); return (e && agreedName(e, lang, mine!.figures)) ?? name }
  const picture = (e: Exercise) => { const move = mine!.figures.includes(e.id) ? moveFor(e) : null; return move && <img src={`/moves/${who}-${move.id}.webp`} className={move.side === 'left' ? 'flip' : ''} alt="" width="480" height="400" /> }

  /** From the first to the last day given, for one month or for all the days of the exercises. */
  const report = (title: string, when: string, from: Date, to: Date): PlanCard => {
    const inside = (d: Date | null) => !!d && +d >= +new Date(from.getFullYear(), from.getMonth(), from.getDate()) && +d <= +new Date(to.getFullYear(), to.getMonth(), to.getDate(), 23, 59)
    const sessions = own.filter((p) => inside(new Date(p.at))).sort((a, b) => a.at - b.at)
    const months: PlanCard['months'] = []
    for (let d = new Date(from.getFullYear(), from.getMonth(), 1, 12); d <= to; d = new Date(d.getFullYear(), d.getMonth() + 1, 1, 12)) months.push({ name: monthIn(d, lang), days: monthOf(d.getFullYear(), d.getMonth()).map((x) => {
      if (!x) return null
      const held = inside(x) ? days.get(dayOf(+x)) : undefined
      return { n: x.getDate(), is: stateOf(held), share: shareOf(held), planned: inside(x) && ahead(x).length > 0 }
    }) })
    const all = months.flatMap((m) => m.days)
    return {
      title, when, months, weekdays: weekdaysIn(lang),
      counts: (Object.keys(NAMES) as DayState[]).map((is) => ({ is, n: all.filter((d) => d?.is === is).length, name: w(NAMES[is]) })),
      pain: sessions.filter((p) => hurtIn(p).length).map((p) => `${dateIn(p.at, lang, 'day')}: ${w('Pain reported')}: ${[...new Set(hurtIn(p))].map(called).join(', ')}`),
      rows: tally(sessions).map((t) => { const e = exercises.filter((x) => x.name === t.name); return { name: called(t.name), amounts: e.length === 1 ? amounts(e[0]!, w, lang) : '', result: w('Finished in {n} of {m} sessions', { n: t.done, m: t.of }), share: t.done / t.of } }),
      // Sessions from before the first one kept are not known, and the report says so.
      foot: [first && +new Date(first) > +from && w('First session kept: {day}.', { day: dateIn(first, lang, 'day') }), w('A record of what the app guided and what the patient reported. Not a medical assessment.')].filter(Boolean).join(' '),
    }
  }
  const monthReport = () => report(w('My calendar'), monthIn(new Date(month.y, month.m, 1, 12), lang), new Date(month.y, month.m, 1, 12), new Date(month.y, month.m + 1, 0, 12))
  // Only the days so far when the exercises are still going on.
  const planReport = () => report(w('My exercises'), `${dateIn(span!.from, lang, 'day')} – ${dateIn(end!, lang, 'day')} · ${lasting(span!.days!, w)}`, new Date(span!.from), end!)
  const begun = span && own.some((p) => p.at >= +new Date(span.from).setHours(0, 0, 0, 0) && (!end || p.at <= +new Date(end).setHours(23, 59, 59)))
  const over = !!end && !!begun && (+here > +new Date(end).setHours(23, 59, 59) || (dayOf(+end) === dayOf(now) && stateOf(days.get(dayOf(now))) === 'done'))

  return (
    <section className="calendar" aria-labelledby="calendar">
      <h2 id="calendar">{w('My calendar')}</h2>
      {own.length > 0 && <p className="goal">{perWeek ? w('Days all done this week: {n} of {m}', { n: doneIn(week, 'done'), m: perWeek }) : w('Days all done this week: {n}', { n: doneIn(week, 'done') })}
        {perDay && perDay > 1 && <span>{w('Full sessions today: {n} of {m}', { n: today, m: perDay })}</span>}</p>}
      {over && (
        <div className="over">
          <p><b>{w('Your {n} days are over.', { n: span!.days! })}</b> {w('Show your physio how it went, and ask what comes next.')}</p>
          <button className="primary" onClick={() => setSharing({ card: planReport(), name: 'swasth-plan' })}>{w('Share with my physio')}</button>
        </div>
      )}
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
              const id = dayOf(+d), had = days.has(id), next = !days.get(id)?.some((p) => !p.sample) && ahead(d).length > 0, is = stateOf(days.get(id))
              return (
                <button key={i} className={`day ${is ?? (next ? 'next' : had ? 'sample' : '')}`} disabled={!had && !next} {...((had || next) && { 'aria-pressed': id === dayOf(chosen) })} {...(id === dayOf(now) && { 'aria-current': 'date' as const })}
                  aria-label={[dateIn(d, lang, 'day'), is ? w(NAMES[is]) : next ? w('Planned') : had && w('Sample')].filter(Boolean).join(': ')} onClick={() => setPicked(+d)}>
                  <Round n={d.getDate()} is={is} share={shareOf(days.get(id))} />
                </button>
              )
            })}
          </div>
          {(own.length > 0 || end) && <ul className="legend">{(Object.keys(NAMES) as DayState[]).map((s) => <li key={s}><Round is={s} />{w(NAMES[s])}</li>)}{end && <li className="next"><Round is={null} />{w('Planned')}</li>}</ul>}
        </div>
        <div className="beside">
          {sessions.length > 0 && !coming.length && <div><h3>{dateIn(chosen, lang, 'day')}</h3>{state && <p className={state}>{w(NAMES[state])}</p>}</div>}
          {coming.length > 0 && (
            <div className="held">
              <div><h3>{dateIn(chosen, lang, 'day')}</h3><p>{w(dayOf(chosen) === dayOf(now) ? 'Today' : 'Coming up')}</p></div>
              <ul>{coming.map((e) => <li key={e.id}>{picture(e)}<span><b>{agreedName(e, lang, mine!.figures) ?? e.name}</b><small>{amounts(e, w, lang)}</small><small>{[e.times_per_day && w(e.times_per_day === 1 ? 'Once a day' : '{n} times a day', { n: e.times_per_day })].filter(Boolean)}</small></span></li>)}</ul>
              {perWeek && perWeek < 7 && <p className="small">{w('Your sheet says {n} days a week, so some of these are rest days.', { n: perWeek })}</p>}
            </div>
          )}
          {!sessions.length && !coming.length && <p className="small">{w(past.length || end ? 'Choose a day to see what you did.' : 'Your first session will show up here.')}</p>}
          {sessions.map((p) => (
            <div key={p.at} className="held">
              <p>{dateIn(p.at, lang, 'time')}{p.sample && <span className="pill">{w('Sample')}</span>}</p>
              <ul>{p.rows.map((r, i) => {
                const e = exercises.find((x) => x.name === r.name)
                return <li key={i}>{e && picture(e)}<span><b>{(e && agreedName(e, lang, mine!.figures)) ?? r.name}</b><small className={r.outcome === 'stopped_pain' ? 'hurt' : ''}>{w(OUTCOME[r.outcome])}</small>{r.hurt && r.outcome !== 'stopped_pain' && <small className="hurt">{w('Pain reported')}</small>}</span></li>
              })}</ul>
            </div>
          ))}
        </div>
      </div>

      {/* Stays open once a number is chosen, or typing "10" would close it at the 1. */}
      {mine && span && (longer || !span.days ? <Length span={span} onDays={(days, from) => { setLonger(true); onDays(days, from) }} lang={lang} /> : (
        <p className="until"><span><b>{lasting(span.days, w)}</b> {w('Last day: {day}', { day: dateIn(end!, lang, 'day') })}</span><button className="link" onClick={() => setLonger(true)}>{w('Change')}</button></p>
      ))}
      <div className="under">
        <p className="small">{first && `${w('First session kept: {day}.', { day: dateIn(first, lang, 'day') })} `}{w(!on && !past.length ? 'See on which days you exercised. It is made from the sessions you keep.' : hasAccount() ? 'On this phone and in your account.' : 'Only on this phone. Nobody else can see them unless they use this phone.')}</p>
        <div className="row">
          {!on && <button className="link" onClick={() => { if (startKeeping()) { setKept(loadHistory()); onKeep() } else setSaid('This phone would not save it.') }}>{w('Keep my sessions on this phone')}</button>}
          {end && begun && !over && <button className="link" onClick={() => setSharing({ card: planReport(), name: 'swasth-plan' })}>{w('Share with my physio')}</button>}
          {shown.some((d) => d && stateOf(days.get(dayOf(+d)))) && <button className="link" onClick={() => setSharing({ card: monthReport(), name: `swasth-${month.y}-${String(month.m + 1).padStart(2, '0')}` })}>{w('Share this month')}</button>}
        </div>
      </div>
      {said && <p className="small" role="status">{w(said)}</p>}
      {sharing && <Report card={sharing.card} name={sharing.name} lang={lang} onClose={() => setSharing(null)} alt={[sharing.card.title, sharing.card.when, ...sharing.card.counts.map((k) => `${k.name}: ${k.n}`), ...sharing.card.pain, ...sharing.card.rows.map((x) => `${x.name}: ${x.result}`)].join('. ')} />}
    </section>
  )
}
