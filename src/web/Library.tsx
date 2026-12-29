import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { LIBRARY, type Part } from '../shared/library.ts'
import { counts } from '../shared/form.ts'
import { CLOSE_UP, demoFor, type MoveId } from '../shared/moves.ts'
import type { Exercise, Lang } from '../shared/types.ts'
import { Figure } from './Figure.tsx'
import { Icon } from './Icon.tsx'
import type { Who } from './person.ts'
import { words, type Words } from './words.ts'

const PARTS: Part[] = ['Knee and leg', 'Hip', 'Back and spine', 'Shoulder', 'Neck']

/** The person doing this movement, when we have drawn it. The left side is the right side in a mirror. */
/** `shown`: false when the user has said that our picture is not what they were shown. */
export function MovePicture({ e, who, shown = true }: { e: Exercise; who: Who; shown?: boolean }) {
  const move = shown ? demoFor(e) : null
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
    timer.current = window.setTimeout(() => { held.current = hold; setMoving(false); setOn(true) }, ms)
  }
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <button
      // A figure that has just been taken away can still say it is ready, so both must hold before the picture hides.
      className={`see ${on && moving ? 'moving' : ''}`}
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
        {on && <Figure move={m} who={who} at="demo" mat={false} label="" onShown={() => setMoving(true)} onFail={stop} />}
      </span>
      <b>{label}</b>
    </button>
  )
}

/** One exercise, opened large. */
function useLarge() {
  const [open, setOpen] = useState<(typeof LIBRARY)[number] | null>(null)
  const box = useRef<HTMLDialogElement>(null)
  const show = (m: (typeof LIBRARY)[number]) => { setOpen(m); box.current?.showModal(); history.pushState(history.state, '') }
  // The phone's own Back closes the picture and nothing else.
  useEffect(() => { const shut = () => box.current?.close(); addEventListener('popstate', shut); return () => removeEventListener('popstate', shut) }, [])
  const close = () => history.back()
  return { box, open, setOpen, show, close }
}

/** The large picture. `children` is a second button beside Close. */
function Large({ box, open, who, setWho, w, close, onClosed, children }: { box: RefObject<HTMLDialogElement | null>; open: (typeof LIBRARY)[number] | null; who: Who; setWho: (who: Who) => void; w: Words; close: () => void; onClosed: () => void; children?: ReactNode }) {
  return (
    <dialog ref={box} className="show" aria-label={open ? w(open.name) : undefined} onClose={onClosed} onClick={(e) => { if (e.target === box.current) close() }} onCancel={(e) => { e.preventDefault(); close() }}>
      {open && (
        <div>
          <div className="hero"><Figure key={open.id + who} move={open} who={who} at="demo" label={w(open.name)} onFail={close} /></div>
          <h2>{w(open.name)}</h2>
          <div className="yesno who" role="group" aria-label={w('Who should show you the exercises?')}>
            <button aria-pressed={who === 'man'} onClick={() => setWho('man')}>{w('Man')}</button>
            <button aria-pressed={who === 'woman'} onClick={() => setWho('woman')}>{w('Woman')}</button>
          </div>
          <p className="small">{w('This only shows the movement. Do what your physio told you, in the amount they wrote.')}</p>
          <div className={children ? 'yesno' : 'stack'}>
            <button onClick={close}>{w('Close')}</button>
            {children}
          </div>
        </div>
      )}
    </dialog>
  )
}

const partOf = (m: (typeof LIBRARY)[number]): Part => m.part ?? 'Knee and leg'
const PEEK: MoveId[] = ['squat', 'bridge', 'arm_raise', 'hip_abduction', 'heel_slide', 'neck_turn']
/** A few on the first page, to show what the app does. */
export function Peek({ who, setWho, w, onAll }: { who: Who; setWho: (who: Who) => void; w: Words; onAll: () => void }) {
  const { box, open, setOpen, show, close } = useLarge()
  return (
    <section className="library" aria-labelledby="peek">
      <h2 id="peek">{w('See the exercises')}</h2>
      <p className="small">{matchMedia('(hover: hover)').matches ? w('Point at a picture to see it move.') : w('Hold a picture to see it move.')}</p>
      <ul>{PEEK.map((id) => LIBRARY.find((m) => m.id === id)!).map((m) => <li key={m.id}><Card m={m} who={who} label={w(m.name)} onOpen={() => show(m)} /></li>)}</ul>
      <button className="every" onClick={onAll}>{w('See all {n} exercises', { n: LIBRARY.length })}</button>
      <Large box={box} open={open} who={who} setWho={setWho} w={w} close={close} onClosed={() => setOpen(null)} />
    </section>
  )
}

/** For looking, and for picking the ones already on the user's sheet. It never suggests an exercise. */
export function Library({ done, removed, onRemove, onUndo, who, setWho, w, have, picked, setPicked, onUse }: { /** Names of what was finished today. */ done: string[]; /** Just taken out of the user's exercises. */ removed: string | null; onRemove: (name: string) => void; onUndo: () => void; who: Who; setWho: (who: Who) => void; w: Words; /** Already among the user's exercises. */ have: string[]; picked: string[]; setPicked: (p: string[]) => void; onUse: (names: string[]) => void }) {
  const { box, open, setOpen, show, close } = useLarge()
  const [part, setPart] = useState<Part | 'All'>('All')
  const [find, setFind] = useState('')
  const wanted = find.trim().toLowerCase()
  const found = LIBRARY.filter((m) => (wanted ? m.name.toLowerCase().includes(wanted) || w(m.name).toLowerCase().includes(wanted) : part === 'All' || partOf(m) === part))
    // The ones the camera can count come first. The rest keep their order.
    .sort((a, b) => Number(counts(b.id)) - Number(counts(a.id)))
  const flip = (name: string) => (have.includes(name) ? onRemove(name) : toggle(name))
  const toggle = (name: string) => setPicked(picked.includes(name) ? picked.filter((x) => x !== name) : [...picked, name])
  return (
    <section className="library all" aria-labelledby="library">
      <h1 id="library">{w('Pick from pictures')}</h1>
      <p className="lead">{matchMedia('(hover: hover)').matches ? w('Point at a picture to see it move. Press + for the ones your physio gave you.') : w('Hold a picture to see it move. Tap + for the ones your physio gave you.')}</p>
      <label className="find"><span className="hidden">{w('Find an exercise')}</span><input type="search" placeholder={w('Find an exercise')} value={find} onChange={(e) => setFind(e.target.value)} /></label>
      <div className="parts" role="group" aria-label={w('Body part')}>
        {(['All', ...PARTS] as const).map((x) => <button key={x} aria-pressed={!wanted && part === x} onClick={() => { setPart(x); setFind('') }}>{w(x)}</button>)}
      </div>
      <p className="small legend"><Icon name="camera" />{w('The camera can count the ones with this sign. For the others, the figure and the voice guide you.')}</p>
      <ul>
        {found.map((m) => (
          <li key={m.id} className={picked.includes(m.name) ? 'picked' : ''}>
            <Card m={m} who={who} label={w(m.name)} onOpen={() => show(m)} />
            {counts(m.id) && <span className="counts"><Icon name="camera" /><span className="hidden">{w('Camera can count')}</span></span>}
            {done.includes(m.name) && <span className="today"><Icon name="check" />{w('Done today')}</span>}
            {have.includes(m.name) ? <button className="plus have" aria-label={`${w('Take it out')}: ${w(m.name)}`} onClick={() => onRemove(m.name)}><Icon name="check" />{w('Added')}</button> : <button className={`plus ${picked.includes(m.name) ? 'out' : ''}`} aria-label={`${w(picked.includes(m.name) ? 'Take it out' : 'It is on my sheet')}: ${w(m.name)}`} onClick={() => toggle(m.name)}><Icon name={picked.includes(m.name) ? 'bin' : 'plus'} /></button>}
          </li>
        ))}
      </ul>
      {!found.length && <p className="notice" role="status">{w('No picture with that name. You can type the exercise in instead.')}</p>}
      {removed && <p className="notice undo" role="status">{w('Removed: {x}', { x: w(removed) })}<button className="link" onClick={onUndo}>{w('Undo')}</button></p>}
      {picked.length > 0 && <button className="primary use" onClick={() => onUse(LIBRARY.filter((m) => picked.includes(m.name)).map((m) => m.name))}>{w(have.length ? 'Add {n} to my exercises' : 'Continue with {n}', { n: picked.length })}</button>}

      <Large box={box} open={open} who={who} setWho={setWho} w={w} close={close} onClosed={() => setOpen(null)}>
        {open && <button className="primary" onClick={() => { flip(open.name); close() }}>{w(have.includes(open.name) || picked.includes(open.name) ? 'Take it out' : 'It is on my sheet')}</button>}
      </Large>
    </section>
  )
}
