import { describe, expect, it } from 'vitest'
import { createSession, current, reduce, RETURN_MS, summarise, type Session, type SessionEvent } from '../src/shared/engine.ts'
import { cameraMove, FormTracker, type Move, type Point } from '../src/shared/form.ts'
import { LIBRARY } from '../src/shared/library.ts'
import { confirmPlan } from '../src/shared/plan.ts'
import { samplePlan } from '../src/shared/sample.ts'
import { describe as report } from '../src/web/Summary.tsx'
import { words } from '../src/web/words.ts'
import drawn from './fixtures/figure-moves.json' with { type: 'json' }
import { shaker } from './shaker.ts'

// Our own figures, holding for as long as the test says. The tracker and the session run together, as they do on a phone.
const names = Object.keys(drawn.moves) as (keyof typeof drawn.moves)[]
const DRIFTS = /heel_raise|calf_raise|ankle_pump|neck_turn/
const STEP = 77, SHEET = 5000
interface Shaken { size?: number; from?: number; seed?: number }
/** `out(t, s)` is how far out the person is (0 to 1), `t` ms after they first arrived. null: out of the picture. */
function live(name: keyof typeof drawn.moves, out: (t: number, s: Session) => number | null, { size = 0, from = 0, seed = 1, reps = 2, until = 30_000 }: Shaken & { reps?: number; until?: number } = {}) {
  const [, move, side] = name.split(' ') as [string, Move, 'right' | 'both'], F = drawn.moves[name], shake = shaker(seed, size, from)
  let top = 0, far = 0
  F.forEach((f, i) => { const d = f.reduce((a, x, c) => (c % 3 === 2 ? a : a + (x - F[0]![c]!) ** 2), 0); if (d > far) { far = d; top = i } })
  const plan = samplePlan()
  plan.exercises = [{ ...plan.exercises[0]!, name: LIBRARY.find((m) => m.id === move)!.name, side, repetitions: reps, sets: 1, hold_seconds: SHEET / 1000, instruction_text: null, precautions_text: null, source_text: null, spoken: {} }]
  let s = createSession(confirmPlan(plan, 1)), t = 0, tr = new FormTracker(move, side)
  const go = (e: SessionEvent) => { s = reduce(s, e, t); lines.push(...(s.line && s.seq !== said ? [s.line.kind] : [])); said = s.seq }
  let said = 0, counted = 0, held = 0, most = 0
  const lines: string[] = []
  go({ type: 'START' }); go({ type: 'CAMERA_FOLLOWS', on: true }); go({ type: 'INTENT', intent: 'resume', via: 'touch' })
  // A foot or a head is followed only with ?debug=1.
  expect(cameraMove(current(s), DRIFTS.test(name))).toBe(move)
  for (; t < until && s.phase !== 'summary'; t += STEP) {
    const at = t < 2500 ? 0 : t < 4000 ? (t - 2500) / 1500 : out(t - 4000, s)
    const u = (at ?? 0) * top, i = Math.floor(u), a = F[i]!, b = F[Math.min(F.length - 1, i + 1)]!
    const v = a.map((x, c) => x + (b[c]! - x) * (u - i) + (size && c % 3 < 2 ? shake(c) : 0)), ps: Point[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0 }))
    drawn.joints.forEach((j, k) => { ps[j] = { x: v[k * 3]!, y: v[k * 3 + 1]!, visibility: v[k * 3 + 2]! } })
    const holding = s.phase === 'holding' || (s.phase === 'exercising' && s.cue === 'return')
    const r = tr.frame(at === null ? null : ps, drawn.aspect, t, false, holding), was = s
    if (r.reached) go({ type: 'CAMERA_REACHED', ago: r.arrived })
    if (r.hold) go({ type: 'CAMERA_HOLD', ...r.hold })
    if (r.rep) go({ type: 'CAMERA_REP' })
    // The time the session has counted as held, for this hold.
    if (was.phase !== 'holding' && s.phase === 'holding') held = 0
    if (s.phase === 'holding') { counted = SHEET - s.remaining_ms!; if (at !== null && at > 0.8) held += STEP; most = Math.max(most, held) }
    go({ type: 'TICK', ms: STEP })
    if (s.line) go({ type: 'SPEECH_DONE', seq: s.seq })
  }
  return { s, lines, counted, most, camera: summarise(s)[0]!.camera }
}
/** Holds until the session says that the time is over, then comes back, and starts again after a rest. */
const whole = () => { let back = -1, next = -1; return (t: number, s: Session) => {
  if (s.phase === 'exercising' && s.cue === 'return' && back < 0) { back = t; next = t + 3000 }
  if (back < 0) return 1
  if (t < next) return Math.max(0, 1 - (t - back) / 1000)
  if (t >= next + 1500) { back = -1; return 1 }
  return (t - next) / 1500
} }
/** Down after `after` ms, and up again after `gone` ms more. */
const away = (after: number, gone: number, to = 0) => (t: number) => (t < after ? 1 : t < after + 400 ? 1 - ((1 - to) * (t - after)) / 400 : t < after + gone ? to : Math.min(1, to + (t - after - gone) / 400))

describe.each(names)('%s', (name) => {
  const drifts = DRIFTS.test(name)
  it('two whole holds are two whole holds', () => {
    const r = live(name, whole())
    expect(r.s.phase).toBe('summary')
    expect(r.camera).toMatchObject({ reps: 2, holds: { full: 2, short: 0, unseen: 0 } })
    expect(r.lines).not.toContain('hold_left')
  })
  it('one left early is never a whole one', () => {
    const r = live(name, away(1500, 60_000), { reps: 1 })
    expect(r.camera).toMatchObject({ reps: 0, holds: { full: 0, short: 1, unseen: 0 } })
    expect(r.s.progress.ex1!.partial_reps + r.s.progress.ex1!.sets_done).toBe(1)
    const log = r.s.log.find((l) => l.type === 'hold_short')!
    // What is written down is what they held. For a drifting foot or head it can be too much by the time it takes to be sure.
    expect(log.held_ms! - 1500).toBeLessThan(drifts ? 3300 : 900)
    expect(log.held_ms).toBeLessThan(SHEET)
  })
  it('left and taken up again: the two parts add up, and never to more than the sheet', () => {
    const r = live(name, (t, s) => (s.phase === 'exercising' && s.cue === 'return' ? 0 : away(1500, drifts ? 3500 : 2200)(t)), { reps: 1 })
    expect(r.lines).toEqual(expect.arrayContaining(['hold_left', 'hold_back']))
    expect(r.camera).toMatchObject({ holds: { full: 1, short: 0, unseen: 0 } })
    expect(r.most).toBeLessThanOrEqual(SHEET + 2 * STEP)
  })
  it('a short dip is no matter', () => {
    const r = live(name, (t, s) => (s.phase === 'exercising' && s.cue === 'return' ? 0 : t > 1500 && t < 1850 ? 0.2 : 1), { reps: 1 })
    expect(r.lines).not.toContain('hold_left')
    expect(r.camera).toMatchObject({ holds: { full: 1, short: 0 } })
  })
  it('out of the picture: the time runs on, it is said, and it is not claimed as seen', () => {
    const r = live(name, (t, s) => (t > 1000 && t < 3500 ? null : s.phase === 'exercising' && s.cue === 'return' ? 0 : 1), { reps: 1 })
    expect(r.lines).toContain('unseen')
    expect(r.camera).toMatchObject({ reps: 0, holds: { full: 0, short: 0, unseen: 1 } })
    expect(r.most).toBeLessThanOrEqual(SHEET)
  })
  it('still out of the picture when the next one should start: it waits, and no more are gone through', () => {
    const r = live(name, (t) => (t > 1000 ? null : 1), { reps: 5, until: 60_000 })
    expect(r.s).toMatchObject({ phase: 'paused', paused_for: 'lost', rep: 2, line: { kind: 'unseen', lost: true } })
    expect(r.camera!.holds).toEqual({ full: 0, short: 0, unseen: 1 })
  })
})

describe.each([0, 0.7, 0.9])('shaking of half a percent, carried over by %s', (from) => {
  it('a steady hold is not paused by mistake', () => {
    const rs = [1, 2, 3].flatMap((seed) => names.map((n) => ({ n, ...live(n, whole(), { size: 0.005, from, seed, reps: 1 }) }))), wrong = rs.filter((r) => r.lines.includes('hold_left')).map((r) => r.n)
    expect(wrong.filter((n) => !DRIFTS.test(n))).toEqual([])
    expect(wrong.length).toBeLessThanOrEqual(2) // of 24 holds with a foot or the head
  }, 30_000)
})

describe('the session', () => {
  const run = (s: Session, ...evs: SessionEvent[]) => evs.reduce((x, e) => reduce(x, e, 0), s)
  const go: SessionEvent = { type: 'INTENT', intent: 'resume', via: 'touch' }, tick = (ms: number): SessionEvent => ({ type: 'TICK', ms })
  const at = (state: 'in' | 'left' | 'unseen', ago = 0): SessionEvent => ({ type: 'CAMERA_HOLD', state, ago })
  const holding = (reps: number | null = 10) => { const p = samplePlan(); p.exercises[0]!.repetitions = reps; return run(createSession(confirmPlan(p, 1)), { type: 'START' }, { type: 'CAMERA_FOLLOWS', on: true }, go, go, { type: 'CAMERA_REACHED' }) }
  it('the time before it was sure that they had arrived counts as held', () => {
    const s = run(holding(), { type: 'INTENT', intent: 'repeat', via: 'touch' }, go, { type: 'CAMERA_REACHED', ago: 250 })
    expect(s).toMatchObject({ phase: 'holding', remaining_ms: 4750 })
  })
  it('the moment it takes to be sure is given back, or taken off', () => {
    let s = run(holding(), tick(2000), at('left', 500))
    expect(s.remaining_ms).toBe(3500)
    s = run(s, tick(1000), at('in', 300))
    expect(s).toMatchObject({ hold: 'in', remaining_ms: 3200 })
  })
  it('left, and then out of the picture: it stays paused, and nobody is hurried', () => {
    const s = run(holding(), tick(2000), at('left'), at('unseen'), tick(RETURN_MS + 1000))
    expect(s).toMatchObject({ phase: 'holding', hold: 'left', remaining_ms: 3000, unseen: false })
    expect(run(s, at('left'), at('in'))).toMatchObject({ hold: 'in', remaining_ms: 3000 })
    expect(run(s, tick(5000))).toMatchObject({ phase: 'paused', paused_for: 'lost', rep: 2 })
  })
  it('a hold without repetitions ends its set when it is left', () => {
    const s = run(holding(null), tick(2000), at('left'), tick(RETURN_MS))
    expect(s.phase).toBe('resting')
    expect(s.line?.praise).toBeUndefined()
  })
  it('pain comes first, also while the hold is paused', () => {
    const s = run(holding(), at('left'), { type: 'INTENT', intent: 'pain_or_problem', via: 'voice' })
    expect(s).toMatchObject({ phase: 'paused', ask: 'feel', hurting: true })
    expect(run(s, at('in'), at('unseen'))).toBe(s)
    expect(run(s, at('in'), tick(20_000))).toMatchObject({ phase: 'paused', ask: 'feel', seq: s.seq })
    // Nobody answers: it is over, and says what to do.
    expect(run(s, tick(61_000)).phase).toBe('pain_stopped')
  })
  it('a camera that stops while the hold is left starts that one again on the clock, and says so', () => {
    expect(run(holding(), tick(1000), at('left'), { type: 'CAMERA_FOLLOWS', on: false })).toMatchObject({ phase: 'exercising', rep: 1, hold: 'in', line: { kind: 'guided' } })
  })
  it('without the camera a hold is on the clock, as before', () => {
    let s = run(createSession(confirmPlan(samplePlan(), 1)), { type: 'START' }, go, go)
    s = run(s, { type: 'SPEECH_DONE', seq: s.seq }, tick(3000))
    expect(s).toMatchObject({ phase: 'holding', remaining_ms: 5000 })
    expect(run(s, at('left'), at('unseen'))).toBe(s)
  })
  it('the report tells them apart', () => {
    let s = holding(3)
    s = run(s, tick(5000), { type: 'CAMERA_REP' }, { type: 'CAMERA_REACHED' }, tick(2000), at('left'), tick(RETURN_MS), { type: 'CAMERA_REACHED' }, tick(1000), at('unseen'), tick(1000), at('in'), tick(3000), at('left'), tick(2000))
    expect(report(summarise(s)[0]!, words('en-IN'))).toContain('Camera saw 1 full holds, 1 shorter, 1 out of sight for a while')
  })
})
