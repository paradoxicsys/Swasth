import { useLayoutEffect, useRef, useState } from 'react'
import type { Lang } from '../shared/types.ts'
import { MAX_DAYS } from '../shared/saved.ts'
import { beginning, lastDay, type Span } from './days.ts'
import { loadHistory, undecided } from './history.ts'
import { lasting } from './Mine.tsx'
import { dateIn, words } from './words.ts'

const USUAL = [7, 14, 28, 42]
/** How long to do the exercises. Only the number is asked, and the last day is worked out. Filled in when the sheet says it, never guessed. */
export function Length({ span, onDays, lang }: { span: Span; onDays: (days: number, from: number) => void; lang: Lang }) {
  const [days, setDays] = useState(span.days)
  // Settled once, so that typing "10" does not end the days at the 1 and begin them again at the 0.
  const [from] = useState(() => beginning(span)), [chose, setChose] = useState(false)
  const w = words(lang)
  // The first choice fills the day above with exercises. What is under the finger stays where it was.
  const box = useRef<HTMLElement>(null), was = useRef<number | null>(null), saved = useRef(span.days)
  useLayoutEffect(() => { if (was.current !== null) scrollBy({ top: box.current!.getBoundingClientRect().top - was.current, behavior: 'instant' }); was.current = null })
  const set = (n: number) => { if (Number.isInteger(n) && n >= 1 && n <= MAX_DAYS) { was.current = box.current!.getBoundingClientRect().top; saved.current = n; setDays(n); setChose(true); onDays(n, from) } }
  return (
    <section className="length" ref={box}>
      <h2 id="length">{w('For how many days')}</h2>
      <div className="usual" role="group" aria-labelledby="length">{USUAL.map((n) => <button key={n} aria-pressed={days === n} onClick={() => set(n)}>{lasting(n, w)}</button>)}</div>
      <div className="stepper">
        <label htmlFor="days">{w('Days')}</label>
        <button aria-label={`${w('One less')}: ${w('Days')}`} disabled={!days || days < 2} onClick={() => set(days! - 1)}><b aria-hidden="true">−</b></button>
        <input id="days" type="number" inputMode="numeric" min={1} max={MAX_DAYS} step={1} placeholder="–" value={days ?? ''} onChange={(e) => (e.target.value ? set(Number(e.target.value)) : setDays(null))} onBlur={() => { if (days === null) setDays(saved.current) }} />
        <button aria-label={`${w('One more')}: ${w('Days')}`} disabled={(days ?? 0) >= MAX_DAYS} onClick={() => set((days ?? 0) + 1)}><b aria-hidden="true">+</b></button>
      </div>
      <p className="small" role="status">{days ? w('Last day: {day}', { day: dateIn(lastDay({ from: chose ? from : span.from, days })!, lang, 'day') }) : w('Choose this to see the days ahead in your calendar.')}</p>
      {!!days && (loadHistory().on || (chose && undecided())) && <p className="small">{w('Your past sessions are then kept on this phone for the calendar. You can turn this off after a session.')}</p>}
    </section>
  )
}
