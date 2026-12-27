import type { Exercise } from './types.ts'

// Counts repetitions and notices a few simple things from body points. Plain rules, no model
// writes the advice. It describes what the camera seems to see and stays silent when unsure.
// The limits below are the team's starting guesses. A physio has not reviewed them.

export type Move = 'squat' | 'lunge' | 'pushup'
export const FORM_CUES = ['heels', 'lean', 'hips_low', 'hips_high', 'fast', 'shallow'] as const
export type FormCue = (typeof FORM_CUES)[number]
/** The camera cannot judge anything until this is put right. */
export type ViewCue = 'not_seen' | 'sideways'
export type Cue = FormCue | ViewCue

/** Moves offered to everyone. The others are offered only with ?debug=1, until they pass the test on real phones. */
export const READY_MOVES: ReadonlySet<Move> = new Set(['squat'])

// Every word of the name has to be known. "Wall squat" and "single-leg squat" are different exercises.
const PLAIN = 'bodyweight body weight air basic standard regular normal free'.split(' ')
const NAMES: [Move, RegExp, string[]][] = [
  ['squat', /\bsquats?\b|स्क्व[ाॉ]ट्?स?|ಸ್ಕ್ವಾಟ್ಸ?್?/u, PLAIN],
  ['lunge', /\blunges?\b|लंज(?:ेस|ेज़|ेज)?|ಲಂಜಸ?್?/u, [...PLAIN, 'forward', 'reverse', 'static']],
  ['pushup', /\bpush ?ups?\b|पुश ?अप्?स?|ಪುಶ್ ?ಅಪ್ಸ?್?/u, [...PLAIN, 'knee', 'kneeling']],
]
export function moveOf(name: string | null): Move | null {
  const text = (name ?? '').normalize('NFC').toLowerCase().replace(/[-_.,:()]+/g, ' ').replace(/\s+/g, ' ').trim()
  for (const [move, re, known] of NAMES) {
    if (re.test(text) && text.replace(re, ' ').split(' ').every((w) => !w || known.includes(w))) return move
  }
  return null
}
/** Holds and timed exercises are paced by the app, so there is nothing for the camera to count. */
export const cameraMove = (e: Exercise, all = false): Move | null => {
  const move = e.hold_seconds || e.duration_seconds ? null : moveOf(e.name)
  return move && (all || READY_MOVES.has(move)) ? move : null
}

export interface Point { x: number; y: number; visibility: number }
const LEFT = { shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27, heel: 29, toe: 31 }
type Joint = keyof typeof LEFT
type Body = Record<Joint, Point>

const RULES = {
  // `up` and `down` are the joint angles that begin and make a repetition. `quick` is the time spent below `up`.
  squat: { up: 150, down: 138, quick: 1000, lean: 55, needs: ['shoulder', 'hip', 'knee', 'ankle'] },
  lunge: { up: 150, down: 125, quick: 1000, lean: 35, needs: ['shoulder', 'hip', 'knee', 'ankle'] },
  pushup: { up: 148, down: 118, quick: 800, lean: Infinity, needs: ['shoulder', 'elbow', 'wrist', 'hip', 'knee'] },
} satisfies Record<Move, { up: number; down: number; quick: number; lean: number; needs: Joint[] }>

const SEEN = 0.6
const HEEL_LIFT = 0.12 // of the shin's length
const HIPS_LOW = 0.09 // of the distance from shoulder to knee
const HIPS_HIGH = 0.13
const SHALLOWER = 20 // degrees short of the user's own first repetitions
// Shoulder width against trunk length: near 0 from the side, about 0.8 from the front.
const SIDE_ON = 0.4 // turned further than this, repetitions are counted but form is not judged
const FRONT_ON = 0.62 // and further than this, not even counted
const GAP_MS = 600 // unseen for longer than this, a repetition is not judged
const VIEW_AFTER_MS = 4000
const VIEW_EVERY_MS = 20_000
const VIEW_TIMES = 2
const CUE_EVERY_MS = 8000

const deg = (r: number) => (r * 180) / Math.PI
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const angle = (a: Point, b: Point, c: Point) => {
  const d = Math.abs(deg(Math.atan2(a.y - b.y, a.x - b.x) - Math.atan2(c.y - b.y, c.x - b.x)))
  return d > 180 ? 360 - d : d
}
const seen = (p: Point) => p.visibility >= SEEN && p.y > -0.02 && p.y < 1.02
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!

export interface Seen { rep: boolean; cue: Cue | null; view: 'ok' | ViewCue; /** For tuning, with ?debug=1. */ angle: number | null; faults?: FormCue[] }

/** One set of one exercise. Feed it body points as they arrive. */
export class FormTracker {
  private at: 'wait' | 'top' | 'moving' = 'wait'
  private angle: number | null = null
  private lean = 0
  private flat: number | null = null
  private began = 0
  private lastTop = 0
  private lastGood: number | null = null
  private badSince: number | null = null
  private lastView = -Infinity
  private viewsSaid = 0
  private turned = 0
  private lastCue = -Infinity
  private worst = { angle: 180, lean: 0, heel: 0, low: 0, high: 0 }
  private depths: number[] = []
  private streak = new Map<FormCue, number>()

  constructor(readonly move: Move) {}

  /** `aspect` is width over height. `mayCue` is false while anyone is speaking: the cue then waits for a later repetition. */
  frame(points: Point[] | null, aspect: number, t: number, mayCue = true): Seen {
    const both = this.sides(points, aspect)
    const view = both ? this.judgeView(both) : 'not_seen'
    if (view === 'not_seen' || this.turned > FRONT_ON) return this.unseen(view === 'ok' ? 'sideways' : view, t, mayCue)
    if (view === 'ok') this.badSince = null
    const turn = view === 'sideways' && this.at !== 'moving' ? this.askView(view, t, mayCue) : null
    if (this.lastGood !== null && t - this.lastGood > GAP_MS) this.restart()
    this.lastGood = t

    const b = this.near(both!)
    const rule = RULES[this.move]
    const smooth = (was: number | null, now: number) => (was === null ? now : (was + now) / 2)
    this.angle = smooth(this.angle, this.bend(both!, b))
    const lean = deg(Math.atan2(Math.abs(b.shoulder.x - b.hip.x), b.hip.y - b.shoulder.y))
    this.lean = smooth(this.lean, lean)

    if (this.angle >= rule.up) {
      const done = this.at === 'moving' ? this.finish(t) : null
      this.at = 'top'
      this.lastTop = t
      if (seen(b.heel) && seen(b.toe)) this.flat = smooth(this.flat, b.toe.y - b.heel.y)
      if (!done) return { rep: false, cue: turn, view, angle: this.angle }
      return { rep: true, cue: this.choose(done, t, mayCue && !turn) ?? turn, view, angle: this.angle, faults: done }
    }
    // Lying down for squats, or standing for push-ups, is somebody getting ready.
    if (this.at === 'top' && (this.move === 'pushup') === lean > 50) {
      this.at = 'moving'
      this.began = this.lastTop
      this.worst = { angle: 180, lean: 0, heel: 0, low: 0, high: 0 }
    }
    if (this.at === 'moving') this.watch(b)
    return { rep: false, cue: null, view, angle: this.angle }
  }

  /** Only whether the camera can see enough. Counts nothing and says nothing. */
  look(points: Point[] | null, aspect: number): Seen['view'] {
    const both = this.sides(points, aspect)
    return both ? this.judgeView(both) : 'not_seen'
  }

  private sides(points: Point[] | null, aspect: number): Body[] | null {
    return points && points.length >= 33 ? ([0, 1] as const).map((side) => this.body(points, side, aspect)) : null
  }
  private body(points: Point[], side: 0 | 1, aspect: number): Body {
    return Object.fromEntries(Object.entries(LEFT).map(([j, i]) => {
      const p = points[i + side]!
      // Off the side of the picture is a guess, however sure the model sounds.
      return [j, { x: p.x * aspect, y: p.y, visibility: p.x < -0.02 || p.x > 1.02 ? 0 : p.visibility }]
    })) as Body
  }
  private near([l, r]: Body[]): Body {
    const sum = (b: Body) => RULES[this.move].needs.reduce((n, j) => n + b[j].visibility, 0)
    return sum(l!) >= sum(r!) ? l! : r!
  }
  private judgeView(both: Body[]): Seen['view'] {
    const b = this.near(both)
    if (!RULES[this.move].needs.every((j) => seen(b[j]))) return 'not_seen'
    if (this.move === 'lunge' && !both.every((x) => seen(x.knee) && seen(x.ankle))) return 'not_seen'
    // Judged between repetitions: bending changes how wide the shoulders look.
    if (this.move !== 'pushup' && this.at !== 'moving') {
      const front = Math.abs(both[0]!.shoulder.x - both[1]!.shoulder.x) / (dist(b.shoulder, b.hip) || 1)
      this.turned = this.turned ? this.turned * 0.8 + front * 0.2 : front
    }
    return this.turned > SIDE_ON ? 'sideways' : 'ok'
  }
  private bend(both: Body[], b: Body): number {
    if (this.move === 'pushup') return angle(b.shoulder, b.elbow, b.wrist)
    if (this.move === 'squat') return angle(b.hip, b.knee, b.ankle)
    // In a lunge both knees bend. In a step only one does.
    return Math.max(...both.map((x) => angle(b.hip, x.knee, x.ankle)))
  }

  private watch(b: Body) {
    const w = this.worst
    w.angle = Math.min(w.angle, this.angle!)
    w.lean = Math.max(w.lean, this.lean)
    if (this.flat !== null && seen(b.heel) && seen(b.toe)) w.heel = Math.max(w.heel, (b.toe.y - b.heel.y - this.flat) / (dist(b.knee, b.ankle) || 1))
    if (this.move === 'pushup') {
      const span = b.knee.x - b.shoulder.x
      const line = b.shoulder.y + (span ? ((b.hip.x - b.shoulder.x) / span) * (b.knee.y - b.shoulder.y) : 0)
      const off = (b.hip.y - line) / (dist(b.shoulder, b.knee) || 1)
      w.low = Math.max(w.low, off)
      w.high = Math.max(w.high, -off)
    }
  }

  /** null when it was too small to be a repetition. */
  private finish(t: number): FormCue[] | null {
    const w = this.worst
    const rule = RULES[this.move]
    if (w.angle > rule.down) return null
    if (this.turned > SIDE_ON) return []
    const faults: FormCue[] = []
    if (this.move === 'squat' && w.heel > HEEL_LIFT) faults.push('heels')
    if (w.lean > rule.lean) faults.push('lean')
    if (w.low > HIPS_LOW) faults.push('hips_low')
    if (w.high > HIPS_HIGH) faults.push('hips_high')
    if (t - this.began < rule.quick) faults.push('fast')
    if (this.move === 'squat' && this.depths.length >= 3 && w.angle - median(this.depths.slice(0, 3)) > SHALLOWER) faults.push('shallow')
    this.depths.push(w.angle)
    return faults
  }

  /** One repetition can be a slip or a bad reading, so a cue needs two in a row. */
  private choose(faults: FormCue[], t: number, mayCue: boolean): Cue | null {
    for (const f of FORM_CUES) this.streak.set(f, faults.includes(f) ? (this.streak.get(f) ?? 0) + 1 : 0)
    if (!mayCue || t - this.lastCue < CUE_EVERY_MS) return null
    const cue = FORM_CUES.find((f) => this.streak.get(f)! >= 2) ?? null
    if (cue) { this.lastCue = t; this.streak.set(cue, 0) }
    return cue
  }

  private unseen(view: ViewCue, t: number, mayCue: boolean): Seen {
    return { rep: false, cue: this.askView(view, t, mayCue), view, angle: null }
  }
  private askView(view: ViewCue, t: number, mayCue: boolean): ViewCue | null {
    this.badSince ??= t
    if (!mayCue || this.viewsSaid >= VIEW_TIMES || t - this.badSince < VIEW_AFTER_MS || t - this.lastView < VIEW_EVERY_MS) return null
    this.lastView = t
    this.viewsSaid++
    return view
  }
  private restart() { this.at = 'wait'; this.angle = null; this.lean = 0; this.streak.clear() }
}

const STEADY_MS = 400

/** What to show before the counting starts. A new answer has to last a moment, so the words do not flicker. */
export class ViewCheck {
  private form: FormTracker
  private next: Seen['view'] | null = null
  private since = 0
  private shown: Seen['view'] | null = null

  constructor(readonly move: Move) { this.form = new FormTracker(move) }

  frame(points: Point[] | null, aspect: number, t: number): Seen['view'] | null {
    const view = this.form.look(points, aspect)
    if (view !== this.next) { this.next = view; this.since = t }
    if (t - this.since >= STEADY_MS) this.shown = view
    return this.shown
  }
}
