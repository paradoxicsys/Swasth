import { useEffect, useRef, useState } from 'react'
import { acceptAll, confirmPlan, editField, emptyExercise, isNumberField, maxFor, planProblems } from '../shared/plan.ts'
import { FIELDS, SCHEDULE_FIELDS, type Exercise, type FieldName, type Lang, type Plan } from '../shared/types.ts'
import { Icon } from './Icon.tsx'
import { ownName } from '../shared/library.ts'
import { MovePicture } from './Library.tsx'
import { lasting, schedule } from './Mine.tsx'
import type { Who } from './person.ts'
import { words, type Words } from './words.ts'

export const LABEL: Record<FieldName, string> = {
  name: 'Exercise', instruction_text: 'How to do it', side: 'Side', repetitions: 'Repetitions', duration_seconds: 'Keep going for (seconds)',
  hold_seconds: 'Hold (seconds)', sets: 'Sets', rest_seconds: 'Rest between sets (seconds)', times_per_day: 'Times a day', days_per_week: 'Days a week', for_days: 'For how many days', frequency_text: 'How often (as written)', precautions_text: 'Warning on the sheet',
}

/** Shown large, because these are what the app counts. */
const COUNTS: [FieldName, string][] = [['repetitions', 'times'], ['duration_seconds', 'seconds'], ['hold_seconds', 'sec hold'], ['sets', 'sets'], ['rest_seconds', 'sec rest']]
const SIDE = { left: 'Left', right: 'Right', both: 'Both' }

/** One exercise at a time, so nobody confirms three with a single glance. */
export function Confirm({ initial, index, onDraft, onAt, image, lang, who, onConfirm }: { initial: Plan; index: number; onDraft: (p: Plan) => void; onAt: (index: number) => void; image: string | null; lang: Lang; who: Who; onConfirm: (p: Plan) => void }) {
  const [plan, setPlan] = useState(initial)
  const at = Math.min(index, plan.exercises.length - 1)
  useEffect(() => { onDraft(plan) }, [plan, onDraft])
  // How many exercises the user has compared with the paper. A missing one looks like a complete plan.
  const [counted, setCounted] = useState<number | null>(null)
  const w = words(lang)
  const all = plan.exercises.length
  const e = plan.exercises[at]!
  // The numbers can be opened in any order, so the last one is whichever is still left to look at.
  const next = [...plan.exercises.slice(at + 1), ...plan.exercises.slice(0, at)].find((x) => !x.checked && !x.excluded)
  const last = !next
  const manual = plan.source === 'manual'
  const change = (fn: (e: Exercise) => Exercise) => setPlan((p) => ({ ...p, exercises: p.exercises.map((x) => (x.id === e.id ? fn(x) : x)) }))
  // Leaving out every exercise is only a problem once there are no more to look at.
  const agreed: Plan = { ...plan, exercises: plan.exercises.map((x) => (x.id === e.id && !x.excluded ? acceptAll(x) : x)) }
  const problems = last ? planProblems(agreed) : e.excluded ? [] : planProblems({ ...plan, exercises: [acceptAll(e)] }, at)

  const ask = last && plan.source === 'document'
  const uncounted = ask && counted !== all
  const add = () => { const now = e.needs_confirmation ? plan : agreed; onDraft({ ...now, exercises: [...now.exercises, emptyExercise(`ex${Date.now()}`)] }); onAt(all) }
  const agree = () => {
    if (last) return onConfirm(confirmPlan(agreed, Date.now()))
    onDraft(agreed); onAt(plan.exercises.indexOf(next))
  }

  return (
    <main className="confirm">
      <h1>{w(manual ? 'Type in your sheet' : 'Check this against your sheet')}</h1>
      {at === 0 && <p className="lead">{w(manual ? 'Copy only what your physio wrote. Leave anything else empty.' : 'Only what you confirm here will be spoken. Highlighted details need your check.')}</p>}
      {at === 0 && plan.source === 'sample' && <p className="notice">{w('Sample sheet, already typed in. This is not a live reading and not a treatment plan.')}</p>}
      {!image && plan.source === 'document' && <p className="notice">{w('The photo is not kept after a reload. Compare with the paper.')}</p>}
      {image && (
        <details className="sheet" open={plan.source === 'document'}>
          <summary>{w('Show the sheet')}</summary>
          <a href={image} target="_blank" rel="noreferrer"><img src={image} alt={w('Your exercise sheet')} /></a>
        </details>
      )}
      {all > 1 && (
        <div className="which">
          <p>{w('Exercise {n} of {m}', { n: at + 1, m: all })}</p>
          <span>{plan.exercises.map((x, i) => <button key={x.id} className={x.excluded ? 'out' : x.checked ? 'done' : ''} aria-current={i === at || undefined} aria-label={`${w('Exercise {n}', { n: i + 1 })}${x.checked && !x.excluded ? `, ${w('You checked this')}` : ''}`} onClick={() => i !== at && onAt(i)}>{i + 1}{x.checked && !x.excluded && <Icon name="check" />}</button>)}</span>
        </div>
      )}

      <Card key={e.id} e={e} n={at + 1} manual={manual || (e.source_text === null && e.confidence === null)} live={plan.source === 'document'} lang={lang} who={who} w={w} change={change} />

      {last && !ask && <button className="add" onClick={add}>{w('Add an exercise')}</button>}
      {ask && (
        <section className="card howmany">
          <h2 id="howmany">{w('We have {n} here. Does your sheet have more?', { n: all })}</h2>
          <p className="small">{w('Count the exercises on the paper. The app can miss one, above all in handwriting.')}</p>
          <div className="yesno" role="group" aria-labelledby="howmany">
            <button aria-pressed={counted === all} onClick={() => setCounted(all)}>{w('No, that is all')}</button>
            <button onClick={add}>{w('Yes, add one')}</button>
          </div>
        </section>
      )}

      <div className="dock">
        {!problems.length && uncounted && <p role="status">{w('Compare the number of exercises with your sheet.')}</p>}
        {problems.length > 0 && <p role="status">{w(problems[0]!)}{problems.length > 1 && ` ${w('{n} more to fix.', { n: problems.length - 1 })}`}</p>}
        <div className="pair">
          {at > 0 && <button onClick={() => onAt(at - 1)}>{w('Previous')}</button>}
          <button className="primary" disabled={problems.length > 0 || uncounted} onClick={agree}>{w(e.excluded && !last ? 'Next' : 'This matches my sheet')}</button>
        </div>
      </div>
    </main>
  )
}

function Card({ e, n, manual, live, lang, who, w, change }: { e: Exercise; n: number; manual: boolean; live: boolean; lang: Lang; who: Who; w: Words; change: (fn: (e: Exercise) => Exercise) => void }) {
  const [opened, setOpened] = useState<FieldName[]>(manual ? ['name', 'side', 'repetitions', 'sets'] : ['name'])
  // The rest waits behind one button, so typing starts with four boxes and not eleven.
  const [more, setMore] = useState(!manual)
  const [editing, setEditing] = useState(manual || !e.name)
  // Shown like the rest, but highlighted. "This matches my sheet" accepts them, "Edit details" changes them.
  const doubtful = FIELDS.filter((f) => e.fields[f].status === 'uncertain')
  const mark = (f: FieldName) => (doubtful.includes(f) ? 'unsure' : '')
  const shown = FIELDS.filter((f) => e[f] !== null || e.fields[f].status === 'uncertain' || opened.includes(f))
  const missing = FIELDS.filter((f) => !shown.includes(f))
  const has = (f: FieldName) => e[f] !== null
  const counts = COUNTS.filter(([f]) => has(f))
  const title = w('Exercise {n}', { n })
  const often = schedule({ ...e, ...Object.fromEntries(SCHEDULE_FIELDS.filter((f) => !has(f)).map((f) => [f, null])) }, w)
  const hindi = has('name') ? ownName(e, lang) : null
  const said = has('instruction_text') && e.spoken[lang] && e.spoken[lang] !== e.instruction_text ? e.spoken[lang] : null
  if (e.excluded) {
    return (
      <section className="card out">
        <p><b>{e.name ?? title}</b>{w(' is left out of this session.')}</p>
        <button className="link" onClick={() => change((x) => ({ ...x, excluded: false }))}>{w('Put it back')}</button>
      </section>
    )
  }
  return (
    <section className="card" aria-label={e.name ?? title}>
      {!editing && (
        <>
          <div className="title"><div><h2 className={mark('name')}>{hindi ?? (has('name') ? e.name : title)}{hindi && <small lang="und">{e.name}</small>}</h2>{has('side') && <span className={`pill ${mark('side')}`}>{w(SIDE[e.side!])}</span>}</div>{!doubtful.includes('name') && !doubtful.includes('side') && <MovePicture e={e} who={who} />}</div>
          {said && <p lang={lang}>{said}</p>}
          {has('instruction_text') && <p className={`${said ? 'small' : ''} ${mark('instruction_text')}`} lang="und">{e.instruction_text}</p>}
          {counts.length > 0 && <dl className="counts">{counts.map(([f, unit]) => <div key={f} className={mark(f)}><dt>{w(unit)}</dt><dd>{e[f]}</dd></div>)}</dl>}
          {often && <p className={`often ${SCHEDULE_FIELDS.some(mark) || mark('frequency_text') ? 'unsure' : ''}`}><span>{w('How often')}</span><b>{often}</b>{has('frequency_text') && e.frequency_text!.trim().toLowerCase() !== often.toLowerCase() && <small lang="und">{e.frequency_text}</small>}</p>}
          {has('frequency_text') && !often && <p className={`small ${mark('frequency_text')}`}>{w('How often')}: {e.frequency_text}</p>}
          {has('precautions_text') && <p className="warn">{e.precautions_text}</p>}
          {doubtful.length > 0 && <ul className="tocheck">{doubtful.map((f) => <li key={f}><b>{w(LABEL[f])}</b> {w(e.fields[f].reason ?? 'Please check')}</li>)}</ul>}
        </>
      )}
      {e.source_text && (
        <details className="words-of-sheet" open={live || doubtful.length > 0}>
          <summary>{w('Exact words on your sheet')}</summary>
          <blockquote>{e.source_text}</blockquote>
        </details>
      )}
      {editing && shown.map((f) => <Field key={f} e={e} f={f} manual={manual} w={w} change={change} />)}
      {!editing && missing.length > 0 && <p className="small">{w('Not found on your sheet, so it will not be spoken: {list}.', { list: missing.map((f) => w(LABEL[f].replace(' (seconds)', '')).toLowerCase()).join(', ') })}</p>}
      {!editing && <button className="link edit" onClick={() => setEditing(true)}>{w('Edit details')}</button>}
      {editing && missing.length > 0 && !more && <button className="add" onClick={() => { setMore(true); setOpened((o) => [...o, 'hold_seconds', 'rest_seconds', 'instruction_text']) }}><Icon name="plus" />{w('Add hold, rest, warnings or notes')}</button>}
      {editing && missing.length > 0 && more && (
        <div className="missing">
          <p>{w(manual ? 'Add if your sheet says it:' : 'Not found on your sheet, so it will not be spoken. Add it only if the sheet says it:')}</p>
          {missing.map((f) => <button key={f} className="chip" onClick={() => setOpened((o) => [...o, f])}>{w(LABEL[f].replace(' (seconds)', ''))}</button>)}
        </div>
      )}
      <button className="link" onClick={() => change((x) => ({ ...x, excluded: true }))}>{w('Leave this exercise out')}</button>
    </section>
  )
}

export function Field({ e, f, manual, w, change }: { e: Exercise; f: FieldName; manual: boolean; w: Words; change: (fn: (e: Exercise) => Exercise) => void }) {
  const meta = e.fields[f]
  const id = `${e.id}-${f}`
  const set = (v: string) => change((x) => editField(x, f, v.trim() === '' ? null : isNumberField(f) ? Number(v) : v))
  const value = e[f] ?? ''
  const uncertain = meta.status === 'uncertain'
  const state = { read: meta.confidence === 1 ? 'Same as the sheet' : 'Read from sheet', uncertain: meta.reason ?? 'Please check', missing: 'Not on the sheet', confirmed: 'You checked this', edited: 'You typed this' }[meta.status]
  const showConfidence = meta.confidence !== null && meta.confidence < 1 && (meta.status === 'read' || uncertain)
  return (
    <div className={`field ${uncertain ? 'uncertain' : ''} ${isNumberField(f) || f === 'side' ? 'short' : ''}`}>
      <label htmlFor={id}>{w(LABEL[f])}</label>
      {f === 'side' ? (
        <select id={id} value={value} onChange={(ev) => set(ev.target.value)}>
          <option value="">{w('Not stated')}</option><option value="left">{w('Left')}</option><option value="right">{w('Right')}</option><option value="both">{w('Both')}</option>
        </select>
      ) : isNumberField(f) ? (
        <input id={id} type="number" inputMode="numeric" min={1} max={maxFor(f)} step={1} value={value} onChange={(ev) => set(ev.target.value)} />
      ) : f === 'instruction_text' ? (
        <textarea id={id} rows={2} maxLength={600} value={value} onChange={(ev) => set(ev.target.value)} />
      ) : (
        <input id={id} list={f === 'name' && manual ? 'known' : undefined} autoComplete="off" maxLength={f === 'name' ? 100 : 300} value={value} onChange={(ev) => set(ev.target.value)} />
      )}
      {f === 'for_days' && e.for_days !== null && e.for_days >= 7 && e.for_days % 7 === 0 && <p className="small">{lasting(e.for_days, w)}</p>}
      {!manual && <p className={`state ${meta.status}`}>{meta.status === 'confirmed' && <Icon name="check" />}{w(state)}{showConfidence && `, ${w('{n}% sure', { n: Math.round(meta.confidence! * 100) })}`}</p>}
    </div>
  )
}
