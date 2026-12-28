import { useEffect, useRef, useState } from 'react'
import { CLOSE_UP, moveFor, type Move, type MoveId } from '../shared/moves.ts'
import type { Exercise, Lang } from '../shared/types.ts'
import { Figure } from './Figure.tsx'
import { Icon } from './Icon.tsx'
import type { Who } from './person.ts'
import { inOwnWords, words, type Words } from './words.ts'

/** Every movement we have drawn. The names are the ones moveFor() recognises. */
type Part = 'Knee and leg' | 'Hip' | 'Back and spine' | 'Shoulder' | 'Neck'
export const LIBRARY: { name: string; id: MoveId; side: Move['side']; part?: Part }[] = [
  { name: 'Seated knee extension', id: 'knee_extension', side: 'right' },
  { name: 'Straight leg raise', id: 'leg_raise', side: 'right' },
  { name: 'Heel slides', id: 'heel_slide', side: 'right' },
  { name: 'Squats', id: 'squat', side: 'both' },
  { name: 'Knee to chest', id: 'knee_to_chest', side: 'right', part: 'Back and spine' },
  { name: 'Ankle pumps', id: 'ankle_pump', side: 'both' },
  { name: 'Seated heel raises', id: 'heel_raise', side: 'both' },
  { name: 'Pelvic tilt', id: 'pelvic_tilt', side: 'both', part: 'Back and spine' },
  { name: 'Bridge', id: 'bridge', side: 'both', part: 'Back and spine' },
  { name: 'Cat camel', id: 'cat_camel', side: 'both', part: 'Back and spine' },
  { name: 'Pendulum', id: 'pendulum', side: 'right', part: 'Shoulder' },
  { name: 'Wall walk', id: 'wall_walk', side: 'right', part: 'Shoulder' },
  { name: 'Shoulder blade squeeze', id: 'blade_squeeze', side: 'both', part: 'Shoulder' },
  { name: 'Sit to stand', id: 'sit_to_stand', side: 'both' },
  { name: 'Quad set', id: 'quad_set', side: 'right' },
  { name: 'Standing hamstring curl', id: 'hamstring_curl', side: 'right' },
  { name: 'Standing calf raises', id: 'calf_raise', side: 'both' },
  { name: 'Standing knee raise', id: 'knee_raise', side: 'right', part: 'Hip' },
  { name: 'Standing hip abduction', id: 'hip_abduction', side: 'right', part: 'Hip' },
  { name: 'Standing hip extension', id: 'hip_extension', side: 'right', part: 'Hip' },
  { name: 'Bird dog', id: 'bird_dog', side: 'both', part: 'Back and spine' },
  { name: 'Forward arm raise', id: 'arm_raise', side: 'right', part: 'Shoulder' },
  { name: 'Neck rotation', id: 'neck_turn', side: 'both', part: 'Neck' },
  { name: 'Seated marching', id: 'seated_march', side: 'both', part: 'Hip' },
  { name: 'Seated ankle stretch', id: 'ankle_stretch', side: 'right' },
  { name: 'Neck side bend', id: 'neck_tilt', side: 'both', part: 'Neck' },
  { name: 'Neck flexion', id: 'neck_bend', side: 'both', part: 'Neck' },
  { name: 'Upper body twist', id: 'trunk_turn', side: 'both', part: 'Back and spine' },
  { name: 'Side arm raise', id: 'side_arm_raise', side: 'right', part: 'Shoulder' },
  { name: 'Shoulder extension', id: 'arm_back', side: 'right', part: 'Shoulder' },
  { name: 'Elbow bend', id: 'elbow_bend', side: 'right', part: 'Shoulder' },
  { name: 'Shoulder external rotation', id: 'rotate_out', side: 'right', part: 'Shoulder' },
  { name: 'Crossover arm stretch', id: 'cross_arm', side: 'right', part: 'Shoulder' },
  { name: 'Mini squats', id: 'mini_squat', side: 'both' },
  { name: 'Wall push ups', id: 'wall_pushup', side: 'both', part: 'Shoulder' },
  { name: 'One leg stand', id: 'one_leg_stand', side: 'both', part: 'Hip' },
  { name: 'Calf stretch', id: 'calf_stretch', side: 'right' },
  { name: 'Side bends', id: 'side_bend', side: 'both', part: 'Back and spine' },
  { name: 'Double knee to chest', id: 'both_knees', side: 'both', part: 'Back and spine' },
  { name: 'Lying hip abduction', id: 'leg_slide_out', side: 'right', part: 'Hip' },
  { name: 'Lying hamstring stretch', id: 'hamstring_stretch', side: 'right' },
  { name: 'Knee rolls', id: 'knee_rolls', side: 'both', part: 'Back and spine' },
  { name: 'Short arc quads', id: 'short_arc', side: 'right' },
  { name: 'Assisted shoulder flexion', id: 'lying_arm_lift', side: 'right', part: 'Shoulder' },
  { name: 'Prone leg raise', id: 'prone_leg_raise', side: 'right', part: 'Hip' },
  { name: 'Prone hip extension', id: 'prone_hip_extension', side: 'right', part: 'Hip' },
  { name: 'Prone press up', id: 'press_up', side: 'both', part: 'Back and spine' },
  { name: 'Side lying leg raise', id: 'side_leg_raise', side: 'right', part: 'Hip' },
  { name: 'Clamshell', id: 'clamshell', side: 'right', part: 'Hip' },
  { name: 'Kneeling back stretch', id: 'kneel_back', side: 'both', part: 'Back and spine' },
]

const PARTS: Part[] = ['Knee and leg', 'Hip', 'Back and spine', 'Shoulder', 'Neck']

/** The name of a movement we recognise in the user's own language, or null. Always shown with the sheet's own name, never instead of it. */
export function ownName(e: Exercise, lang: Lang): string | null {
  const id = inOwnWords(lang) ? moveFor(e)?.id : undefined
  const known = LIBRARY.find((m) => m.id === id)
  return known ? words(lang)(known.name) : null
}

/** The person doing this movement, when we have drawn it. The left side is the right side in a mirror. */
export function MovePicture({ e, who }: { e: Exercise; who: Who }) {
  const move = moveFor(e)
  return move && <img className={`movepic ${move.side === 'left' ? 'flip' : ''} ${CLOSE_UP.has(move.id) ? 'cropped' : ''}`} src={`/moves/${who}-${move.id}.webp`} alt="" width="480" height="400" />
}

const HOVER_MS = 120
const HOLD_MS = 250

/** The picture starts to move while the mouse is over it or a finger holds it. A click or a quick tap opens it large. */
function Card({ m, who, label, onOpen }: { m: (typeof LIBRARY)[number]; who: Who; label: string; onOpen: () => void }) {
  const [on, setOn] = useState(false)
  const [moving, setMoving] = useState(false)
  const timer = useRef(0)
  const held = useRef(false)
  const stop = () => { clearTimeout(timer.current); setOn(false); setMoving(false) }
  const soon = (ms: number, hold: boolean) => {
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => { held.current = hold; setOn(true) }, ms)
  }
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <button
      className={`see ${moving ? 'moving' : ''}`}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') soon(HOVER_MS, false) }}
      onPointerDown={(e) => { held.current = false; if (e.pointerType !== 'mouse') soon(HOLD_MS, true) }}
      onPointerUp={(e) => { if (e.pointerType !== 'mouse') stop() }}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) soon(HOVER_MS, false) }}
      onBlur={stop}
      // A long press would otherwise open the phone's own menu over the figure.
      onContextMenu={(e) => { if (held.current) e.preventDefault() }}
      onClick={() => { if (held.current) { held.current = false; return } stop(); onOpen() }}
    >
      <span className="pic">
        <img src={`/moves/${who}-${m.id}.webp`} className={CLOSE_UP.has(m.id) ? 'cropped' : ''} alt="" draggable={false} loading="lazy" width="480" height="400" />
        {on && <Figure move={m} who={who} at="demo" label="" onShown={() => setMoving(true)} onFail={stop} />}
      </span>
      <b>{label}</b>
    </button>
  )
}

const partOf = (m: (typeof LIBRARY)[number]): Part => m.part ?? 'Knee and leg'
const PEEK: MoveId[] = ['squat', 'bridge', 'arm_raise', 'hip_abduction', 'heel_slide', 'neck_turn']
/** A few on the first page, to show what the app does. */
export function Peek({ who, w, onOpen }: { who: Who; w: Words; onOpen: () => void }) {
  return (
    <section className="library" aria-labelledby="peek">
      <h2 id="peek">{w('See the exercises')}</h2>
      <p className="small">{matchMedia('(hover: hover)').matches ? w('Point at a picture to see it move.') : w('Hold a picture to see it move.')}</p>
      <ul>{PEEK.map((id) => LIBRARY.find((m) => m.id === id)!).map((m) => <li key={m.id}><Card m={m} who={who} label={w(m.name)} onOpen={onOpen} /></li>)}</ul>
      <button className="every" onClick={onOpen}>{w('See all {n} exercises', { n: LIBRARY.length })}</button>
    </section>
  )
}

/** For looking, and for picking the ones already on the user's sheet. It never suggests an exercise. */
export function Library({ who, setWho, w, have, picked, setPicked, onUse }: { who: Who; setWho: (who: Who) => void; w: Words; /** Already among the user's exercises. */ have: string[]; picked: string[]; setPicked: (p: string[]) => void; onUse: (names: string[]) => void }) {
  const [open, setOpen] = useState<(typeof LIBRARY)[number] | null>(null)
  const [part, setPart] = useState<Part | 'All'>('All')
  const [find, setFind] = useState('')
  const box = useRef<HTMLDialogElement>(null)
  const show = (m: (typeof LIBRARY)[number]) => { setOpen(m); box.current?.showModal(); history.pushState(history.state, '') }
  // The phone's own Back closes the picture and nothing else.
  useEffect(() => { const shut = () => box.current?.close(); addEventListener('popstate', shut); return () => removeEventListener('popstate', shut) }, [])
  const close = () => history.back()
  const wanted = find.trim().toLowerCase()
  const found = LIBRARY.filter((m) => (wanted ? m.name.toLowerCase().includes(wanted) || w(m.name).toLowerCase().includes(wanted) : part === 'All' || partOf(m) === part))
  const toggle = (name: string) => setPicked(picked.includes(name) ? picked.filter((x) => x !== name) : [...picked, name])
  return (
    <section className="library all" aria-labelledby="library">
      <h1 id="library">{w('Pick from pictures')}</h1>
      <p className="lead">{matchMedia('(hover: hover)').matches ? w('Point at a picture to see it move. Press + for the ones your physio gave you.') : w('Hold a picture to see it move. Tap + for the ones your physio gave you.')}</p>
      <label className="find"><span className="hidden">{w('Find an exercise')}</span><input type="search" placeholder={w('Find an exercise')} value={find} onChange={(e) => setFind(e.target.value)} /></label>
      <div className="parts" role="group" aria-label={w('Body part')}>
        {(['All', ...PARTS] as const).map((x) => <button key={x} aria-pressed={!wanted && part === x} onClick={() => { setPart(x); setFind('') }}>{w(x)}</button>)}
      </div>
      <ul>
        {found.map((m) => (
          <li key={m.id} className={picked.includes(m.name) ? 'picked' : ''}>
            <Card m={m} who={who} label={w(m.name)} onOpen={() => show(m)} />
            {have.includes(m.name) ? <span className="plus have"><Icon name="check" />{w('Added')}</span> : <button className="plus" aria-pressed={picked.includes(m.name)} aria-label={`${w('It is on my sheet')}: ${w(m.name)}`} onClick={() => toggle(m.name)}><Icon name={picked.includes(m.name) ? 'check' : 'plus'} /></button>}
          </li>
        ))}
      </ul>
      {!found.length && <p className="notice" role="status">{w('No picture with that name. You can type the exercise in instead.')}</p>}
      {picked.length > 0 && <button className="primary use" onClick={() => onUse(LIBRARY.filter((m) => picked.includes(m.name)).map((m) => m.name))}>{w(have.length ? 'Add {n} to my exercises' : 'Continue with {n}', { n: picked.length })}</button>}

      <dialog ref={box} className="show" aria-label={open ? w(open.name) : undefined} onClose={() => setOpen(null)} onClick={(e) => { if (e.target === box.current) close() }} onCancel={(e) => { e.preventDefault(); close() }}>
        {open && (
          <div>
            <div className="hero"><Figure key={open.id + who} move={open} who={who} at="demo" label={w(open.name)} onFail={close} /></div>
            <h2>{w(open.name)}</h2>
            <div className="yesno who" role="group" aria-label={w('Who should show you the exercises?')}>
              <button aria-pressed={who === 'man'} onClick={() => setWho('man')}>{w('Man')}</button>
              <button aria-pressed={who === 'woman'} onClick={() => setWho('woman')}>{w('Woman')}</button>
            </div>
            <p className="small">{w('This only shows the movement. Do what your physio told you, in the amount they wrote.')}</p>
            <div className="yesno">
              <button onClick={close}>{w('Close')}</button>
              <button className="primary" disabled={have.includes(open.name)} onClick={() => { toggle(open.name); close() }}>{w(have.includes(open.name) ? 'Added' : picked.includes(open.name) ? 'Take it out' : 'It is on my sheet')}</button>
            </div>
          </div>
        )}
      </dialog>
    </section>
  )
}
