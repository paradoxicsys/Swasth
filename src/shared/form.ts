import type { ProposedChecks } from './checks.ts'
import { Coach, type Step } from './coach.ts'
import { moveFor, type MoveId } from './moves.ts'
import type { Limits } from './range.ts'
import { Smoother } from './smooth.ts'
import type { Exercise, Side } from './types.ts'

// Follows a movement in body points while it happens. It counts repetitions and notices a few simple
// things at once: too fast, leaning, a bent knee. Plain rules, no model writes the advice. It describes
// what the camera seems to see and stays silent when unsure.
// The limits were set on our own 3D figures filmed through MediaPipe (test/fixtures/figure-moves.json).
// They are the team's starting guesses. A physio has not reviewed them.

export type Move = MoveId | 'lunge' | 'pushup'
export const FORM_CUES = ['fast', 'high', 'upright', 'lean', 'shoulders', 'level', 'elbow', 'knee_bent', 'knees_close', 'heels', 'hips_low', 'hips_high', 'shallow'] as const
export type FormCue = (typeof FORM_CUES)[number]
/** The camera cannot judge anything until this is put right. */
export const VIEW_CUES = ['not_seen', 'head_not_seen', 'sideways', 'face_me', 'other_side'] as const
export type ViewCue = (typeof VIEW_CUES)[number]
/** `better`: said once when the last thing mentioned has been put right. */
export type Cue = FormCue | ViewCue | 'better'
export const isFormCue = (c: Cue): c is FormCue => (FORM_CUES as readonly string[]).includes(c)

// Every word of the name has to be known. "Wall squat" and "single-leg squat" are different exercises.
const PLAIN = 'bodyweight body weight air basic standard regular normal free'.split(' ')
const NAMES: ['squat' | 'lunge' | 'pushup', RegExp, string[]][] = [
  ['squat', /\bsquats?\b|स्क्व[ाॉ]ट्?स?|ಸ್ಕ್ವಾಟ್ಸ?್?/u, PLAIN],
  ['lunge', /\blunges?\b|लंज(?:ेस|ेज़|ेज)?|ಲಂಜಸ?್?/u, [...PLAIN, 'forward', 'reverse', 'static']],
  ['pushup', /\bpush ?ups?\b|पुश ?अप्?स?|ಪುಶ್ ?ಅಪ್ಸ?್?/u, [...PLAIN, 'knee', 'kneeling']],
]
export function moveOf(name: string | null): 'squat' | 'lunge' | 'pushup' | null {
  const text = (name ?? '').normalize('NFC').toLowerCase().replace(/[-_.,:()]+/g, ' ').replace(/\s+/g, ' ').trim()
  for (const [move, re, known] of NAMES) {
    if (re.test(text) && text.replace(re, ' ').split(' ').every((w) => !w || known.includes(w))) return move
  }
  return null
}
/**
 * What the camera can follow in this exercise. `drawn` is false when the user said that our figure is not
 * what they were shown: then our idea of the movement may not be theirs. Lunges and push-ups have no
 * figure and are offered only with ?debug=1, until they pass the test on real phones. The same goes for movements
 * measured on a foot or a head: they drift so much in the picture that somebody sitting still is counted.
 */
export function cameraMove(e: Exercise, all = false, drawn = true): Move | null {
  const id = drawn ? moveFor(e)?.id : null
  if (id) return id in RULES && (all || !RULES[id]!.drifts) ? id : null
  const move = e.hold_seconds || e.duration_seconds ? null : moveOf(e.name)
  return move && (all || move === 'squat') ? move : null
}

/** The camera can count this one. The picture list and the amounts show it. */
export const counts = (id: MoveId): boolean => id in RULES && !RULES[id]!.drifts

export interface Point { x: number; y: number; visibility: number }
const LEFT = { ear: 7, shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27, heel: 29, toe: 31 }
export type Joint = keyof typeof LEFT
export type Body = Record<Joint, Point>
export interface Both { l: Body; r: Body; nose: Point }
/** What this person looks like between repetitions. */
export interface Rest { flat: number | null; wide: number | null }

const deg = (r: number) => (r * 180) / Math.PI
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const angle = (a: Point, b: Point, c: Point) => {
  const d = Math.abs(deg(Math.atan2(a.y - b.y, a.x - b.x) - Math.atan2(c.y - b.y, c.x - b.x)))
  return d > 180 ? 360 - d : d
}
const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, visibility: Math.min(a.visibility, b.visibility) })
/** How far the line from `a` down to `b` is from hanging straight down. */
const swung = (a: Point, b: Point) => deg(Math.atan2(Math.abs(b.x - a.x), b.y - a.y))
/** The lines over the body are drawn from here on too. Whoever sees lines on themselves is not told that they cannot be seen. */
const SEEN = 0.5
const seen = (p: Point) => p.visibility >= SEEN && p.y > -0.02 && p.y < 1.02
/** At the upper edge the model only guesses where the shoulders are. Nothing about leaning or turning may be said from a guess. */
const whole = (p: Point) => seen(p) && p.y > 0.03
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!

const knee = (b: Body) => angle(b.hip, b.knee, b.ankle)
const arm = (b: Body) => angle(b.hip, b.shoulder, b.wrist)
const leg = (b: Body) => swung(b.hip, b.ankle)
const foot = (b: Body) => deg(Math.atan2(b.toe.y - b.heel.y, Math.abs(b.toe.x - b.heel.x)))
const trunk = (b: Body) => swung(b.shoulder, b.hip)
/** Which way the head faces, with 0 for the camera. The nose sits further forward than the ears are wide. */
const headTurn = ({ l, r, nose }: Both) => Math.abs(deg(Math.atan2(nose.x - (l.ear.x + r.ear.x) / 2, 0.665 * Math.abs(l.ear.x - r.ear.x) || 1e-6)))
const slope = (a: Point, b: Point) => deg(Math.atan2(a.y - b.y, Math.abs(a.x - b.x) || 1e-6))
/** Hips above (minus) or below (plus) the line from shoulder to knee. */
const sag = (b: Body) => {
  const span = b.knee.x - b.shoulder.x
  const line = b.shoulder.y + (span ? ((b.hip.x - b.shoulder.x) / span) * (b.knee.y - b.shoulder.y) : 0)
  return (b.hip.y - line) / (dist(b.shoulder, b.knee) || 1)
}

/** Where the camera has to be. */
export type View = 'side' | 'front' | 'head' | 'floor'
interface Rule {
  /** The number that shows the movement. */
  read: (b: Body, both: Both) => number
  /** A repetition leaves `rest`, passes `work` and comes back. `work` is about a third of the way, because many patients cannot go far. */
  rest: number
  work: number
  /** How much the number changes in a whole repetition of our figure. */
  range: number
  /** Out and back in less than 1.2 times this many seconds is too fast. */
  quickest: number
  /** `floor` is lying down or on hands and knees, seen from the side. */
  view: View
  needs: Joint[]
  /** Measured on a foot or a head, which is so small in the picture that drifting looks like a small movement. */
  drifts?: true
  /** Leaning over is part of the movement. */
  bent?: true
  faults?: [FormCue, (b: Body, both: Both, rest: Rest) => boolean][]
}
// Only what the counting itself needs. A phone that is a little close cuts off the shoulders, and the legs can still be followed.
// Whatever looks at another joint, such as leaning, stays silent while that one is not seen.
const LEG: Joint[] = ['hip', 'knee', 'ankle'], ARM: Joint[] = ['shoulder', 'wrist', 'hip'], FOOT: Joint[] = ['hip', 'knee', 'ankle', 'heel', 'toe']
const upright = (limit: number): [FormCue, (b: Body) => boolean] => ['upright', (b) => whole(b.shoulder) && trunk(b) > limit]

const RULES: Partial<Record<Move, Rule>> = {
  squat: {
    read: knee, rest: 150, work: 138, range: 81, quickest: 0.9, view: 'side', needs: LEG,
    faults: [
      ['lean', (b) => whole(b.shoulder) && trunk(b) > 55],
      // Flat feet measured up to 0.19 of the shin on our figure, so only a clear lift counts.
      ['heels', (b, _, r) => r.flat !== null && seen(b.heel) && seen(b.toe) && (b.toe.y - b.heel.y - r.flat) / (dist(b.knee, b.ankle) || 1) > 0.28],
    ],
  },
  sit_to_stand: { read: knee, rest: 105, work: 145, range: 90, quickest: 0.8, view: 'side', needs: LEG, bent: true },
  knee_extension: { read: knee, rest: 108, work: 122, range: 78, quickest: 0.9, view: 'side', needs: LEG, faults: [upright(25)] },
  heel_raise: { read: foot, rest: 9, work: 14, range: 20, quickest: 0.9, view: 'side', needs: FOOT, drifts: true },
  calf_raise: { read: foot, rest: 5, work: 11, range: 22, quickest: 0.9, view: 'side', needs: ['shoulder', ...FOOT], drifts: true, faults: [upright(18)] },
  hamstring_curl: { read: knee, rest: 158, work: 140, range: 84, quickest: 0.9, view: 'side', needs: LEG, faults: [upright(18), ['knees_close', (b) => swung(b.hip, b.knee) > 25]] },
  knee_raise: { read: (b) => swung(b.hip, b.knee), rest: 16, work: 32, range: 80, quickest: 0.9, view: 'side', needs: LEG, faults: [['high', (b) => swung(b.hip, b.knee) > 105], upright(18)] },
  hip_extension: { read: leg, rest: 7, work: 11, range: 21, quickest: 0.9, view: 'side', needs: LEG, faults: [upright(18), ['knee_bent', (b) => knee(b) < 145]] },
  hip_abduction: {
    read: leg, rest: 8, work: 13, range: 25, quickest: 0.9, view: 'front', needs: LEG,
    faults: [['upright', (_, { l, r }) => [l.shoulder, r.shoulder].every(whole) && seen(l.hip) && seen(r.hip) && swung(middle(l.shoulder, r.shoulder), middle(l.hip, r.hip)) > 13]],
  },
  arm_raise: { read: arm, rest: 30, work: 60, range: 156, quickest: 1, view: 'side', needs: ARM, faults: [upright(18), ['elbow', (b) => seen(b.elbow) && angle(b.shoulder, b.elbow, b.wrist) < 130]] },
  wall_walk: { read: arm, rest: 82, work: 100, range: 70, quickest: 0.9, view: 'side', needs: ARM },
  pendulum: { read: arm, rest: 52, work: 62, range: 45, quickest: 0.8, view: 'side', needs: ARM, bent: true },
  neck_turn: {
    read: (_, both) => headTurn(both), rest: 14, work: 22, range: 42, quickest: 1.05, view: 'head', needs: ['shoulder'], drifts: true,
    faults: [
      ['shoulders', (_, { l, r }, rest) => rest.wide !== null && Math.abs(l.shoulder.x - r.shoulder.x) < 0.8 * rest.wide],
      ['level', (_, { l, r }) => Math.abs(slope(l.ear, r.ear) - slope(l.shoulder, r.shoulder)) > 25 && Math.abs(l.ear.x - r.ear.x) > 0.25 * Math.abs(l.shoulder.x - r.shoulder.x)],
    ],
  },
  heel_slide: { read: knee, rest: 150, work: 132, range: 108, quickest: 0.9, view: 'floor', needs: LEG },
  ankle_pump: { read: (b) => angle(b.knee, b.ankle, b.toe), rest: 117, work: 109, range: 29, quickest: 0.8, view: 'floor', needs: FOOT, drifts: true },
  leg_raise: { read: leg, rest: 93, work: 99, range: 22, quickest: 1, view: 'floor', needs: LEG, faults: [['knee_bent', (b) => knee(b) < 110]] },
  bridge: { read: (b) => angle(b.shoulder, b.hip, b.knee), rest: 138, work: 150, range: 48, quickest: 0.8, view: 'floor', needs: ['shoulder', 'hip', 'knee'] },
  // The hands hide the knee, so this follows the hands from beside the hips up to the shin.
  // They start later than the knee and move faster.
  knee_to_chest: { read: (b, { l, r }) => (100 * dist(middle(l.wrist, r.wrist), b.hip)) / (dist(b.shoulder, b.hip) || 1), rest: 27, work: 37, range: 38, quickest: 0.5, view: 'floor', needs: ['shoulder', 'hip'] },
  // The arms take turns, so the one that reaches further is the one to follow.
  bird_dog: { read: (b, { l, r }) => Math.max(arm(b), ...[l, r].filter((x) => ARM.every((j) => seen(x[j]))).map(arm)), rest: 105, work: 125, range: 90, quickest: 0.9, view: 'floor', needs: ARM },
  // In a lunge both knees bend. In a step only one does.
  lunge: { read: (_, { l, r }) => Math.max(knee(l), knee(r)), rest: 150, work: 125, range: 70, quickest: 0.8, view: 'side', needs: LEG, faults: [['lean', (b) => whole(b.shoulder) && trunk(b) > 35]] },
  pushup: {
    read: (b) => angle(b.shoulder, b.elbow, b.wrist), rest: 148, work: 118, range: 85, quickest: 0.6, view: 'floor', needs: ['shoulder', 'elbow', 'wrist', 'hip', 'knee'],
    faults: [['hips_low', (b) => sag(b) > 0.09], ['hips_high', (b) => sag(b) < -0.13]],
  },
}

/** Everything that can be said about this movement, to load it ahead. */
export const cuesOf = (m: Move): Cue[] => ['fast', ...(RULES[m]!.faults ?? []).map(([cue]) => cue), 'shallow', 'better', 'not_seen', ...(({ side: ['sideways', 'other_side'], front: ['face_me'], head: ['head_not_seen', 'face_me'], floor: [] } as Record<View, ViewCue[]>)[RULES[m]!.view])]
/** What a comfortable range may be learned against. null for a foot or a head: they drift too much. */
export const limitsOf = (m: Move): Limits | null => { const r = RULES[m]!; return r.drifts ? null : { rest: r.rest, work: r.work, range: r.range } }
export const viewOf = (m: Move): View => RULES[m]!.view

// Shoulder width against trunk length: near 0 from the side, about 0.65 from the front.
const SIDE_ON = 0.4 // turned further than this, repetitions are counted but form is not judged
const FRONT_ON = 0.62 // and further than this, not even counted
const FACING = 0.4 // for movements seen from the front
// In degrees, from the points in depth (turn.ts): our figures measured 0 to 1 facing and 55 to 80 side-on. Only a clear
// difference counts, and only to ask somebody to turn. What is counted does not depend on it.
const NOT_SIDE = 30
const NOT_FRONT = 60
const HEAD_ON = 0.8 // shoulder width against the height from shoulders to ears: about 1.7 from the front
const GAP_MS = 1000 // unseen for longer than this, a repetition is not judged. A slow phone can miss half a second
const VIEW_AFTER_MS = 4000
const VIEW_EVERY_MS = 20_000
const VIEW_TIMES = 2
const ARRIVE_MS = 1500
/** Nothing counts until somebody has been at rest this long, so walking into place or sitting down is not a repetition. */
const SETTLE_MS = 500
/** A movement has to stand out from how much the reading shakes from one picture to the next. */
const SHAKE = 1.5
const SHAKE_DRIFT = 2.5
/** Out and back in less than this, or than this share of the quickest good movement, is a jump in the reading. */
const SHORTEST_MS = 350
const SHORTEST_SHARE = 0.45
/** With fewer than five pictures a second the times are too coarse, so a hurry has to be clearer. */
const COARSE_MS = 200
/** Smoothing shows the start of a movement about this much late. A mistake that began in that time is not made to wait. */
const LATE_MS = 160
/** The hold is left when the person is back this far towards rest, for this long. A dip shorter than that is no matter. */
const LEFT_SHARE = 0.5
const LEFT_MS = 500
/** A foot or a head drifts so much that it has to be nearly back, for longer, or a steady hold would be paused by mistake. */
const LEFT_SHARE_DRIFT = 0.25
const LEFT_DRIFT_MS = 2000
/** And taken up again when they are this far out once more, for this long. */
const BACK_SHARE = 0.65
const BACK_MS = 300
/** Out of the picture for this long is not one bad picture. It says nothing about whether they still hold. */
const UNSEEN_MS = 1000
/** A small attempt: at least this share of our figure's movement, and this many times what the person drifts at rest. */
const SMALL_SHARE = 0.2
const CLEAR = 5
const CLEAR_OF_DRIFT = 6
/** It goes that far for this long, and is back within this time. Anything longer is another way of sitting or standing. */
const SMALL_MS = 600
const SMALL_LONGEST_MS = 12_000
/** How far back to look for where this person rests, and the least that has to be known about it. */
const REST_MS = 12_000
const REST_KNOWN_MS = 1500
const REST_KNOWN = 8
const FAULT_MS = 350 // long enough not to be one bad picture, short enough to be said while it is happening
const SPEED_MS = 300
const PATH_MS = 600 // a slow phone has only one reading or none in the time above
const STILL_MS = 200 // readings nearer than this are too close to tell whether somebody is still
const SHOW_MS = 1600 // a word on the screen has to stay long enough to be read
const SHALLOWER = 0.25 // of the whole movement, short of the user's own first repetitions

export interface Hold { state: 'in' | 'left' | 'unseen'; ago: number }
export interface Seen {
  rep: boolean
  /** A movement too small to count has just ended. Never the same movement as a `rep`. `unsure`: it may be drift, so it is not spoken about. */
  small: 'clear' | 'unsure' | null
  /** The user has just arrived at the position to hold. */
  reached: boolean
  /** How long they had been there by then, in ms, because it takes a moment to be sure. */
  arrived: number
  /** While holding. `ago` is how long that has been so, because it takes a moment to be sure. */
  hold: Hold | null
  /** To be spoken now. */
  cue: Cue | null
  /** How to say it: see coach.ts. A view cue has none. */
  step: Step | null
  view: 'ok' | ViewCue
  /** To be shown now, whether or not it is spoken. */
  live: FormCue | null
  /** Proposed checks that no physio has approved. Only with ?debug=1, only shown, never spoken. */
  proposed?: string[]
  /** For tuning, with ?debug=1. */
  angle: number | null
  faults?: FormCue[]
}

/** One set of one exercise. Feed it body points as they arrive. */
export class FormTracker {
  private readonly rule: Rule
  private smoother = new Smoother()
  private at: 'wait' | 'top' | 'moving' = 'wait'
  private raw: number[] = []
  private value: number | null = null
  private path: { t: number; v: number }[] = []
  private left = 0
  private crossed: number | null = null
  private restedFrom: number | null = null
  private readings: number[] = []
  /** The latest readings of this person at rest. */
  private resting: number[] = []
  private worked = 0
  private steps = 0
  private rest: Rest = { flat: null, wide: null }
  private far = 0
  /** Where this person rests, to tell a small movement from drifting. */
  private quiet: { t: number; v: number }[] = []
  private held: { best: number; last: { t: number; v: number }[]; state: 'in' | 'left'; since: number | null; ok: number } | null = null
  private small: { from: number; ms: number; rep: boolean } | null = null
  private noticed = new Set<FormCue>()
  /** In this repetition something was out of sight that a mistake could have been seen in. So it proves nothing was put right. */
  private hidden = false
  private since = new Map<FormCue, number>()
  private shown: { cue: FormCue; until: number } | null = null
  private peaks: number[] = []
  private short = 0
  private lastGood: number | null = null
  private badSince: number | null = null
  private lastView = -Infinity
  private viewsSaid = 0
  private turned: number | null = null
  /** The same from the hips, for when the shoulders are not seen. */
  private hips: number | null = null
  private depth: number | null = null

  /** `before`: the same person, watched while they got ready. If they were at rest then, their first repetition counts. */
  constructor(readonly move: Move, readonly side: Side | null = null, before?: FormTracker, private readonly coach = new Coach(), limits: Limits | null = null, private readonly proposed: ProposedChecks | null = null) {
    const rule = RULES[move]
    if (!rule) throw new Error(`The camera cannot follow ${move}.`)
    this.rule = limits ? { ...rule, ...limits } : rule
    if (before?.move === move && before.at === 'top') {
      this.at = 'top'; this.smoother = before.smoother; this.rest = before.rest; this.readings = before.readings; this.resting = before.resting; this.quiet = before.quiet; this.value = before.value; this.raw = before.raw; this.turned = before.turned; this.depth = before.depth; this.lastGood = before.lastGood
    }
  }

  /**
   * `aspect` is width over height. `mayCue` is false while anyone is speaking: the screen still shows it.
   * `holding`: the session is in a hold, or waiting for the way back from one.
   * `away`: how far they are turned from the camera, see turn.ts.
   * `mayAdvise` is false when a cue about form would not be spoken, so that the coach does not think it was.
   */
  frame(points: Point[] | null, aspect: number, t: number, mayCue = true, holding = false, mayAdvise = mayCue, away: number | null = null): Seen {
    this.notice(away)
    if (!holding) this.held = null
    const both = this.sides(points && this.smoother.points(points, t), aspect)
    const view = both ? this.judgeView(both) : 'not_seen'
    const { rule } = this
    if (view !== 'ok' && !(view === 'sideways' && (this.turned ?? 0) <= FRONT_ON)) {
      return { rep: false, small: null, reached: false, arrived: 0, hold: this.holdUnseen(holding, t), cue: this.askView(both ? view : this.missing(), t, mayCue), view: both ? view : this.missing(), step: null, live: null, angle: null }
    }
    if (view === 'ok') this.badSince = null
    const turn = view === 'sideways' && this.at !== 'moving' ? this.askView(view, t, mayCue) : null
    if (this.lastGood !== null && t - this.lastGood > GAP_MS) this.restart()
    const before = this.lastGood ?? t
    this.lastGood = t

    const b = this.pick(both!)
    // The points are already smoothed. The middle of three drops a single wild reading that still gets through.
    const read = rule.read(b, both!)
    // Mistakes are looked for in the points as they came: they have to last a while anyway, and smoothing would only
    // show them later. How much the reading shakes is measured there too.
    const plain = this.sides(points, aspect)!
    this.readings = [...this.readings.slice(-39), rule.read(this.pick(plain), plain)]
    this.raw = [...this.raw.slice(-2), read]
    this.value = median(this.raw)
    this.path = [...this.path.filter((p) => t - p.t <= PATH_MS), { t, v: this.value }]
    const way = rule.work > rule.rest ? 1 : -1
    const judge = view === 'ok'
    let raised: FormCue[] = []
    let reached = false, arrived = 0
    let done: FormCue[] | null = null

    if (way * (this.value - rule.rest) <= 0) {
      if (this.at === 'moving') {
        if (judge) raised = this.watch(this.pick(plain), plain, t)
        done = this.finish(judge, t)
        // Judged by the whole repetition. The speed of the moment jumps when the reading shakes, and a slow phone sees too little of it.
        const step = t - before
        if (done && judge && t - this.left + (step > COARSE_MS ? step : 0) < 1200 * rule.quickest) raised.push('fast')
      }
      this.restedFrom ??= t
      if (this.at !== 'wait' || t - this.restedFrom >= SETTLE_MS) this.at = 'top'
      this.resting = [...this.resting.slice(-59), this.value]
      this.learn(b, both!)
      this.watch(this.pick(plain), plain, t)
    } else {
      this.restedFrom = null
      // Lying down for squats, or standing for push-ups, is somebody getting ready. Only the shoulders can show it.
      if (this.at === 'top' && (rule.bent || !whole(b.shoulder) || (rule.view === 'floor') === trunk(b) > 50)) {
        this.at = 'moving'
        this.left = t
        this.crossed = null
        this.steps = this.worked = 0
        this.far = this.value
        this.noticed.clear()
        this.hidden = false
        for (const [cue, from] of this.since) this.since.set(cue, Math.max(from, t - LATE_MS))
      }
      if (this.at === 'moving') {
        this.steps++
        this.hidden ||= !!rule.faults && (!whole(b.shoulder) || (rule.needs === ARM && !seen(b.elbow)))
        if (way * (this.value - rule.work) >= 0) this.worked++
        // Going out again from below the least that counts is arriving again.
        else this.crossed = null
        this.far = way > 0 ? Math.max(this.far, this.value) : Math.min(this.far, this.value)
        if (judge) raised = this.watch(this.pick(plain), plain, t)
        // There once they slow down, or soon after passing the least that counts.
        if (this.crossed === null && way * (this.value - rule.work) >= 0) this.crossed = t
        if (this.crossed !== null && this.crossed !== Infinity) {
          const from = this.earlier(t), still = !!from && Math.abs(this.value - from.v) < 0.08 * rule.range
          if (still || t - this.crossed >= ARRIVE_MS) { reached = true; arrived = still ? t - from.t : 0; this.crossed = Infinity }
        }
      }
    }
    if (done?.includes('shallow')) raised.push('shallow')
    for (const f of raised) this.noticed.add(f)
    const worst = FORM_CUES.find((f) => raised.includes(f)) ?? null
    if (worst) this.shown = { cue: worst, until: t + SHOW_MS }
    else if (this.shown && t > this.shown.until) this.shown = null
    const hold = holding ? this.hold(way, t) : null
    const out = { rep: !!done, small: this.attempt(way, t, t - before, !!done), reached, arrived, hold, view, live: this.shown?.cue ?? null, angle: this.value }
    const said = this.coach.next({ t, raised, done: done && { clean: judge && !this.hidden && !this.noticed.size }, mayCue: mayAdvise && !turn })
    const proposed = judge && this.proposed ? this.proposed.frame(this.pick(plain), plain, this.rest, t).map((c) => c.say) : null
    return { ...out, ...(proposed && { proposed }), cue: turn ?? (said === 'better' ? said : said?.cue ?? null), step: turn || !said ? null : said === 'better' ? 'short' : said.step, ...(done && { faults: FORM_CUES.filter((f) => this.noticed.has(f)) }) }
  }

  /**
   * Out from where this person rests and back, clearly further than they drift, without being a repetition.
   * It is measured from their own rest, because a small movement may never leave the resting limit of the rule.
   */
  private attempt(way: number, t: number, step: number, rep: boolean): Seen['small'] {
    const { rule, quiet } = this, v = this.value!
    if (this.small && rep) this.small.rep = true
    const known = quiet.length >= REST_KNOWN && quiet.at(-1)!.t - quiet[0]!.t >= REST_KNOWN_MS
    if (!known) { if (this.at === 'top') quiet.push({ t, v }); return null }
    const middle = median(quiet.map((p) => p.v)), drift = 1.48 * median(quiet.map((p) => Math.abs(p.v - middle)))
    const out = way * (v - middle), need = Math.max(SMALL_SHARE * rule.range, (rule.drifts ? CLEAR_OF_DRIFT : CLEAR) * drift)
    if (!this.small) {
      if (out > need / 2 && this.at !== 'wait') this.small = { from: t, ms: 0, rep }
      else this.quiet = [...quiet.filter((p) => t - p.t <= REST_MS), { t, v }]
      return null
    }
    if (out > need) this.small.ms += step
    if (t - this.small.from > SMALL_LONGEST_MS) { this.small = null; this.quiet = []; return null }
    if (out > need / 2) return null
    const { ms, rep: counted } = this.small
    this.small = null
    return counted || this.at === 'moving' || ms < SMALL_MS ? null : rule.drifts ? 'unsure' : 'clear'
  }

  /**
   * Whether somebody who reached the position is still there. It is measured between where this person rests and how
   * far out they were at their steadiest, so a smaller hold is as good as a large one.
   */
  private hold(way: number, t: number): Hold {
    const { rule } = this, v = this.value!
    const h = (this.held ??= { best: v, last: [], state: 'in', since: null, ok: t })
    h.last = [...h.last.filter((p) => t - p.t <= 800), { t, v }]
    const usual = median(h.last.map((p) => p.v))
    if (h.state === 'in' && way * (usual - h.best) > 0) h.best = usual
    h.ok = t
    const from = this.quiet.length >= REST_KNOWN ? median(this.quiet.map((p) => p.v)) : rule.rest, out = (v - from) / (h.best - from || 1e-6)
    const other = h.state === 'in' ? out < (rule.drifts ? LEFT_SHARE_DRIFT : LEFT_SHARE) : out > BACK_SHARE
    if (!other) { h.since = null; return { state: h.state, ago: 0 } }
    h.since ??= t
    const ago = t - h.since
    if (ago < (h.state !== 'in' ? BACK_MS : rule.drifts ? LEFT_DRIFT_MS : LEFT_MS)) return { state: h.state, ago: 0 }
    h.state = h.state === 'in' ? 'left' : 'in'
    h.since = null
    // When it may have been drift, no time is given back, or somebody who never left would hold too long.
    return { state: h.state, ago: rule.drifts ? 0 : ago }
  }
  private holdUnseen(holding: boolean, t: number): Hold | null {
    if (!holding) return null
    this.held ??= { best: this.value ?? this.rule.work, last: [], state: 'in', since: null, ok: t }
    this.held.since = null
    return t - this.held.ok >= UNSEEN_MS ? { state: 'unseen', ago: t - this.held.ok } : { state: this.held.state, ago: 0 }
  }

  /** How much the reading jumps from one picture to the next. */
  private shake(): number {
    const v = this.readings
    // Moving changes the reading steadily. Shaking goes back and forth, so only what does not add up is counted.
    return v.length < 8 ? 0 : median(v.slice(2).map((x, i) => Math.abs(x - 2 * v[i + 1]! + v[i]!))) / 2
  }

  /** At this angle repetitions can be counted. Facing the phone in an exercise seen from the side, they cannot. */
  get countable() { return (this.turned ?? 0) <= FRONT_ON }

  /** Only whether the camera can see enough. Counts nothing and says nothing. */
  look(points: Point[] | null, aspect: number, turn: number | null = null): Seen['view'] {
    this.notice(turn)
    const both = this.sides(points, aspect)
    return both ? this.judgeView(both) : this.missing()
  }

  /** Bending changes how the body lies in depth, so only between repetitions. */
  private notice(turn: number | null) {
    if (turn !== null && this.at !== 'moving') this.depth = this.depth === null ? turn : this.depth * 0.8 + turn * 0.2
  }
  private missing(): ViewCue { return this.rule.view === 'head' ? 'head_not_seen' : 'not_seen' }
  private sides(points: Point[] | null, aspect: number): Both | null {
    if (!points || points.length < 33) return null
    // Off the side of the picture is a guess, however sure the model sounds.
    const fix = (p: Point): Point => ({ x: p.x * aspect, y: p.y, visibility: p.x < -0.02 || p.x > 1.02 ? 0 : p.visibility })
    const body = (side: 0 | 1) => Object.fromEntries(Object.entries(LEFT).map(([j, i]) => [j, fix(points[i + side]!)])) as Body
    return { l: body(0), r: body(1), nose: fix(points[0]!) }
  }
  private enough(b: Body) { return this.rule.needs.every((j) => seen(b[j])) }
  private pick({ l, r }: Both): Body {
    if (this.side === 'left' || this.side === 'right') return this.side === 'left' ? l : r
    const sum = (b: Body) => this.rule.needs.reduce((n, j) => n + b[j].visibility, 0)
    return sum(l) >= sum(r) ? l : r
  }
  private judgeView(both: Both): Seen['view'] {
    const { l, r, nose } = both, { view } = this.rule
    if (view === 'head') {
      if (!seen(nose) || !seen(l.shoulder) || !seen(r.shoulder)) return 'head_not_seen'
      // Judged between repetitions, so that shoulders turning along with the head are still noticed.
      if (this.at === 'moving') return 'ok'
      const tall = middle(l.shoulder, r.shoulder).y - middle(l.ear, r.ear).y
      return Math.abs(l.shoulder.x - r.shoulder.x) < HEAD_ON * tall ? 'face_me' : 'ok'
    }
    const b = this.pick(both)
    if (!this.enough(b)) return view === 'side' && (this.side === 'left' || this.side === 'right') && this.enough(b === l ? r : l) ? 'other_side' : 'not_seen'
    // The far leg is only a guess, however sure it is, when the other side is clearly the near one.
    const other = b === l ? r : l, sure = (x: Body) => this.rule.needs.reduce((n, j) => n + x[j].visibility, 0) / this.rule.needs.length
    if (view === 'side' && (this.side === 'left' || this.side === 'right') && !seen(b.shoulder) && whole(other.shoulder) && this.enough(other) && sure(other) - sure(b) > 0.2) return 'other_side'
    if (this.move === 'lunge' && ![l, r].every((x) => seen(x.knee) && seen(x.ankle))) return 'not_seen'
    if (view === 'floor') return 'ok'
    // Judged between repetitions: bending changes how wide the shoulders look.
    // Somebody who turns side-on hides the far shoulder, and what was measured while they faced the phone is out of date.
    if (this.at !== 'moving' && !(whole(l.shoulder) && whole(r.shoulder))) {
      // The hips still show it: about half as far apart as the shoulders, next to the lower leg. One odd picture decides nothing.
      const wide = seen(l.hip) && seen(r.hip) ? (2 * Math.abs(l.hip.x - r.hip.x)) / (dist(b.knee, b.ankle) || 1) : null
      if (wide !== null) this.hips = this.hips === null ? wide : this.hips * 0.8 + wide * 0.2
      // For somebody who should face the phone, narrow hips mean that they stand side-on. In the other exercises, wide ones that they face it.
      this.turned = this.hips !== null && (view === 'front' ? this.hips < FACING : this.hips > FRONT_ON) ? this.hips : null
    }
    else if (this.at !== 'moving') {
      const front = Math.abs(l.shoulder.x - r.shoulder.x) / (dist(b.shoulder, b.hip) || 1)
      this.turned = this.turned === null ? front : this.turned * 0.8 + front * 0.2
    }
    // Facing away stops the counting, so in depth it is only asked for before the start.
    if (view === 'front') return (this.turned !== null && this.turned < FACING) || (this.at === 'wait' && this.depth !== null && this.depth > NOT_FRONT) ? 'face_me' : 'ok'
    return (this.turned !== null && this.turned > SIDE_ON) || (this.depth !== null && this.depth < NOT_SIDE) ? 'sideways' : 'ok'
  }

  private learn(b: Body, { l, r }: Both) {
    // Only from somebody who is still. The start of a movement is not what they look like at rest.
    if (this.rest.wide !== null && Math.abs(this.value! - (this.earlier(this.path.at(-1)!.t) ?? this.path[0]!).v) > 0.04 * this.rule.range) return
    const smooth = (was: number | null, now: number) => (was === null ? now : (was + now) / 2)
    if (seen(b.heel) && seen(b.toe)) this.rest.flat = smooth(this.rest.flat, b.toe.y - b.heel.y)
    this.rest.wide = smooth(this.rest.wide, Math.abs(l.shoulder.x - r.shoulder.x))
  }

  /** The reading a moment ago, to see whether somebody is still: about 0.3 s, or the nearest there is on a slow phone. */
  private earlier(t: number) {
    return this.path.find((p) => t - p.t <= SPEED_MS && t - p.t >= STILL_MS) ?? this.path.findLast((p) => t - p.t >= STILL_MS)
  }

  /** What is going wrong at this moment. */
  private watch(b: Body, both: Both, t: number): FormCue[] {
    const out: FormCue[] = []
    for (const [cue, wrong] of this.rule.faults ?? []) {
      if (!wrong(b, both, this.rest)) { this.since.delete(cue); continue }
      const from = this.since.get(cue) ?? t
      this.since.set(cue, from)
      if (t - from >= FAULT_MS) out.push(cue)
    }
    return out
  }

  /** null when it was too small to be a repetition. */
  private finish(judge: boolean, t: number): FormCue[] | null {
    const { rule } = this, way = rule.work > rule.rest ? 1 : -1
    if (way * (this.far - rule.work) < 0 || this.steps < 2 || this.worked < 2 || t - this.left < Math.max(SHORTEST_MS, 1000 * SHORTEST_SHARE * rule.quickest)) return null
    if (Math.abs(this.far - median(this.resting)) < (rule.drifts ? SHAKE_DRIFT : SHAKE) * this.shake()) return null
    if (!judge) return []
    const less = this.peaks.length >= 3 && way * (median(this.peaks.slice(0, 3)) - this.far) > SHALLOWER * rule.range
    this.short = less ? this.short + 1 : 0
    this.peaks.push(this.far)
    // One smaller repetition can be a slip, so this needs two in a row.
    return this.short === 2 ? ['shallow'] : []
  }

  private askView(view: ViewCue | 'ok', t: number, mayCue: boolean): ViewCue | null {
    this.badSince ??= t
    if (view === 'ok' || !mayCue || this.viewsSaid >= VIEW_TIMES || t - this.badSince < VIEW_AFTER_MS || t - this.lastView < VIEW_EVERY_MS) return null
    this.lastView = t
    this.viewsSaid++
    return view
  }
  private restart() { this.at = 'wait'; this.quiet = []; this.small = null; this.restedFrom = null; this.value = null; this.raw = []; this.path = []; this.since.clear(); this.shown = null }
}

const STEADY_MS = 400

/** What to show before the counting starts. A new answer has to last a moment, so the words do not flicker. */
export class ViewCheck {
  private form: FormTracker
  private next: Seen['view'] | null = null
  private since = 0
  private shown: Seen['view'] | null = null

  constructor(readonly move: Move, side: Side | null = null) { this.form = new FormTracker(move, side) }

  get countable() { return this.form.countable }

  frame(points: Point[] | null, aspect: number, t: number, turn: number | null = null): Seen['view'] | null {
    const view = this.form.look(points, aspect, turn)
    if (view !== this.next) { this.next = view; this.since = t }
    if (t - this.since >= STEADY_MS) this.shown = view
    return this.shown
  }
}
