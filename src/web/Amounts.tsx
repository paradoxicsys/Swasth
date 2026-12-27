import { useState } from 'react'
import { moveFor, type Move } from '../shared/moves.ts'
import { confirmPlan, editField, emptyExercise, maxFor, planProblems } from '../shared/plan.ts'
import type { Exercise, Lang, Plan } from '../shared/types.ts'
import { LIBRARY } from './Library.tsx'
import type { Who } from './person.ts'
import { words } from './words.ts'

const SIDES: [Move['side'], string][] = [['left', 'Left'], ['right', 'Right'], ['both', 'Both']]
const AMOUNTS = [['repetitions', 'Repetitions'], ['sets', 'Sets'], ['hold_seconds', 'Hold (seconds)']] as const

/** The sides we have drawn. Empty when the exercise works both sides at once and there is nothing to ask. */
export const sidesFor = (e: Exercise) => (moveFor({ ...e, side: null }) ? [] : SIDES.filter(([side]) => moveFor({ ...e, side })))

export function pickedPlan(names: string[]): Plan {
  return {
    source: 'manual', confirmed_at: null,
    exercises: names.map((name, i) => {
      const e = editField(emptyExercise(`ex${i + 1}`), 'name', name)
      const sides = sidesFor(e)
      return sides.length === 1 ? editField(e, 'side', sides[0]![0]) : e
    }),
  }
}

/** For exercises picked by their picture: only the amounts are left to copy, so they all fit on one page. */
export function Amounts({ initial, lang, who, sarvam, onStart, onMore }: { initial: Plan; lang: Lang; who: Who; sarvam: boolean; onStart: (p: Plan, mic: boolean) => void; onMore: (p: Plan) => void }) {
  const [plan, setPlan] = useState(initial)
  const w = words(lang)
  const set = (id: string, f: Parameters<typeof editField>[1], v: Parameters<typeof editField>[2]) => setPlan((p) => ({ ...p, exercises: p.exercises.map((e) => (e.id === id ? editField(e, f, v) : e)) }))
  const problem = planProblems(plan)[0]
  const go = (mic: boolean) => onStart(confirmPlan(plan, Date.now()), mic)
  return (
    <main className="amounts">
      <h1>{w('How much of each?')}</h1>
      <p className="lead">{w('Copy the amounts from your sheet. Leave empty what it does not say.')}</p>
      {plan.exercises.map((e) => {
        const drawn = LIBRARY.find((m) => m.name === e.name)!
        const sides = sidesFor(e)
        return (
          <section key={e.id} className="card" aria-labelledby={`${e.id}-name`}>
            <div className="title"><h2 id={`${e.id}-name`}>{w(drawn.name)}</h2><img className={`movepic ${e.side === 'left' ? 'flip' : ''}`} src={`/moves/${who}-${drawn.id}.webp`} alt="" width="480" height="400" /></div>
            {sides.length > 1 && (
              <div role="group" aria-label={`${w('Side')}: ${w(drawn.name)}`} className="pick">
                {sides.map(([side, label]) => <button key={side} aria-pressed={e.side === side} onClick={() => set(e.id, 'side', e.side === side ? null : side)}>{w(label)}</button>)}
              </div>
            )}
            {sides.length > 1 && !e.side && <p className="small">{w('Choose the side, or you will see words and no figure.')}</p>}
            <div className="three">
              {AMOUNTS.map(([f, label]) => (
                <label key={f}>{w(label)}<input type="number" inputMode="numeric" min={1} max={maxFor(f)} step={1} value={e[f] ?? ''} onChange={(ev) => set(e.id, f, ev.target.value.trim() === '' ? null : Number(ev.target.value))} /></label>
              ))}
            </div>
          </section>
        )
      })}
      <button className="link" onClick={() => onMore(plan)}>{w('Add rest, warnings or other details')}</button>
      <div className="dock">
        {problem && <p role="status">{w(problem)}</p>}
        <button className="primary" disabled={!!problem} onClick={() => go(sarvam)}>{w(sarvam ? 'Turn on microphone and start' : 'Start with buttons')}</button>
        {sarvam && <div className="row"><button className="link" disabled={!!problem} onClick={() => go(false)}>{w('Start without microphone')}</button></div>}
      </div>
    </main>
  )
}
