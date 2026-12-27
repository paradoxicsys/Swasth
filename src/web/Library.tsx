import { Fragment, useRef, useState } from 'react'
import { CLOSE_UP, moveFor, type Move, type MoveId } from '../shared/moves.ts'
import type { Exercise, Lang } from '../shared/types.ts'
import { Figure } from './Figure.tsx'
import { Icon } from './Icon.tsx'
import type { Who } from './person.ts'
import { inHindi, words, type Words } from './words.ts'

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
]

const PARTS: Part[] = ['Knee and leg', 'Hip', 'Back and spine', 'Shoulder', 'Neck']

/** The Hindi name of a movement we recognise, or null. Always shown with the sheet's own name, never instead of it. */
export function hindiName(e: Exercise, lang: Lang): string | null {
  const id = inHindi(lang) ? moveFor(e)?.id : undefined
  const known = LIBRARY.find((m) => m.id === id)
  return known ? words(lang)(known.name) : null
}

/** The person doing this movement, when we have drawn it. The left side is the right side in a mirror. */
export function MovePicture({ e, who }: { e: Exercise; who: Who }) {
  const move = moveFor(e)
  return move && <img className={`movepic ${move.side === 'left' ? 'flip' : ''} ${CLOSE_UP.has(move.id) ? 'cropped' : ''}`} src={`/moves/${who}-${move.id}.webp`} alt="" width="480" height="400" />
}

/** For looking, and for picking the ones already on the user's sheet. It never suggests an exercise. */
export function Library({ who, setWho, w, onUse }: { who: Who; setWho: (who: Who) => void; w: Words; onUse: (names: string[]) => void }) {
  const [open, setOpen] = useState<(typeof LIBRARY)[number] | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const box = useRef<HTMLDialogElement>(null)
  const show = (m: (typeof LIBRARY)[number]) => { setOpen(m); box.current?.showModal() }
  const toggle = (name: string) => setPicked((p) => (p.includes(name) ? p.filter((x) => x !== name) : [...p, name]))
  return (
    <section className="library" aria-labelledby="library">
      <h2 id="library">{w('See the exercises')}</h2>
      <p className="small">{w('Tap a picture to see it move. Tap + for the ones your physio gave you.')}</p>
      {PARTS.map((part) => <Fragment key={part}>
      <h3>{w(part)}</h3>
      <ul>
        {LIBRARY.filter((m) => (m.part ?? 'Knee and leg') === part).map((m) => (
          <li key={m.id} className={picked.includes(m.name) ? 'picked' : ''}>
            <button className="see" onClick={() => show(m)}><img src={`/moves/${who}-${m.id}.webp`} className={CLOSE_UP.has(m.id) ? 'cropped' : ''} alt="" loading="lazy" width="480" height="400" /><b>{w(m.name)}</b></button>
            <button className="plus" aria-pressed={picked.includes(m.name)} aria-label={`${w('It is on my sheet')}: ${w(m.name)}`} onClick={() => toggle(m.name)}><Icon name={picked.includes(m.name) ? 'check' : 'plus'} /></button>
          </li>
        ))}
      </ul>
      </Fragment>)}
      {picked.length > 0 && <button className="primary use" onClick={() => onUse(LIBRARY.filter((m) => picked.includes(m.name)).map((m) => m.name))}>{w('Continue with {n}', { n: picked.length })}</button>}

      <dialog ref={box} className="show" aria-label={open ? w(open.name) : undefined} onClose={() => setOpen(null)} onClick={(e) => { if (e.target === box.current) box.current?.close() }}>
        {open && (
          <div>
            <div className="hero"><Figure key={open.id + who} move={open} who={who} at="demo" label={w(open.name)} onFail={() => box.current?.close()} /></div>
            <h2>{w(open.name)}</h2>
            <div className="yesno who" role="group" aria-label={w('Who should show you the exercises?')}>
              <button aria-pressed={who === 'man'} onClick={() => setWho('man')}>{w('Man')}</button>
              <button aria-pressed={who === 'woman'} onClick={() => setWho('woman')}>{w('Woman')}</button>
            </div>
            <p className="small">{w('This only shows the movement. Do what your physio told you, in the amount they wrote.')}</p>
            <div className="yesno">
              <button onClick={() => box.current?.close()}>{w('Close')}</button>
              <button className="primary" onClick={() => { toggle(open.name); box.current?.close() }}>{w(picked.includes(open.name) ? 'Take it out' : 'It is on my sheet')}</button>
            </div>
          </div>
        )}
      </dialog>
    </section>
  )
}
