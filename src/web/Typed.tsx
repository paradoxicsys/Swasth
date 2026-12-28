import { useEffect, useRef, useState } from 'react'
import { confirmPlan, emptyExercise, planProblems } from '../shared/plan.ts'
import { FIELDS, type Exercise, type FieldName, type Lang, type Plan } from '../shared/types.ts'
import { Field, LABEL } from './Confirm.tsx'
import { Icon } from './Icon.tsx'
import { LIBRARY, ownName } from '../shared/library.ts'
import { MovePicture } from './Library.tsx'
import { amounts, schedule } from './Mine.tsx'
import type { Who } from './person.ts'
import { words } from './words.ts'

const FIRST: FieldName[] = ['name', 'side', 'repetitions', 'sets'], NEXT: FieldName[] = ['hold_seconds', 'rest_seconds', 'instruction_text']
const blank = (e: Exercise) => FIELDS.every((f) => e[f] === null)

/** Typing in a sheet. Every exercise stays in sight, so any of them can be opened, changed or removed at any time. */
export function Typed({ initial, onDraft, lang, who, onConfirm }: { initial: Plan; onDraft: (p: Plan) => void; lang: Lang; who: Who; onConfirm: (p: Plan) => void }) {
  const w = words(lang)
  const [list, setList] = useState(() => { const kept = initial.exercises.filter((e) => !e.excluded); return kept.length ? kept : [emptyExercise('ex1')] })
  const [open, setOpen] = useState<string | null>(() => list.find((e) => !e.name)?.id ?? (list.length === 1 ? list[0]!.id : null))
  const [extra, setExtra] = useState<FieldName[]>([])
  const [removed, setRemoved] = useState<{ e: Exercise; at: number } | null>(null)
  const [nameless, setNameless] = useState(false)
  const box = useRef<HTMLElement>(null)
  useEffect(() => { onDraft({ ...initial, exercises: list }) }, [list, initial, onDraft])

  // An exercise nobody typed anything into is not part of the plan.
  const real = list.filter((e) => !blank(e))
  const plan = { ...initial, exercises: real }
  const problems = real.length ? planProblems(plan) : []
  const focusName = () => box.current?.querySelector<HTMLInputElement>('input')?.focus()
  /** Closes the open one. If it has details but no name, it stays open and asks for the name. */
  const close = (next: Exercise[] = list) => {
    const e = next.find((x) => x.id === open)
    if (e && !blank(e) && !e.name) { setNameless(true); focusName(); return null }
    setNameless(false); setExtra([])
    return next.filter((x) => !blank(x))
  }
  const show = (id: string) => { const l = close(); if (l) { setList(l); setOpen(id); setRemoved(null) } }
  const done = () => { const l = close(); if (l?.length) { setList(l); setOpen(null) } else if (l) { setNameless(true); focusName() } }
  const add = () => {
    const now = list.find((e) => e.id === open)
    if (now && !now.name) { setNameless(true); return focusName() }
    const e = emptyExercise(`ex${Date.now()}`)
    setList([...list.filter((x) => !blank(x)), e]); setOpen(e.id); setExtra([]); setNameless(false); setRemoved(null)
  }
  const remove = (e: Exercise) => {
    const left = list.filter((x) => x.id !== e.id)
    setRemoved(blank(e) ? null : { e, at: list.indexOf(e) })
    if (e.id === open) { setExtra([]); setNameless(false) }
    const next = left.length ? left : [emptyExercise(`ex${Date.now()}`)]
    setList(next)
    if (e.id === open || !left.length) setOpen(left.length ? null : next[0]!.id)
  }
  const undo = () => { if (removed) { const l = list.filter((x) => !blank(x)); l.splice(removed.at, 0, removed.e); setList(l); setRemoved(null); setOpen((o) => (l.some((x) => x.id === o) ? o : null)) } }
  useEffect(() => { if (open && list.length > 1) { box.current?.scrollIntoView({ block: 'nearest' }); focusName() } }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const nameOf = (e: Exercise, i: number) => ownName(e, lang) ?? e.name ?? w('Exercise {n}', { n: i + 1 })
  return (
    <main className="confirm typed">
      <h1>{w('Type in your sheet')}</h1>
      <p className="lead">{w('Copy only what your physio wrote. Leave anything else empty.')}</p>
      <datalist id="known">{LIBRARY.map((m) => <option key={m.id} value={m.name} label={w(m.name)} />)}</datalist>
      <ol>
        {list.map((e, i) => {
          if (e.id !== open) {
            return (
              <li key={e.id} className="card line">
                <button className="see" onClick={() => show(e.id)} aria-label={`${w('Change this')}: ${nameOf(e, i)}`}>
                  <MovePicture e={e} who={who} /><span><b>{nameOf(e, i)}</b><small>{amounts(e, w, lang)}</small>{schedule(e, w) && <small>{schedule(e, w)}</small>}</span><Icon name="pen" />
                </button>
                <button className="off" aria-label={`${w('Remove')}: ${nameOf(e, i)}`} onClick={() => remove(e)}><Icon name="close" /></button>
              </li>
            )
          }
          const shown = FIELDS.filter((f) => FIRST.includes(f) || extra.includes(f) || e[f] !== null)
          const rest = FIELDS.filter((f) => !shown.includes(f))
          return (
            <li key={e.id}>
              <section ref={box} className="card" aria-label={nameOf(e, i)}>
                <div className="title"><div><h2>{w('Exercise {n}', { n: i + 1 })}</h2></div><MovePicture e={e} who={who} /></div>
                {shown.map((f) => <Field key={f} e={e} f={f} manual w={w} change={(fn) => { setNameless(false); setList((l) => l.map((x) => (x.id === e.id ? fn(x) : x))) }} />)}
                {nameless && <p className="notice bad" role="alert">{w('Write the name of the exercise first.')}</p>}
                {rest.length > 0 && !extra.length && <button className="add" onClick={() => setExtra(NEXT)}><Icon name="plus" />{w('Add hold, rest, warnings or notes')}</button>}
                {rest.length > 0 && extra.length > 0 && <div className="missing"><p>{w('Add if your sheet says it:')}</p>{rest.map((f) => <button key={f} className="chip" onClick={() => setExtra((x) => [...x, f])}>{w(LABEL[f].replace(' (seconds)', ''))}</button>)}</div>}
                {(list.length > 1 || !blank(e)) && <div className="yesno"><button className="remove" onClick={() => remove(e)}>{w('Remove')}</button><button className="ok" onClick={done}>{w('Done')}</button></div>}
              </section>
            </li>
          )
        })}
      </ol>
      {removed && <p className="notice undo" role="status">{w('Removed: {x}', { x: ownName(removed.e, lang) ?? removed.e.name ?? '' })}<button className="link" onClick={undo}>{w('Undo')}</button></p>}
      {real.length > 0 && <button className="add" onClick={add}><Icon name="plus" />{w('Add another exercise')}</button>}
      <div className="dock">
        {problems.length > 0 && <p role="status">{w(problems[0]!)}</p>}
        <button className="primary" disabled={!real.length || problems.length > 0} onClick={() => onConfirm(confirmPlan(plan, Date.now()))}>{real.length ? w('Continue with {n}', { n: real.length }) : w('Continue')}</button>
      </div>
    </main>
  )
}
