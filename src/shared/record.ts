import { FormTracker, type Move, type Point, type Seen } from './form.ts'
import type { Limits } from './range.ts'
import type { Side } from './types.ts'

// What ?debug=1 saves for tuning: body points as they came from the model, before any smoothing, and never a picture.
// With them a recording can be played through a later version of the rules.

export interface Frame {
  t: number
  aspect: number
  move: Move
  side: Side | null
  phase: string
  /** Every set has its own tracker. */
  set: string
  holding: boolean
  /** How far they were turned away, see turn.ts. */
  turn?: number | null
  /** The limits learned from this person's warm-up, when there were any. */
  limits?: Limits | null
  p: number[][] | null
}
/** Fine enough to keep the shaking, which is about a thousandth of the picture. */
const FINE = 1e5
export const frameOf = (f: Omit<Frame, 'p'>, points: Point[] | null): Frame => ({ ...f, t: Math.round(f.t * 10) / 10, p: points?.map((x) => [x.x, x.y, x.visibility].map((v) => Math.round(v * FINE) / FINE)) ?? null })

/** The recording through the rules as they are now. Nobody is speaking, so every cue may come. */
export function replay(frames: Frame[]): Seen[] {
  let now: { set: string; form: FormTracker } | null = null
  return frames.map((f) => {
    if (now?.set !== f.set) now = { set: f.set, form: new FormTracker(f.move, f.side, now?.form, undefined, f.limits) }
    return now.form.frame(f.p?.map(([x, y, visibility]) => ({ x: x!, y: y!, visibility: visibility! })) ?? null, f.aspect, f.t, true, f.holding, true, f.turn ?? null)
  })
}
