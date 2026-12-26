import { useState } from 'react'
import { acceptField, confirmPlan, editField, emptyExercise, isNumberField, maxFor, planProblems } from '../shared/plan.ts'
import { FIELDS, type Exercise, type FieldName, type Plan } from '../shared/types.ts'

const LABEL: Record<FieldName, string> = {
  name: 'Exercise', instruction_text: 'How to do it', side: 'Side', repetitions: 'Repetitions', duration_seconds: 'Keep going for (seconds)',
  hold_seconds: 'Hold (seconds)', sets: 'Sets', rest_seconds: 'Rest between sets (seconds)', frequency_text: 'How often', precautions_text: 'Warning on the sheet',
}

/** Shown large, because these are what the app counts. */
const COUNTS: [FieldName, string][] = [['repetitions', 'times'], ['duration_seconds', 'seconds'], ['hold_seconds', 'sec hold'], ['sets', 'sets'], ['rest_seconds', 'sec rest']]
const SIDE = { left: 'Left', right: 'Right', both: 'Both' }

export function Confirm({ initial, image, onConfirm }: { initial: Plan; image: string | null; onConfirm: (p: Plan) => void }) {
  const [plan, setPlan] = useState(initial)
  const change = (id: string, fn: (e: Exercise) => Exercise) => setPlan((p) => ({ ...p, exercises: p.exercises.map((e) => (e.id === id ? fn(e) : e)) }))
  const problems = planProblems(plan)
  const manual = plan.source === 'manual'

  return (
    <main className="confirm">
      <h1>{manual ? 'Type in your sheet' : 'Check this against your sheet'}</h1>
      <p className="lead">
        {manual ? 'Copy only what your physio wrote. Leave anything else empty.' : 'Only what you confirm here will be spoken. Highlighted details need your check.'}
      </p>
      {plan.source === 'sample' && <p className="notice">Sample sheet, already typed in. This is not a live reading and not a treatment plan.</p>}
      {image && (
        <details className="sheet" open={plan.source === 'document'}>
          <summary>Show the sheet</summary>
          <a href={image} target="_blank" rel="noreferrer"><img src={image} alt="Your exercise sheet" /></a>
        </details>
      )}

      {plan.exercises.map((e, i) => <Card key={e.id} e={e} n={i + 1} manual={manual} live={plan.source === 'document'} change={(fn) => change(e.id, fn)} />)}

      <button onClick={() => setPlan((p) => ({ ...p, exercises: [...p.exercises, emptyExercise(`ex${Date.now()}`)] }))}>Add an exercise</button>

      <div className="dock">
        {problems.length > 0 && <p role="status">{problems[0]}{problems.length > 1 && ` ${problems.length - 1} more to fix.`}</p>}
        <button className="primary" disabled={problems.length > 0} onClick={() => onConfirm(confirmPlan(plan, Date.now()))}>This matches my sheet</button>
      </div>
    </main>
  )
}

function Card({ e, n, manual, live, change }: { e: Exercise; n: number; manual: boolean; live: boolean; change: (fn: (e: Exercise) => Exercise) => void }) {
  const [opened, setOpened] = useState<FieldName[]>(manual ? ['name', 'instruction_text', 'side', 'repetitions', 'hold_seconds', 'sets', 'rest_seconds'] : ['name'])
  const [editing, setEditing] = useState(manual || !e.name)
  // A doubtful detail stays open while the user corrects it, even once it is no longer doubtful.
  const [doubtful] = useState(() => FIELDS.filter((f) => e.fields[f].status === 'uncertain'))
  const shown = FIELDS.filter((f) => e[f] !== null || e.fields[f].status === 'uncertain' || opened.includes(f))
  const missing = FIELDS.filter((f) => !shown.includes(f))
  const has = (f: FieldName) => e[f] !== null && !doubtful.includes(f)
  const counts = COUNTS.filter(([f]) => has(f))
  if (e.excluded) {
    return (
      <section className="card out">
        <p><b>{e.name ?? `Exercise ${n}`}</b> is left out of this session.</p>
        <button className="link" onClick={() => change((x) => ({ ...x, excluded: false }))}>Put it back</button>
      </section>
    )
  }
  return (
    <section className="card" aria-label={e.name ?? `Exercise ${n}`}>
      {!editing && (
        <>
          <div className="title"><h2>{has('name') ? e.name : `Exercise ${n}`}</h2>{has('side') && <span className="pill">{SIDE[e.side!]}<span className="hidden">{e.side === 'both' ? ' sides' : ' side'}</span></span>}</div>
          {has('instruction_text') && <p>{e.instruction_text}</p>}
          {counts.length > 0 && <dl className="counts">{counts.map(([f, unit]) => <div key={f}><dt>{unit}</dt><dd>{e[f]}</dd></div>)}</dl>}
          {has('frequency_text') && <p className="small">How often: {e.frequency_text}</p>}
          {has('precautions_text') && <p className="warn">{e.precautions_text}</p>}
        </>
      )}
      {e.source_text && (
        <details className="words-of-sheet" open={live || doubtful.length > 0}>
          <summary>Exact words on your sheet</summary>
          <blockquote>{e.source_text}</blockquote>
        </details>
      )}
      {(editing ? shown : doubtful).map((f) => <Field key={f} e={e} f={f} manual={manual} change={change} />)}
      {!editing && missing.length > 0 && <p className="small">Not found on your sheet, so it will not be spoken: {missing.map((f) => LABEL[f].replace(' (seconds)', '').toLowerCase()).join(', ')}.</p>}
      {!editing && <button className="link" onClick={() => setEditing(true)}>Edit details</button>}
      {editing && missing.length > 0 && (
        <div className="missing">
          <p>{manual ? 'Add if your sheet says it:' : 'Not found on your sheet, so it will not be spoken. Add it only if the sheet says it:'}</p>
          {missing.map((f) => <button key={f} className="chip" onClick={() => setOpened((o) => [...o, f])}>{LABEL[f].replace(' (seconds)', '')}</button>)}
        </div>
      )}
      <button className="link" onClick={() => change((x) => ({ ...x, excluded: true }))}>Leave this exercise out</button>
    </section>
  )
}

function Field({ e, f, manual, change }: { e: Exercise; f: FieldName; manual: boolean; change: (fn: (e: Exercise) => Exercise) => void }) {
  const meta = e.fields[f]
  const id = `${e.id}-${f}`
  const set = (v: string) => change((x) => editField(x, f, v.trim() === '' ? null : isNumberField(f) ? Number(v) : v))
  const value = e[f] ?? ''
  const uncertain = meta.status === 'uncertain'
  const state = { read: meta.confidence === 1 ? 'Same as the sheet' : 'Read from sheet', uncertain: meta.reason ?? 'Please check', missing: 'Not on the sheet', confirmed: 'You checked this', edited: 'You typed this' }[meta.status]
  const showConfidence = meta.confidence !== null && meta.confidence < 1 && (meta.status === 'read' || uncertain)
  return (
    <div className={`field ${uncertain ? 'uncertain' : ''} ${isNumberField(f) || f === 'side' ? 'short' : ''}`}>
      <label htmlFor={id}>{LABEL[f]}</label>
      {f === 'side' ? (
        <select id={id} value={value} onChange={(ev) => set(ev.target.value)}>
          <option value="">Not stated</option><option value="left">Left</option><option value="right">Right</option><option value="both">Both</option>
        </select>
      ) : isNumberField(f) ? (
        <input id={id} type="number" inputMode="numeric" min={1} max={maxFor(f)} step={1} value={value} onChange={(ev) => set(ev.target.value)} />
      ) : f === 'instruction_text' ? (
        <textarea id={id} rows={2} maxLength={600} value={value} onChange={(ev) => set(ev.target.value)} />
      ) : (
        <input id={id} maxLength={f === 'name' ? 100 : 300} value={value} onChange={(ev) => set(ev.target.value)} />
      )}
      {!manual && <p className="state">{state}{showConfidence && `, ${Math.round(meta.confidence! * 100)}% sure`}</p>}
      {uncertain && <button className="accept" onClick={() => change((x) => acceptField(x, f))}>{e[f] === null ? 'Leave it empty' : 'This is right'}</button>}
    </div>
  )
}
