import { useRef, useEffect, useState, type ReactNode } from 'react'
import { cameraMove, counts } from '../shared/form.ts'
import { keyOf } from './done.ts'
import { HOLDS, moveFor, type Move } from '../shared/moves.ts'
import { confirmPlan, editField, emptyExercise, maxFor, planProblems } from '../shared/plan.ts'
import type { Exercise, Lang, Plan } from '../shared/types.ts'
import { Icon } from './Icon.tsx'
import { LIBRARY } from '../shared/library.ts'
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
export function Amounts({ days, done, loading, initial, withCamera, asked, onCamera, onSave, onDraft, lang, who, sarvam, onStart, onMore }: { days: ReactNode; /** Finished today. */ done: string[]; /** The words of a language just chosen have not come yet. */ loading: boolean; initial: Plan; withCamera: boolean; asked: boolean; onCamera: (on: boolean) => void; onSave: (p: Plan, camera: boolean) => void; onDraft: (p: Plan) => void; lang: Lang; who: Who; sarvam: boolean; onStart: (p: Plan, mic: boolean, camera: boolean, asked: boolean) => void; onMore: (p: Plan) => void }) {
  const [plan, setPlan] = useState(initial)
  useEffect(() => { onDraft(plan) }, [plan, onDraft])
  const w = words(lang)
  const [camera, setCamera] = useState(withCamera)
  /** Starting without an answer is not a no. The session then asks. */
  const answered = useRef(asked)
  /** Exercises whose sheet has a hold, though the guides have none. */
  const [withHold, setWithHold] = useState<string[]>([])
  const watched = 'mediaDevices' in navigator ? plan.exercises.filter((e) => cameraMove(e)) : []
  const set = (id: string, f: Parameters<typeof editField>[1], v: Parameters<typeof editField>[2]) => setPlan((p) => ({ ...p, exercises: p.exercises.map((e) => (e.id === id ? editField(e, f, v) : e)) }))
  // Without a side there is no figure to show, and we never guess it.
  const without = plan.exercises.filter((e) => sidesFor(e).length > 1 && !e.side)
  /** Exercises whose sheet gives no number. The user has said so, because an empty box can also be one that was missed. */
  const [silent, setSilent] = useState<string[]>([])
  const bare = plan.exercises.filter((e) => !e.repetitions && !e.duration_seconds && !e.hold_seconds && !silent.includes(e.id))
  const problem = planProblems(plan)[0]
  /** The first box that still needs an answer, from the top of the page. */
  const missing = plan.exercises.find((e) => without.includes(e) || bare.includes(e))
  const blocked = loading || !!problem || !!missing
  const show = (id: string) => { const box = document.getElementById(`${id}-name`)?.closest('section')?.querySelector<HTMLElement>('.needed'); box?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); box?.querySelector<HTMLElement>('button:not(:disabled)')?.focus({ preventScroll: true }) }
  const titled = (e: Exercise) => w(LIBRARY.find((m) => m.name === e.name)?.name ?? '') || e.name!
  const go = (mic: boolean) => onStart(confirmPlan(plan, Date.now()), mic, camera && watched.length > 0, answered.current)
  return (
    <main className="amounts">
      <h1>{w('How much of each?')}</h1>
      <p className="lead">{w('Copy the amounts from your sheet. Leave empty what it does not say.')}</p>
      {plan.exercises.map((e) => {
        const drawn = LIBRARY.find((m) => m.name === e.name)
        const name = drawn ? w(drawn.name) : e.name ?? ''
        const sides = sidesFor(e)
        const usual = drawn ? HOLDS[drawn.id] : null, noHold = usual === 'none' && e.hold_seconds === null && !withHold.includes(e.id)
        return (
          <section key={e.id} className={`card ${without.includes(e) || bare.includes(e) ? '' : 'filled'}`} aria-labelledby={`${e.id}-name`}>
            <div className="title"><h2 id={`${e.id}-name`}>{!without.includes(e) && !bare.includes(e) && <Icon name="check" />}{name}{drawn && counts(drawn.id) && <small className="counts"><Icon name="camera" />{w('Camera can count')}</small>}{done.includes(keyOf(e)) && <small className="today">{w('Done today')}</small>}</h2>{drawn && <img className={`movepic ${e.side === 'left' ? 'flip' : ''}`} src={`/moves/${who}-${drawn.id}.webp`} alt="" width="480" height="400" />}</div>
            {sides.length > 1 && (
              <div role="group" aria-label={`${w('Side')}: ${name}`} className={`pick ${e.side ? '' : 'needed'}`}>
                {sides.map(([side, label]) => <button key={side} aria-pressed={e.side === side} onClick={() => { set(e.id, 'side', e.side === side ? null : side); if (e.side === null) requestAnimationFrame(() => { const next = document.querySelector('main.amounts .needed'); next?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }) }}>{w(label)}</button>)}
              </div>
            )}
            {sides.length > 1 && !e.side && <p className="small missed">{w('Which side did your physio say?')}</p>}
            <div className="steppers">
              {AMOUNTS.filter(([f]) => f !== 'hold_seconds' || !noHold).map(([f, label]) => (
                <div key={f} className={`stepper ${f === 'repetitions' && bare.includes(e) ? 'needed' : ''}`}>
                  <label htmlFor={`${e.id}-${f}`}>{w(label)}</label>
                  <button aria-label={`${w('One less')}: ${w(label)}`} disabled={!e[f]} onClick={() => set(e.id, f, e[f]! > 1 ? e[f]! - 1 : null)}><b aria-hidden="true">−</b></button>
                  <input id={`${e.id}-${f}`} type="number" inputMode="numeric" min={1} max={maxFor(f)} step={1} placeholder="–" value={e[f] ?? ''} onChange={(ev) => set(e.id, f, ev.target.value.trim() === '' ? null : Number(ev.target.value))} />
                  <button aria-label={`${w('One more')}: ${w(label)}`} disabled={(e[f] ?? 0) >= maxFor(f)} onClick={() => set(e.id, f, (e[f] ?? 0) + 1)}><b aria-hidden="true">+</b></button>
                </div>
              ))}
            </div>
            {bare.includes(e) && <p className="small missed">{w('How many times does your sheet say?')} <button className="link" onClick={() => setSilent((x) => [...x, e.id])}>{w('My sheet does not say')}</button></p>}
            {noHold ? <button className="link" onClick={() => setWithHold((x) => [...x, e.id])}>{w('My sheet has a hold')}</button>
            : usual && usual !== 'none' && <p className="small">{w('Often held for {n} seconds. Follow your own sheet.', { n: usual })}</p>}
            {plan.exercises.length > 1 && <button className="link remove" aria-label={`${w('Remove')}: ${name}`} onClick={() => setPlan((p) => ({ ...p, exercises: p.exercises.filter((x) => x.id !== e.id) }))}><Icon name="close" />{w('Remove')}</button>}
          </section>
        )
      })}
      {watched.length > 0 && (
        <section className="who">
          <h2 id="follow">{w('Should the camera follow your form?')}</h2>
          <div className="yesno" role="group" aria-labelledby="follow">
            <button aria-pressed={camera} onClick={() => { answered.current = true; onCamera(true); setCamera(true) }}>{w('Yes, use camera')}</button>
            <button aria-pressed={!camera} onClick={() => { answered.current = true; onCamera(false); setCamera(false) }}>{w('No camera')}</button>
          </div>
          <p className="small">{w('Swasth can count and give simple tips, but it cannot fully check your form. Your video stays on your phone.')}</p>
        </section>
      )}
      {days}
      <button className="link" onClick={() => onMore(plan)}>{w('Add rest, warnings or other details')}</button>
      <div className="dock">
        {problem && <p role="status">{w(problem)}</p>}
        {missing && !problem ? <button className="primary" onClick={() => show(missing.id)}>{w(without.includes(missing) ? 'Choose the side for {x}.' : 'Fill in how many times for {x}.', { x: titled(missing) })}</button>
        : <button className="primary" disabled={blocked} onClick={() => go(sarvam)}>{w(sarvam ? 'Turn on microphone and start' : 'Start with buttons')}</button>}
        <div className="row">
          {sarvam && <button className="link" disabled={blocked} onClick={() => go(false)}>{w('Start without microphone')}</button>}
          <button className="link" disabled={blocked} onClick={() => onSave(confirmPlan(plan, Date.now()), camera && watched.length > 0)}>{w('Save for later')}</button>
        </div>
      </div>
    </main>
  )
}
