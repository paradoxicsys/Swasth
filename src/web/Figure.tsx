import { useEffect, useRef, useState } from 'react'
import { CLOSE_UP, demo, ease, type Move } from '../shared/moves.ts'
import type { Who } from './person.ts'

// three.js is large, so it is fetched only when a figure is needed.
const load = () => import('./figure.ts')
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * The moving figure. `at` is where the movement should be, from 0 to 1;
 * 'demo' loops a slow example and 'freeze' stays put. `pace`: 2 shows the example at half the speed. `filled` is how much of the mat's pattern is drawn, 0 to 1. `mat` puts the round mat there. `turned` shows it from its second angle.
 */
export function Figure({ move, who, at, pace = 1, filled = 1, mat = true, turned = false, label, onFail, onShown }: { turned?: boolean; move: Move; who: Who; at: number | 'demo' | 'freeze'; pace?: number; filled?: number; mat?: boolean; label: string; onFail?: () => void; onShown?: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const want = useRef(at)
  want.current = at
  const slowness = useRef(pace)
  slowness.current = pace
  const side = useRef(turned)
  side.current = turned
  const pattern = useRef(filled)
  pattern.current = filled
  const fail = useRef(onFail)
  fail.current = onFail
  const shown = useRef(onShown)
  shown.current = onShown

  useEffect(() => {
    const c = canvas.current!
    let gone = false
    let frame = 0
    let undo = () => {}
    load().then(({ mountFigure }) => (gone ? null : mountFigure(c, move, who, mat))).then((fig) => {
      if (!fig) return
      if (gone) return fig.dispose()
      const fit = () => fig.size(c.clientWidth, c.clientHeight)
      const watch = new ResizeObserver(fit)
      watch.observe(c)
      fit()
      const lost = () => fail.current?.()
      c.addEventListener('webglcontextlost', lost)
      undo = () => { watch.disconnect(); c.removeEventListener('webglcontextlost', lost); fig.dispose() }
      let k = 0, last = 0, shownFor = 0, drawn = pattern.current, round = side.current ? 1 : 0
      const loop = (now: number) => {
        frame = requestAnimationFrame(loop)
        const ms = now - last
        // Half the screen's rate is smooth enough and leaves time for the microphone.
        if (ms < 30) return
        last = now
        const w = want.current
        if (w === 'demo') shownFor += Math.min(ms, 100) / slowness.current
        else if (w !== 'freeze') shownFor = 0
        const goal = w === 'freeze' ? k : w === 'demo' ? (still() ? 1 : demo(shownFor)) : w
        // The session clock moves in steps, so glide between them.
        k += (goal - k) * Math.min(1, ms / 90)
        if (Math.abs(goal - k) < 0.001) k = goal
        drawn = still() ? pattern.current : drawn + (pattern.current - drawn) * Math.min(1, ms / 260)
        // The camera walks around in about half a second.
        const to = side.current ? 1 : 0
        round = still() ? to : round + Math.sign(to - round) * Math.min(Math.abs(to - round), Math.min(ms, 60) / 550)
        fig.look(ease(round))
        fig.fill(drawn)
        fig.draw(k, still() ? undefined : now)
        shown.current?.()
        shown.current = undefined
      }
      frame = requestAnimationFrame(loop)
    }).catch(() => { if (!gone) fail.current?.() })
    return () => { gone = true; cancelAnimationFrame(frame); undo() }
  }, [move.id, move.side, who, mat])

  return <canvas ref={canvas} className={`figure ${CLOSE_UP.has(move.id) ? 'cropped' : ''}`} role="img" aria-label={label} />
}

/** Start and end positions side by side, for the user to check against what they were shown. */
export function Stills({ move, who, label }: { move: Move; who: Who; label: string }) {
  const [shots, setShots] = useState<[string, string] | null>(null)
  useEffect(() => {
    let gone = false
    load().then(({ stills }) => stills(move, who)).then((s) => { if (!gone) setShots(s) }).catch(() => {})
    return () => { gone = true }
  }, [move.id, move.side, who])
  return (
    <div className="stills" role="img" aria-label={label}>
      {shots ? shots.map((s, i) => <img key={i} src={s} alt="" />) : <><i /><i /></>}
    </div>
  )
}
