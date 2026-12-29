import { useState } from 'react'
import { agreedName } from '../shared/library.ts'
import { moveFor } from '../shared/moves.ts'
import type { Mine } from '../shared/saved.ts'
import type { Exercise, Lang } from '../shared/types.ts'
import type { Who } from './person.ts'
import { keyOf } from './done.ts'
import { Icon } from './Icon.tsx'
import { dateIn, inOwnWords, words } from './words.ts'

type Words = ReturnType<typeof words>
const SIDE = { left: 'Left', right: 'Right', both: 'Both' }
/** The amounts exactly as they were confirmed, for example "Right · 10 times · 2 sets · Hold 5 s". */
export const amounts = (e: Exercise, w: Words, lang: Lang) => { const s = !inOwnWords(lang) ? 's' : lang === 'hi-IN' ? 'से' : w('seconds'); return [
  e.side && w(SIDE[e.side]),
  e.repetitions && w('{n} times', { n: e.repetitions }),
  e.duration_seconds && `${e.duration_seconds} ${s}`,
  e.sets && w(e.sets === 1 ? '1 set' : '{n} sets', { n: e.sets }),
  e.hold_seconds && `${w('Hold')} ${e.hold_seconds} ${s}`,
].filter(Boolean).join(' · ') }

/** How often and for how long, for example "2 times a day · For 6 weeks". Empty when the sheet does not say. */
export const schedule = (e: Exercise, w: Words) => [
  e.times_per_day ? w(e.times_per_day === 1 ? 'Once a day' : '{n} times a day', { n: e.times_per_day }) : e.days_per_week === 7 && w('Every day'),
  e.days_per_week && e.days_per_week < 7 && w(e.days_per_week === 1 ? 'Once a week' : '{n} days a week', { n: e.days_per_week }),
  e.for_days && lasting(e.for_days, w),
].filter(Boolean).join(' · ')
export const lasting = (days: number, w: Words) => (days === 7 ? w('For 1 week') : days % 7 ? w('For {n} days', { n: days }) : w('For {n} weeks', { n: days / 7 }))

/** The short version and the sheet's own words, because the words can say more than the numbers. */
export const Schedule = ({ e, w }: { e: Exercise; w: Words }) => <>{schedule(e, w) && <small>{schedule(e, w)}</small>}{e.frequency_text && <small lang="und">{e.frequency_text}</small>}</>

/** The exercises from last time, ready to start with one tap. */
export function MineCard({ done, mine, unsaved, ready, sarvam, lang, who, onStart, onChange, onRemove }: { done: string[]; mine: Mine; unsaved: boolean; ready: boolean; sarvam: boolean; lang: Lang; who: Who; onStart: () => void; onChange: () => void; onRemove: () => void }) {
  const [sure, setSure] = useState(false)
  const w = words(lang)
  const active = mine.plan.exercises.filter((e) => !e.excluded)
  const all = active.every((e) => done.includes(keyOf(e)))
  const day = dateIn(mine.plan.confirmed_at!, lang, 'day')
  return (
    <section className="mine" aria-labelledby="mine">
      <h1 id="mine">{w('Your exercises')}</h1>
      <p className="small">{w('You checked these on {day}.', { day })}</p>
      <ul>
        {active.map((e) => {
          const move = mine.figures.includes(e.id) ? moveFor(e) : null
          return (
            <li key={e.id} className={done.includes(keyOf(e)) ? 'finished' : ''}>
              {move && <img className={`movepic ${move.side === 'left' ? 'flip' : ''}`} src={`/moves/${who}-${move.id}.webp`} alt="" width="480" height="400" />}
              <span><b>{agreedName(e, lang, mine.figures) ?? e.name}</b><small>{amounts(e, w, lang)}</small><Schedule e={e} w={w} />{done.includes(keyOf(e)) && <small className="today"><Icon name="check" />{w('Done today')}</small>}</span>
            </li>
          )
        })}
      </ul>
      {unsaved && <p className="notice bad" role="alert">{w('This phone would not save it.')}</p>}
      {all && <p className="alldone" role="status"><Icon name="check" />{w('All done for today')}</p>}
      <button className={all ? '' : 'primary'} disabled={!ready} onClick={onStart}>{w(all ? 'Do them again' : 'Start my exercises')}</button>
      {mine.mic && sarvam && <p className="small">{w('Starts with the microphone, as you did last time.')}</p>}
      {sure ? (
        <div className="sure" role="group" aria-label={w('Remove these exercises from this phone?')}>
          <p>{w('Remove these exercises from this phone?')}</p>
          <div className="yesno"><button onClick={() => setSure(false)}>{w('Keep them')}</button><button className="danger" onClick={onRemove}>{w('Yes, remove')}</button></div>
        </div>
      ) : (
        <div className="row"><button className="link" onClick={onChange}>{w('Change')}</button><button className="link remove" onClick={() => setSure(true)}>{w('Remove')}</button></div>
      )}
    </section>
  )
}
