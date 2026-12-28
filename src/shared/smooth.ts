import type { Point } from './form.ts'

// Body points shake a little even when nobody moves. This is the One Euro filter (Casiez, Roussel and Vogel, 2012):
// it smooths a lot while a point is nearly still and little while it moves, so a movement is not seen late.
// The three numbers were set on our own 3D figures with made-up shaking. They are provisional until we have real people.

const STILL_HZ = 1
const FOLLOW = 2 // how much sooner a point is believed for each picture-width a second it moves
const SPEED_HZ = 1
/** Unseen for longer than this, where a point was says nothing about where it is. */
const GAP_MS = 600
const SEEN = 0.6

const middle = (a: number, b: number, c: number) => Math.max(Math.min(a, b), Math.min(Math.max(a, b), c))

interface Was { x: number; y: number; dx: number; dy: number; seen: boolean }
const weight = (hz: number, s: number) => { const r = 2 * Math.PI * hz * s; return r / (r + 1) }

/** For one person in one exercise. Give it every picture, in order. */
export class Smoother {
  private was: Was[] = []
  private at: number | null = null
  /** The last two pictures as they came. */
  private raw: Point[][] = []

  points(now: Point[], t: number): Point[] {
    if (this.at !== null && (t - this.at > GAP_MS || now.length !== this.was.length)) this.reset()
    const s = this.at === null ? 0 : (t - this.at) / 1000
    // The same picture twice tells nothing new.
    if (this.at !== null && s <= 0) return now.map((p, i) => ({ ...p, x: this.was[i]!.x, y: this.was[i]!.y }))
    this.at = t
    const speed = weight(SPEED_HZ, s)
    const [one, two] = this.raw
    this.raw = [...this.raw.slice(-1), now]
    this.was = now.map((q, i) => {
      const a = this.was[i], seen = q.visibility >= SEEN
      // One wild picture is dropped before smoothing, which would spread it over the pictures after it.
      const u = one?.[i], v = two?.[i], p = u && v && u.visibility >= SEEN && v.visibility >= SEEN ? { x: middle(u.x, v.x, q.x), y: middle(u.y, v.y, q.y) } : q
      // A point that was hidden was only a guess, so it starts again where it is seen.
      if (!a || !a.seen) return { x: p.x, y: p.y, dx: 0, dy: 0, seen }
      const dx = a.dx + speed * ((p.x - a.x) / s - a.dx), dy = a.dy + speed * ((p.y - a.y) / s - a.dy)
      return { x: a.x + weight(STILL_HZ + FOLLOW * Math.abs(dx), s) * (p.x - a.x), y: a.y + weight(STILL_HZ + FOLLOW * Math.abs(dy), s) * (p.y - a.y), dx, dy, seen }
    })
    return now.map((p, i) => ({ ...p, x: this.was[i]!.x, y: this.was[i]!.y }))
  }
  reset() { this.was = []; this.raw = []; this.at = null }
}
