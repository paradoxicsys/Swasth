import { createSession, reduce, summarise, type Line, type LogEntry, type Session, type SessionEvent } from '../src/shared/engine.ts'
import { FormTracker, type Cue, type Move, type Point, type Seen } from '../src/shared/form.ts'
import { LIBRARY } from '../src/shared/library.ts'
import { confirmPlan } from '../src/shared/plan.ts'
import { frameOf, type Frame } from '../src/shared/record.ts'
import { samplePlan } from '../src/shared/sample.ts'
import type { Side } from '../src/shared/types.ts'
import drawn from './fixtures/figure-moves.json' with { type: 'json' }
import real from './fixtures/real-moves.json' with { type: 'json' }
import { shaker } from './shaker.ts'

// One way to play a movement through the rules, for tests and for scripts/score-final.ts.
// It has three parts: what the person does (Doing), what the camera makes of it (Looks), and who is listening:
// the tracker alone (track) or the tracker and the session together, as on a phone (live).
// The figures are ours. Nothing measured with them says how well it works for people.

export type Figure = keyof typeof drawn.moves
export const FIGURES = Object.keys(drawn.moves) as Figure[]
/** Followed only with ?debug=1. */
export const DRIFTS = /heel_raise|calf_raise|ankle_pump|neck_turn/
export const FOLLOWED = FIGURES.filter((f) => !DRIFTS.test(f))
export const DEBUG_ONLY = FIGURES.filter((f) => DRIFTS.test(f))
export const partsOf = (f: Figure) => { const [who, move, side] = f.split(' ') as [string, Move, 'right' | 'both']; return { who, move, side } }

/** Where they are: `at` 0 to 1 through a whole repetition, there and back. `share`: how large they do it. */
export interface Where { at: number; share?: number }
/** `t` ms from the beginning. null: out of the picture. */
export type Doing = (t: number, s?: Session) => Where | null

const LEAD = 2500, REP = 5600, TAIL = 1200
const nth = <T,>(x: T | T[], i: number) => (Array.isArray(x) ? x[i % x.length]! : x)
/** How far through its repetition a figure is furthest out. */
const TOPS = new Map<Figure, number>()
export function top(f: Figure) {
  if (!TOPS.has(f)) {
    const frames = drawn.moves[f] as number[][], far = frames.map((v) => v.reduce((a, x, c) => (c % 3 === 2 ? a : a + (x - frames[0]![c]!) ** 2), 0))
    TOPS.set(f, far.indexOf(Math.max(...far)) / frames.length)
  }
  return TOPS.get(f)!
}

/** Where in its repetition a figure is first (or, on the way back, last) this far out. The figures rest a little at both ends. */
export function passes(f: Figure, share: number, back = false) {
  const frames = drawn.moves[f] as number[][], far = frames.map((v) => Math.sqrt(v.reduce((a, x, c) => (c % 3 === 2 ? a : a + (x - frames[0]![c]!) ** 2), 0))), there = (x: number) => x >= share * Math.max(...far)
  return (back ? far.findLastIndex(there) : far.findIndex(there)) / frames.length
}

export interface Reps { n?: number; /** How long each takes. A list is gone through in turn, and so is `share`. */ rep?: number | number[]; share?: number | number[]; lead?: number; tail?: number; /** Stops part of the way through every repetition. */ pause?: { at: number; ms: number }; /** At rest between two. */ between?: number }
export function reps({ n = 6, rep = REP, share = 1, lead = LEAD, tail = TAIL, pause, between = 0 }: Reps = {}): { doing: Doing; until: number; ends: number[] } {
  const starts = [lead], ends: number[] = []
  for (let i = 0; i < n; i++) { ends.push(starts[i]! + nth(rep, i) + (pause?.ms ?? 0)); starts.push(ends[i]! + between) }
  const doing: Doing = (t) => {
    const i = t < lead ? -1 : starts.findLastIndex((x) => t >= x)
    if (i < 0 || i >= n || t >= ends[i]!) return { at: 0 }
    const long = nth(rep, i), into = t - starts[i]!, stop = pause ? pause.at * long : Infinity
    return { at: (into < stop ? into : into < stop + pause!.ms ? stop : into - pause!.ms) / long, share: nth(share, i) }
  }
  return { doing, until: ends.at(-1)! + tail, ends }
}
export const still: Doing = () => ({ at: 0 })

const ARRIVE = 1500
/** When the figure in a hold has arrived. */
export const ARRIVED = LEAD + ARRIVE
/** One hold after another, as large as `share`. `out(t, s)`: how far through the way out they are, 0 to 1, `t` ms after they first arrived. */
export function holds(f: Figure, out: (t: number, s?: Session) => number | null, share = 1): Doing {
  return (t, s) => {
    const k = t < LEAD ? 0 : t < ARRIVED ? (t - LEAD) / ARRIVE : out(t - ARRIVED, s)
    return k === null ? null : { at: k * top(f), share }
  }
}
const returning = (s?: Session) => s?.phase === 'exercising' && s.cue === 'return'
/** Holds until the session says that the time is over, comes back, and starts again after a rest. */
export const kept = (rest = 2000) => { let back = -1; return (t: number, s?: Session) => {
  if (returning(s) && back < 0) back = t
  if (back < 0) return 1
  const u = t - back - 1000 - rest
  if (u < 0) return Math.max(0, 1 - (t - back) / 1000)
  if (u >= ARRIVE) { back = -1; return 1 }
  return u / ARRIVE
} }
/** Back after `after` ms, over 0.4 s. With `gone`, out again that many ms later. */
export const leaves = (after: number, gone = Infinity, to = 0) => (t: number, s?: Session) =>
  returning(s) ? 0 : t < after ? 1 : t < after + 400 ? 1 - ((1 - to) * (t - after)) / 400 : t < after + gone ? to : Math.min(1, to + (t - after - gone) / 400)
export const dips = (after: number, ms = 350, to = 0.2) => (t: number, s?: Session) => (returning(s) ? 0 : t > after && t < after + ms ? to : 1)
export const vanishes = (after: number, gone = Infinity) => (t: number, s?: Session) => (t > after && t < after + gone ? null : returning(s) ? 0 : 1)

export interface Looks {
  /** Between two pictures. 77 ms is 13 a second. */
  step?: number
  /** When the first picture is taken. */
  start?: number
  /** The time between pictures varies by up to this share of `step`, both ways. */
  uneven?: number
  /** No picture at all for `ms`, once in every `every` ms. */
  freeze?: { every: number; ms: number }
  /** Shaking, as a share of the picture: 0.005 is half a percent. `from`: how much of it is carried over to the next picture. */
  size?: number
  from?: number
  seed?: number
  /** How much more one body point shakes than the others, by its number. */
  more?: (joint: number) => number
  /** `way`: facing the other way. `side`: the same exercise done with the other side of the body. */
  mirror?: 'way' | 'side'
  /** Changes slowly over the run: how large they look, and how far to the side they are. */
  nearer?: (t: number) => number
  aside?: (t: number) => number
  /** In this share of the pictures the model is unsure of a body point, each on its own. */
  flicker?: number
  /** In this share of the pictures a body point is somewhere else, up to a fifth of the picture away. */
  jump?: number
  /** Keep the body points too, as ?debug=1 does. */
  save?: boolean
}
/** Made-up numbers from 0 to 1, the same on every run. */
function dice(seed: number) { let s = (seed * 104_729 + 12_345) % 2147483647; const one = () => (s = (s * 48271) % 2147483647) / 2147483647; for (let i = 0; i < 9; i++) one(); return one }
const SWAP = (j: number) => (j < 7 ? j : j % 2 ? j + 1 : j - 1)
const empty = (visibility = 0): Point[] => Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility }))

/** The picture part that does not depend on where the points come from. */
function lens({ size = 0, from = 0, seed = 1, more, mirror, nearer, aside, flicker = 0, jump = 0 }: Looks) {
  const shake = shaker(seed, size, from), chance = dice(seed)
  return (v: readonly number[], joints: readonly number[], t: number, rest = 0): Point[] => {
    const ps = empty(rest)
    joints.forEach((j, k) => {
      const by = size ? more?.(j) ?? 1 : 0
      let x = v[k * 3]! + (size && by * shake(k * 3)), y = v[k * 3 + 1]! + (size && by * shake(k * 3 + 1)), visibility = v[k * 3 + 2]!
      if (nearer) { const z = nearer(t); x = 0.5 + (x - 0.5) * z; y = 0.5 + (y - 0.5) * z }
      if (aside) x += aside(t)
      if (mirror) x = 1 - x
      if (flicker && chance() < flicker) visibility = Math.min(visibility, 0.4)
      if (jump && chance() < jump) { x += 0.4 * chance() - 0.2; y += 0.4 * chance() - 0.2 }
      ps[mirror === 'side' ? SWAP(j) : j] = { x, y, visibility }
    })
    return ps
  }
}
/** Every time a picture is taken, from `start` to `until`. */
function* clock({ step = 77, start = 0, uneven = 0, seed = 1, freeze }: Looks, until: number) {
  const chance = dice(seed + 1)
  for (let t = start; t < until; t += step * (1 + (uneven && uneven * (2 * chance() - 1)))) if (!freeze || t % freeze.every < freeze.every - freeze.ms) yield t
}
/** What the camera sees of a figure. */
function eye(f: Figure, looks: Looks) {
  const frames = drawn.moves[f] as number[][], rest = frames[0]!, see = lens(looks)
  return (w: Where | null, t: number): Point[] | null => {
    const u = (w?.at ?? 0) * frames.length, i = Math.min(frames.length - 1, Math.floor(u)), a = frames[i]!, b = frames[(i + 1) % frames.length]!, share = w?.share ?? 1
    // The shaking goes on while they are out of the picture, so that what comes after is the same.
    const ps = see(a.map((x, c) => { const y = x + (b[c]! - x) * (u - i); return c % 3 === 2 ? y : rest[c]! + (y - rest[c]!) * share }), drawn.joints, t)
    return w && ps
  }
}
const sideOf = (side: Side | null, mirror: Looks['mirror']): Side | null => (mirror === 'side' && side === 'right' ? 'left' : side)

export interface Track {
  reps: number[]
  small: { t: number; what: 'clear' | 'unsure' }[]
  cues: { t: number; cue: Cue }[]
  reached: number[]
  /** Pictures, and those in which the rules had enough to go by. */
  pictures: number
  ok: number
  /** For score-recording.ts, as ?debug=1 would have saved it. */
  saved: Frame[]
}
const collect = (): Track => ({ reps: [], small: [], cues: [], reached: [], pictures: 0, ok: 0, saved: [] })
function take(o: Track, r: Seen, t: number) {
  if (r.rep && r.small) throw new Error('one movement gave two results')
  o.pictures++
  if (r.view === 'ok') o.ok++
  if (r.rep) o.reps.push(t)
  if (r.small) o.small.push({ t, what: r.small })
  if (r.cue) o.cues.push({ t, cue: r.cue })
  if (r.reached) o.reached.push(t)
}

/** The tracker alone, with nobody speaking. */
export function track(f: Figure, doing: Doing, until: number, looks: Looks = {}): Track {
  const { move, side } = partsOf(f), whose = sideOf(side, looks.mirror), form = new FormTracker(move, whose), see = eye(f, looks), out = collect()
  for (const t of clock(looks, until)) {
    const p = see(doing(t), t)
    if (looks.save) out.saved.push(frameOf({ t, aspect: drawn.aspect, move, side: whose, phase: 'exercising', set: '0:1:false', holding: false }, p))
    take(out, form.frame(p, drawn.aspect, t), t)
  }
  return out
}

export const TRUTH = { squat: 5, pushup: 3 } as const
/** Two real people, with shaking added to what the camera saw. With `step`, pictures are left out to be that far apart. */
export function person(move: keyof typeof TRUTH, looks: Looks = {}): Track {
  const { aspect, joints, frames } = real[move], form = new FormTracker(move), see = lens(looks), out = collect()
  let next = -Infinity
  for (const [t, ...v] of frames as number[][]) {
    if (t! < next) continue
    if (looks.step) next = Math.max(next + looks.step, t! + looks.step / 2)
    const p = see(v, joints, t!, 0.95)
    if (looks.save) out.saved.push(frameOf({ t: t!, aspect, move, side: null, phase: 'exercising', set: '0:1:false', holding: false }, p))
    take(out, form.frame(p, aspect, t!), t!)
  }
  return out
}

export interface Sheet { reps?: number; sets?: number; hold?: number | null; rest?: number | null }
export function session(move: Move, side: Side | null, { reps: repetitions = 10, sets = 1, hold = null, rest = null }: Sheet = {}): Session {
  const plan = samplePlan(), name = LIBRARY.find((m) => m.id === move)?.name ?? move
  plan.exercises = [{ ...plan.exercises[0]!, name, side, repetitions, sets, hold_seconds: hold, duration_seconds: null, rest_seconds: rest, instruction_text: null, precautions_text: null, source_text: null, spoken: {} }]
  const go = (s: Session, e: SessionEvent) => reduce(s, e, 0)
  return go(go(createSession(confirmPlan(plan, 1)), { type: 'START' }), { type: 'CAMERA_FOLLOWS', on: true })
}
export interface Held {
  /** When the session began and ended its count, and what it wrote down as held. */
  from: number
  to: number | null
  counted: number
  /** How long they were in the position in that time, at more than 0.8 of their way out. */
  inPlace: number
}
export interface Live extends Track { s: Session; lines: { t: number; line: Line }[]; holds: Held[]; camera: ReturnType<typeof summarise>[0]['camera']; log: LogEntry[] }

/** The tracker and the session together, joined as in useSession.ts. */
export function live(f: Figure, doing: Doing, until: number, looks: Looks = {}, sheet: Sheet = {}, { ready = 0, speech = 0, cues = true }: { /** How long the camera watches before they say start. */ ready?: number; /** How long every sentence takes. */ speech?: number; cues?: boolean } = {}): Live {
  const { move, side } = partsOf(f), whose = sideOf(side, looks.mirror), see = eye(f, looks)
  return play(session(move, whose, sheet), move, whose, drawn.aspect, clock(looks, until), (t, s) => { const w = doing(t, s); return { p: see(w, t), out: w && w.at / top(f) } }, { ready, speech, cues, save: !!looks.save })
}

function play(s: Session, move: Move, side: Side | null, aspect: number, times: Iterable<number>, picture: (t: number, s: Session) => { p: Point[] | null; out: number | null }, { ready, speech, cues, save, on = false }: { ready: number; speech: number; cues: boolean; save: boolean; /** Carries on by itself after a pause, as the person did. */ on?: boolean }): Live {
  const out = collect(), lines: Live['lines'] = [], held: Held[] = [], goal = s.exercises[0]!.hold_seconds! * 1000
  let t = 0, last: number | null = null, said = s.seq, quietAt = 0, now = null as { key: string; form: FormTracker } | null, going = false
  const go = (e: SessionEvent) => {
    const was = s.phase
    if (s.phase === 'holding') held.at(-1)!.counted = goal - (s.remaining_ms ?? 0)
    s = reduce(s, e, t)
    if (s.phase === 'holding') { if (was !== 'holding') held.push({ from: t, to: null, counted: 0, inPlace: 0 }); held.at(-1)!.counted = goal - (s.remaining_ms ?? 0) }
    else if (was === 'holding') { const h = held.at(-1)!; h.to = t; h.counted = s.log.findLast((l) => l.type === 'hold_short' && l.at === t)?.held_ms ?? goal }
    if (s.seq !== said) { said = s.seq; if (s.line) { lines.push({ t, line: s.line }); quietAt = t + speech } }
  }
  const start = () => { if (!going) { going = true; go({ type: 'INTENT', intent: 'resume', via: 'touch' }) } }
  // Before the start the exercise is explained. That is over here.
  while (s.phase === 'instructing') go({ type: 'SPEECH_DONE', seq: s.seq })
  lines.length = 0
  if (!ready) start()
  for (const time of times) {
    if (s.phase === 'summary') break
    t = time
    const pic = picture(t, s)
    if (last !== null) {
      const ms = t - last
      if (s.phase === 'holding' && pic.out !== null && pic.out > 0.8) held.at(-1)!.inPlace += ms
      // After a gap this long the app pauses, and the time does not count.
      if (ms <= 2000) go({ type: 'TICK', ms })
    }
    last = t
    if (ready && t >= ready) start()
    if (on && s.phase === 'paused') go({ type: 'INTENT', intent: 'resume', via: 'touch' })
    const talking = t < quietAt
    if (!talking) go({ type: 'SPEECH_DONE', seq: s.seq })
    if (!['ready', 'exercising', 'holding'].includes(s.phase)) { now = null; continue }
    const key = `${s.index}:${s.set}:${s.phase === 'ready'}`
    if (now?.key !== key) now = { key, form: new FormTracker(move, side, now?.form) }
    const holding = s.phase === 'holding' || (s.phase === 'exercising' && s.cue === 'return')
    if (save) out.saved.push(frameOf({ t, aspect, move, side, phase: s.phase, set: key, holding }, pic.p))
    const r = now.form.frame(pic.p, aspect, t, cues && !talking, holding)
    take(out, r, t)
    if (r.reached) go({ type: 'CAMERA_REACHED', ago: r.arrived })
    if (r.hold) go({ type: 'CAMERA_HOLD', ...r.hold })
    if (r.rep) go({ type: 'CAMERA_REP' })
    if (r.small) go({ type: 'CAMERA_SMALL', aloud: r.small === 'clear' && !talking })
    if (r.cue) go({ type: 'CAMERA_CUE', cue: r.cue })
  }
  return { ...out, s, lines, holds: held, camera: summarise(s)[0]!.camera, log: s.log }
}

/** A saved set through the rules and the session as they are now, as if the sheet asked for this. */
export function again(frames: Frame[], sheet: Sheet): Live {
  const { move, side, aspect } = frames[0]!, at = new Map(frames.map((f) => [f.t, f.p])), begin = frames.find((f) => f.phase !== 'ready')?.t ?? Infinity
  const picture = (t: number) => ({ p: at.get(t)?.map(([x, y, visibility]) => ({ x: x!, y: y!, visibility: visibility! })) ?? null, out: null })
  return play(session(move, side, sheet), move, side, aspect, at.keys(), picture, { ready: begin === frames[0]!.t ? 0 : begin, speech: 0, cues: true, save: false, on: true })
}
