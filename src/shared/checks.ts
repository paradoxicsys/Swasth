import type { Body, Both, Move, Point, Rest } from './form.ts'

// Proposed form checks. No physio has approved them, so they are used only with ?debug=1 and never spoken.
// The limits are our guesses, tried only on our own figures. docs/PROPOSED-CHECKS.md asks a physio about each one.

export interface Check {
  id: string
  /** Shown on the debug panel, in English only. */
  say: string
  /** For the physio: what it measures, the limit, and where the limit comes from. */
  why: string
  wrong: (b: Body, both: Both, rest: Rest) => boolean
}

// The same as in form.ts, which does not share them.
const SEEN = 0.6
const deg = (r: number) => (r * 180) / Math.PI
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const angle = (a: Point, b: Point, c: Point) => {
  const d = Math.abs(deg(Math.atan2(a.y - b.y, a.x - b.x) - Math.atan2(c.y - b.y, c.x - b.x)))
  return d > 180 ? 360 - d : d
}
/** How far the line from `a` down to `b` is from hanging straight down. */
const swung = (a: Point, b: Point) => deg(Math.atan2(Math.abs(b.x - a.x), b.y - a.y))
/** Closer to lying than to standing. Getting down onto the mat is not a bridge. */
const lying = (b: Body) => swung(b.shoulder, b.hip) > 60
/** How far the hip is above the line from shoulder to knee, as a share of that line. */
const above = (b: Body) => {
  const span = b.knee.x - b.shoulder.x || 1e-6, line = b.shoulder.y + ((b.hip.x - b.shoulder.x) / span) * (b.knee.y - b.shoulder.y)
  return (line - b.hip.y) / (dist(b.shoulder, b.knee) || 1)
}
/** The rule already asks for some joints. A check that needs more of them stays silent when they are hidden. */
const clear = (...ps: Point[]) => ps.every((p) => p.visibility >= SEEN)

export const PROPOSED: Partial<Record<Move, Check[]>> = {
  sit_to_stand: [
    {
      id: 'feet_far_out',
      say: 'Feet a little further back, under your knees.',
      why: 'While seated (thigh more than 50° from hanging down): how far the ankle is in front of the knee, as a share of the shin. Limit 0.25; our figures sit with it 0.16 to 0.30 behind. A Plymouth hospital leaflet says to tuck the feet underneath. The limit is our guess. Wrong when the person cannot bend the knee that far, when the chair is very low, or when they are turned towards the camera.',
      wrong: (b) => {
        const forward = Math.sign(b.knee.x - b.hip.x)
        return clear(b.hip, b.knee, b.ankle) && swung(b.hip, b.knee) > 50 && (forward * (b.ankle.x - b.knee.x)) / (dist(b.knee, b.ankle) || 1) > 0.25
      },
    },
    {
      id: 'not_upright',
      say: 'Stand up tall before you sit down.',
      why: 'While the knee is nearly straight (more than 150°): how far the trunk is from upright. Limit 30°; our figures stand within 8° and pass 13° on the way up. The NHS strength page says to stand upright and then sit down slowly. The limit is our guess. Wrong for somebody whose back or hips do not straighten, or who holds on to something low.',
      wrong: (b) => clear(b.shoulder, b.hip, b.knee, b.ankle) && angle(b.hip, b.knee, b.ankle) > 150 && swung(b.shoulder, b.hip) > 30,
    },
  ],
  bridge: [
    {
      id: 'hips_too_high',
      say: 'Hips only as high as the line from shoulders to knees.',
      why: 'How far the hip is above the straight line from shoulder to knee, as a share of that line. Limit 0.12; our figures reach 0.04. The AAOS, HealthLink BC and Cleveland Clinic pages describe a straight line, and Cleveland Clinic says not to arch the back. The limit is our guess. It sees only the height of the hips, not the arch itself. Wrong when the mattress sinks under the shoulders or the camera is tilted along the body.',
      wrong: (b) => clear(b.shoulder, b.hip, b.knee) && lying(b) && above(b) > 0.12,
    },
    {
      id: 'feet_far_away',
      say: 'Feet a little closer to your bottom.',
      why: 'While the hips are down (below the line from shoulder to knee, hip angle under 138°, the limit for rest in form.ts): the angle of the knee. Limit 115°; our figures lie with 55 to 69°. HealthLink BC says about 90°, and Cleveland Clinic says heels as close as is comfortable. The limit is our guess. Wrong for somebody whose knee does not bend that far, for example soon after an operation, or when a blanket hides the ankle.',
      wrong: (b) => clear(b.shoulder, b.hip, b.knee, b.ankle) && lying(b) && above(b) < 0 && angle(b.shoulder, b.hip, b.knee) < 138 && angle(b.hip, b.knee, b.ankle) > 115,
    },
  ],
}

/** A mistake has to last this long, or one bad picture would be one. The same as in form.ts. */
const LASTS_MS = 350
/** After a gap this long nothing is known about how long it lasted. */
const GAP_MS = 600

/**
 * One set of one exercise. It is asked for every picture, also between repetitions: feet are placed before the first one,
 * and FormTracker names its own mistakes only while somebody moves.
 */
export class ProposedChecks {
  private since = new Map<string, number>()
  private last: number | null = null
  constructor(readonly move: Move) {}
  /** The points as they came, not smoothed. Gives the checks that have been wrong for long enough. */
  frame(b: Body, both: Both, rest: Rest, t: number): Check[] {
    if (this.last !== null && t - this.last > GAP_MS) this.since.clear()
    this.last = t
    return (PROPOSED[this.move] ?? []).filter((c) => {
      if (!c.wrong(b, both, rest)) { this.since.delete(c.id); return false }
      const from = this.since.get(c.id) ?? t
      this.since.set(c.id, from)
      return t - from >= LASTS_MS
    })
  }
}
