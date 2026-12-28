import { beforeAll, describe, expect, it } from 'vitest'
import { learnAll } from '../src/server/tongues.ts'
import { createSession, NUDGES_MS, reduce, SMALL_ROW_MS, summarise, type Session, type SessionEvent } from '../src/shared/engine.ts'
import { FormTracker, type Move, type Point } from '../src/shared/form.ts'
import { render } from '../src/shared/lines.ts'
import { confirmPlan } from '../src/shared/plan.ts'
import { VoiceRouter } from '../src/shared/router.ts'
import { matchKeyword, painAnswer } from '../src/shared/safety.ts'
import { samplePlan, workoutPlan } from '../src/shared/sample.ts'
import { FAR } from '../src/shared/tongues.ts'
import type { Lang } from '../src/shared/types.ts'
import drawn from './fixtures/figure-moves.json' with { type: 'json' }
import { shaker } from './shaker.ts'

// Our own figures doing only part of the movement. It shows that the logic holds, not that it is accurate for people.
const names = Object.keys(drawn.moves) as (keyof typeof drawn.moves)[]
const DRIFTS = /heel_raise|calf_raise|ankle_pump|neck_turn/
interface Set { share?: number; size?: number; from?: number; seed?: number; still?: number; n?: number; step?: number }
function set(name: keyof typeof drawn.moves, { share = 1, size = 0, from = 0, seed = 1, still = 0, n = 6, step = 77 }: Set = {}) {
  const [, move, side] = name.split(' ') as [string, Move, 'right' | 'both'], frames = drawn.moves[name], rest = frames[0]!, tr = new FormTracker(move, side), shake = shaker(seed, size, from), rep = 5600
  const out: { t: number; what: 'rep' | 'clear' | 'unsure' }[] = []
  for (let t = 0; t < (still || 2500 + n * rep + 1200); t += step) {
    const u = still || t < 2500 || t >= 2500 + n * rep ? 0 : (((t - 2500) % rep) / rep) * frames.length, i = Math.floor(u), a = frames[i]!, b = frames[(i + 1) % frames.length]!
    const v = a.map((x, c) => { const y = x + (b[c]! - x) * (u - i); return c % 3 === 2 ? y : rest[c]! + (y - rest[c]!) * share + (size ? shake(c) : 0) }), ps: Point[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0 }))
    drawn.joints.forEach((j, k) => { ps[j] = { x: v[k * 3]!, y: v[k * 3 + 1]!, visibility: v[k * 3 + 2]! } })
    const r = tr.frame(ps, drawn.aspect, t)
    if (r.rep && r.small) throw new Error('one movement gave two results')
    if (r.rep) out.push({ t, what: 'rep' })
    if (r.small) out.push({ t, what: r.small })
  }
  return { name, all: out, reps: out.filter((x) => x.what === 'rep').length, small: out.filter((x) => x.what !== 'rep').length, clear: out.filter((x) => x.what === 'clear').length }
}

describe('a movement too small to count', () => {
  // Neck rotation is the exception: at half size it is hard to tell from drifting, and the camera stays silent when unsure.
  it.each([0.5, 0.7])('at %s of the movement every try gets one answer', (share) => {
    for (const n of names) { const r = set(n, { share }); if (!n.includes('neck_turn')) expect([n, r.reps + r.small]).toEqual([n, 6]); else expect(r.reps + r.small).toBeLessThanOrEqual(6) }
  })
  it('at 30% most do, and nothing is counted', () => {
    const rs = names.map((n) => set(n, { share: 0.3 }))
    expect(rs.reduce((a, r) => a + r.reps, 0)).toBe(0)
    expect(rs.reduce((a, r) => a + r.small, 0)).toBeGreaterThanOrEqual(180) // of 228
  })
  it('a whole one is never also a small one', () => { for (const n of names) expect(set(n)).toMatchObject({ reps: 6, small: 0 }) })
  it('feet and heads drift, so those are never spoken about', () => { for (const n of names.filter((x) => DRIFTS.test(x))) expect(set(n, { share: 0.5 }).clear, n).toBe(0) })
  // 90 minutes of sitting still with each kind of shaking. The voice answers two within 20 seconds: at most 2 minutes in 100.
  it.each([0, 0.7, 0.9])('sitting still with shaking carried over by %s: hardly ever a spoken answer', (from) => {
    const rs = [1, 2, 3].flatMap((seed) => names.filter((n) => !DRIFTS.test(n)).map((n) => set(n, { size: 0.005, from, seed, still: 60_000 })))
    expect(rs).toHaveLength(90)
    const spoken = rs.filter((r) => r.all.some((x, i) => i > 0 && x.t - r.all[i - 1]!.t <= SMALL_ROW_MS))
    expect(spoken.map((r) => r.name).length).toBeLessThanOrEqual(1)
  }, 30_000)
})

describe('what the session does with it', () => {
  const run = (s: Session, ...evs: SessionEvent[]) => evs.reduce((x, e) => reduce(x, e, 0), s)
  const go: SessionEvent = { type: 'INTENT', intent: 'resume', via: 'touch' }, sees: SessionEvent = { type: 'CAMERA_FOLLOWS', on: true }, rep: SessionEvent = { type: 'CAMERA_REP' }
  const small = (aloud = true): SessionEvent => ({ type: 'CAMERA_SMALL', aloud }), tick = (ms: number): SessionEvent => ({ type: 'TICK', ms })
  const squats = () => run(createSession(confirmPlan(workoutPlan(), 1)), { type: 'START' }, sees, go)
  const said = (s: Session) => (s.line?.kind === 'small' ? s.line.n : null)
  it('shows the first, speaks after the second, the fourth and the sixth in a row, and then no more', () => {
    let s = squats(), last = s.seq
    const spoke: (number | null)[] = []
    for (let i = 0; i < 9; i++) { s = run(s, small()); spoke.push(s.seq === last ? null : said(s)); last = s.seq }
    expect(spoke).toEqual([null, 0, null, 1, null, 2, null, null, null])
  })
  it('two far apart are not in a row', () => {
    const apart = run(squats(), small(), tick(SMALL_ROW_MS), tick(100), small())
    expect(apart).toMatchObject({ small: 1, small_said: 0 })
    expect(said(run(apart, tick(9000), small()))).toBe(0)
  })
  it('never counts, and says nothing twice when real ones come in between', () => {
    const s = run(squats(), small(), small(), rep, small(), small(), rep, small())
    expect(s).toMatchObject({ seen: 2, small: 1, small_said: 1, rep: 1 })
    expect(summarise(s)[0]!.camera).toMatchObject({ reps: 2 })
  })
  it('waits with the words while somebody is speaking', () => {
    const s = run(squats(), small(), small(false))
    expect(s).toMatchObject({ small: 2, small_said: 0 })
    expect(said(run(s, small()))).toBe(0)
  })
  it('somebody who is trying is never told to begin', () => {
    let s = squats()
    for (let t = 0; t < 40_000; t += 100) { s = run(s, tick(100), ...(t % 5000 === 0 ? [small()] : [])); expect(s.line?.kind).not.toBe('waiting') }
    expect(NUDGES_MS[0]).toBeGreaterThan(5000)
  })
  it('counts only while exercising, on the way out', () => {
    const plan = confirmPlan(samplePlan(), 1), ready = run(createSession(plan), { type: 'START' }, sees), hold = run(ready, go, go, { type: 'CAMERA_REACHED' })
    const off = ['pause', 'possible_pain', 'pain_or_problem', 'stop', 'completed'].map((intent) => run(squats(), { type: 'INTENT', intent, via: 'voice' } as SessionEvent))
    for (const s of [ready, hold, run(hold, tick(5000)), ...off]) expect(run(s, small())).toBe(s)
  })
})

beforeAll(learnAll)
it.each(['en-IN', 'hi-IN', ...FAR] as Lang[])('%s: none of the new sentences can be taken for a command, whole or cut short', (lang) => {
  const s = createSession(confirmPlan(workoutPlan(), 1)), e = s.exercises[0]!
  const all = (l: Lang) => [...(['hold_left', 'hold_back', 'unseen'] as const).map((kind) => render({ kind }, e, l)), ...([0, 1, 2] as const).map((n) => render({ kind: 'small', n }, e, l)), render({ kind: 'guided', mirror: true }, e, l), render({ kind: 'guided' }, e, l), render({ kind: 'waiting' }, e, l)], lines = all(lang)
  if (lang !== 'en-IN') all('en-IN').forEach((x, i) => expect(lines[i]).not.toBe(x))
  for (const l of lines) {
    const words = l.split(' ')
    for (let n = 1; n <= words.length; n++) for (const piece of [words.slice(0, n), words.slice(-n)].map((x) => x.join(' '))) {
      // The pain question can follow at once, while the end of our own sentence is still in the room.
      expect(painAnswer(piece) && `${piece} -> answers the pain question`).toBeNull()
      expect(matchKeyword(piece) && `${piece} -> ${matchKeyword(piece)!.intent}`).toBeNull()
      const out = new VoiceRouter().route({ type: 'final', text: piece, utterance: 1 }, l, { ...s, seq: 1, phase: 'exercising' }, false)
      expect(out && 'event' in out ? `${piece} -> ${JSON.stringify(out)}` : null).toBeNull()
    }
  }
})
