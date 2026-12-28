// Learns how far this person comfortably goes from two slow warm-up repetitions.
// Only with ?debug=1 until a physio has looked at it. It never changes what the sheet says, and never asks for more.
// Every number below is our guess, tried only on our own figures. Shares are of our figure's whole movement (`range`).

/** The numbers of a rule in form.ts: at rest, the least that counts, and what our figure does in a whole repetition. */
export interface Limits { rest: number; work: number; range: number }
/** Where this person rests, and how far they went, in the same unit. */
export interface Range { rest: number; far: number }

/** Unseen for longer than this, we do not know what happened in between. The same as in form.ts. */
const GAP_MS = 600
/** Long enough to be resting and not turning round, short enough for a natural pause. */
const REST_MS = 1000
/** Rest is looked for this far back, so that it follows somebody who settles into the chair. */
const REST_BACK_MS = 3000
/** The start of a slow movement still looks like rest. This much before it is left out. */
const LEAVING_MS = 500
/** Fewer readings than this say little about how much they shake. */
const REST_LEAST = 5
/** Resting readings may differ this much. More is somebody moving about. */
const STEADY = 0.2
/** Out this far is the start of a movement, and back within half of it is the end. */
const OUT = 0.15
/** The end position is what was kept for about this long, so one wild reading is not how far somebody went. */
const FAR_MS = 400
/** Quicker than this, from leaving to returning, is a jerk or a jump in the reading. */
const SLOW_MS = 1500
/** Longer than this is another way of sitting or standing. */
const LONGEST_MS = 20_000
/** The smallest movement we believe. Sitting still drifts by up to about a fifth. */
const LEAST = 0.3
/** And it has to be this many times what this person's own reading shakes at rest. */
const CLEAR = 6
/** The two may differ by this share of the larger one. */
const ALIKE = 0.2
/** All the rests may differ by this share of the movement. */
const SAME_REST = 0.2

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!
interface Reading { t: number; v: number }
interface Still { rest: number; shake: number }

export class WarmUp {
  private quiet: Reading[] = []
  private out: Reading[] | null = null
  /** The rest before the movement that is going on, or before the last one. */
  private before: Still | null = null
  private done: { still: Still; far: number; ms: number }[] = []
  private last: number | null = null

  constructor(readonly limits: Limits) {}

  /** The smoothed reading of every picture, in order. */
  add(t: number, value: number): void {
    if (!Number.isFinite(value) || (this.last !== null && t <= this.last)) return
    if (this.last !== null && t - this.last > GAP_MS) this.restart()
    this.last = t
    const { range } = this.limits, way = this.limits.work > this.limits.rest ? 1 : -1, now = { t, v: value }
    if (this.out) {
      this.out.push(now)
      if (t - this.out[0]!.t > LONGEST_MS) return this.restart()
      if (way * (value - this.before!.rest) > (OUT / 2) * range) return
      this.done = [...this.done.slice(-1), { still: this.before!, far: farthest(this.out, way), ms: t - this.out[0]!.t }]
      this.out = null
      this.quiet = [now]
      return
    }
    // Two repetitions may follow each other without a pause. Then the rest before the first one is still good.
    const still = this.still(t - LEAVING_MS) ?? this.before
    if (still && way * (value - still.rest) > OUT * range) { this.before = still; this.out = [now]; return }
    this.quiet = [...this.quiet.filter((p) => t - p.t <= REST_BACK_MS), now]
  }

  /** null while there are not two slow, similar repetitions. */
  result(): Range | null {
    const [one, two] = this.done, { range } = this.limits, end = this.out ? null : this.still(Infinity)
    if (!one || !two || !end) return null
    const stills = [one.still, two.still, end], rests = stills.map((s) => s.rest), rest = median(rests), shake = Math.max(...stills.map((s) => s.shake))
    const a = Math.abs(one.far - one.still.rest), b = Math.abs(two.far - two.still.rest), least = Math.min(a, b), most = Math.max(a, b)
    if (Math.min(one.ms, two.ms) < SLOW_MS || least < LEAST * range || least < CLEAR * shake || most - least > ALIKE * most) return null
    if (Math.max(...rests) - Math.min(...rests) > SAME_REST * least) return null
    return { rest, far: (one.far + two.far) / 2 }
  }

  /** Where they rest, from what was read up to `until`. null when they were not still for long enough. */
  private still(until: number): Still | null {
    const quiet = this.quiet.filter((p) => p.t <= until)
    if (quiet.length < REST_LEAST || quiet.at(-1)!.t - quiet[0]!.t < REST_MS) return null
    const vs = quiet.map((p) => p.v)
    if (Math.max(...vs) - Math.min(...vs) > STEADY * this.limits.range) return null
    const rest = median(vs)
    return { rest, shake: 1.48 * median(vs.map((v) => Math.abs(v - rest))) }
  }
  private restart() { this.quiet = []; this.out = null; this.before = null; this.done = [] }
}

/** The end position they kept for a moment: the best of the middles of every FAR_MS. */
function farthest(out: Reading[], way: number): number {
  const kept = out.map((p) => median(out.filter((q) => Math.abs(q.t - p.t) <= FAR_MS / 2).map((q) => q.v)))
  return way > 0 ? Math.max(...kept) : Math.min(...kept)
}

/** This share of their own comfortable movement counts, because nobody goes equally far every time. */
const COUNTS = 0.6
/** But never less than this share of our figure's movement away from their rest, well above drift. */
const FLOOR = 0.3
/** Coming back to within this share of their own movement is being at rest, for somebody who only just gets back to today's. */
const RESTS = 0.15
/** Rest and the least that counts stay this far apart, or shaking at the line would look like repetitions. */
const APART = 0.1

/**
 * Today's limits when the warm-up was unclear. Otherwise a repetition may be smaller, and never has to be larger:
 * both `rest` and `work` stay as they are or become easier to reach. `range` stays as it is: it also decides what is
 * noticed as a small attempt, and a smaller one made sitting still look like attempts twice as often on our figures.
 */
export function limitsFor(range: Range | null, today: Limits): Limits {
  if (!range || ![range.rest, range.far].every(Number.isFinite)) return today
  // Counted in the direction of the movement, so that both directions are the same sum.
  const way = today.work > today.rest ? 1 : -1, from = way * range.rest, span = way * range.far - from, apart = APART * today.range
  if (span < LEAST * today.range) return today
  const rest = Math.max(way * today.rest, from + RESTS * span)
  const work = Math.min(way * today.work, Math.max(from + Math.max(COUNTS * span, FLOOR * today.range), rest + apart))
  // They rest so close to today's least that drifting could reach it.
  if (work - from < FLOOR * today.range - 1e-9) return today
  // Already as easy as today's, no room between the two, or further than they went: nothing would be gained.
  if ((work === way * today.work && rest === way * today.rest) || work - rest < apart - 1e-9 || work > way * range.far) return today
  return { rest: way * rest, work: way * work, range: today.range }
}
