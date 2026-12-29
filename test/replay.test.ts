import { describe, expect, it } from 'vitest'
import { cameraMove } from '../src/shared/form.ts'
import { replay } from '../src/shared/record.ts'
import { interval, rate, seedFor, SEEDS } from './measure.ts'
import { again, ARRIVED, dips, DEBUG_ONLY, FIGURES, FOLLOWED, holds, kept, leaves, live, partsOf, person, reps, session, still, top, track, TRUTH, vanishes, type Figure } from './replay.ts'
import drawn from './fixtures/figure-moves.json' with { type: 'json' }

// The tool that measures has to be right itself.
const squat: Figure = 'man squat both', KNEE = 26
const spread = (xs: number[]) => { const mean = xs.reduce((a, x) => a + x, 0) / xs.length; return Math.sqrt(xs.reduce((a, x) => a + (x - mean) ** 2, 0) / xs.length) }
const carried = (xs: number[]) => { const mean = xs.reduce((a, x) => a + x, 0) / xs.length, d = xs.map((x) => x - mean); return d.slice(1).reduce((a, x, i) => a + x * d[i]!, 0) / d.reduce((a, x) => a + x * x, 0) }
const xs = (looks: object, joint = KNEE, until = 300_000) => track(squat, still, until, { save: true, ...looks }).saved.map((f) => f.p![joint]![0]!)

describe('what the camera sees', () => {
  it.each([0, 0.7, 0.9])('shakes as much as asked, with %s carried over', (from) => {
    const x = xs({ size: 0.005, from, seed: 77 })
    expect(spread(x)).toBeGreaterThan(0.0045); expect(spread(x)).toBeLessThan(0.0055)
    expect(Math.abs(carried(x) - from)).toBeLessThan(0.05)
    expect(xs({ size: 0.005, from, seed: 77 }, KNEE, 5000)).toEqual(x.slice(0, 65))
    expect(xs({ size: 0.005, from, seed: 78 }, KNEE, 5000)).not.toEqual(x.slice(0, 65))
  })
  it('is the figure itself without shaking, and half the way at half the size', () => {
    const F = drawn.moves[squat], k = drawn.joints.indexOf(KNEE) * 3, far = Math.round(top(squat) * F.length)
    const at = (share: number) => track(squat, () => ({ at: top(squat), share }), 1, { save: true }).saved[0]!.p![KNEE]![0]!
    expect(at(1)).toBeCloseTo(F[far]![k]!, 4)
    expect(at(0.5)).toBeCloseTo((F[0]![k]! + F[far]![k]!) / 2, 4)
    expect(at(0)).toBeCloseTo(F[0]![k]!, 4)
  })
  it('one point can shake more than the others', () => {
    const more = (j: number) => (j === KNEE ? 3 : 1)
    expect(spread(xs({ size: 0.002, more })) / spread(xs({ size: 0.002, more }, 28))).toBeCloseTo(3, 0)
  })
  it('takes pictures as often as asked, evenly or not', () => {
    const times = (looks: object) => track(squat, still, 100_000, { save: true, ...looks }).saved.map((f) => f.t)
    expect(times({ step: 250, start: 40 }).slice(0, 3)).toEqual([40, 290, 540])
    const gaps = times({ step: 100, uneven: 0.6 }).map((t, i, all) => t - (all[i - 1] ?? 0)).slice(1)
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(39.8); expect(Math.min(...gaps)).toBeLessThan(45)
    expect(Math.max(...gaps)).toBeLessThanOrEqual(160.2); expect(Math.max(...gaps)).toBeGreaterThan(155)
  })
  it('is unsure of a point as often as asked', () => {
    const seen = track(squat, still, 200_000, { save: true, flicker: 0.1 }).saved.map((f) => f.p![KNEE]![2]!)
    expect(seen.filter((v) => v < 0.6).length / seen.length).toBeCloseTo(0.1, 1)
  })
  it('the other side of the body gives the same result', () => {
    for (const f of FIGURES) { const r = reps(), one = track(f, r.doing, r.until), two = track(f, r.doing, r.until, { mirror: 'side' }); expect([f, two.reps, two.cues]).toEqual([f, one.reps, one.cues]) }
  })
})

describe('what the person does', () => {
  it('as many repetitions as asked, each as long and as large as asked', () => {
    const r = reps({ n: 3, rep: [2000, 4000], share: [1, 0.5], lead: 1000, tail: 500, between: 100, pause: { at: 0.25, ms: 300 } })
    expect(r.ends).toEqual([3300, 7700, 10_100]); expect(r.until).toBe(10_600)
    expect(r.doing(999)).toEqual({ at: 0 })
    expect([1000, 1500, 1700, 1800, 2800].map((t) => r.doing(t)!.at)).toEqual([0, 0.25, 0.25, 0.25, 0.75])
    expect(r.doing(5000)!.share).toBe(0.5); expect(r.doing(10_200)).toEqual({ at: 0 })
  })
  it('two real people are still counted right', () => { for (const m of ['squat', 'pushup'] as const) expect(person(m).reps).toHaveLength(TRUTH[m]) })
  it('pictures can be left out of a real recording', () => { expect(person('squat', { step: 250 }).pictures).toBeLessThan(person('squat').pictures / 2) })
})

describe('with a session', () => {
  const run = (doing: ReturnType<typeof holds>, n = 1) => live(squat, doing, ARRIVED + 26_000, {}, { reps: n, hold: 5 }), kinds = (r: ReturnType<typeof run>) => r.lines.map((l) => l.line.kind)
  it('a hold that is kept, left, left and taken up again, dipped, or not seen', () => {
    const two = run(holds(squat, kept()), 2)
    expect(two.camera).toMatchObject({ holds: { full: 2, short: 0, unseen: 0 } })
    for (const h of two.holds) { expect(h.counted).toBe(5000); expect(h.inPlace).toBeLessThan(5080); expect(h.inPlace).toBeGreaterThan(4650); expect(h.to! - h.from).toBeLessThan(5080) }
    const early = run(holds(squat, leaves(1500)))
    expect(early.camera).toMatchObject({ holds: { full: 0, short: 1, unseen: 0 } })
    expect(kinds(early)).toContain('hold_left')
    expect(kinds(run(holds(squat, leaves(1500, 2200))))).toEqual(expect.arrayContaining(['hold_left', 'hold_back', 'release']))
    expect(kinds(run(holds(squat, dips(1500))))).not.toContain('hold_left')
    expect(run(holds(squat, vanishes(1000, 2500))).camera).toMatchObject({ holds: { full: 0, short: 0, unseen: 1 } })
  })
  it('counts a set, ends it, and speaks as the engine decides', () => {
    const r = reps({ n: 4 }), a = live(squat, r.doing, r.until, {}, { reps: 4 })
    expect(a.s.progress.ex1!).toMatchObject({ sets_done: 1, outcome: 'completed' }); expect(a.camera).toMatchObject({ reps: 4 })
    const small = reps({ n: 6, share: 0.3 }), b = live(squat, small.doing, small.until, {}, { reps: 10 })
    expect(b.lines.flatMap((l) => (l.line.kind === 'small' ? [l.line.n] : []))).toEqual([0, 1, 2])
  })
  it('what is saved plays back to the same', () => {
    const r = reps({ n: 5, share: [1, 0.5] }), a = live(squat, r.doing, r.until, { save: true, size: 0.003, from: 0.7, seed: 77 }), saved = JSON.parse(JSON.stringify(a.saved)) as typeof a.saved
    expect(replay(saved).filter((x) => x.rep)).toHaveLength(a.reps.length)
    const b = again(saved, { reps: 10 })
    expect(b.reps).toHaveLength(a.reps.length); expect(b.small).toHaveLength(a.small.length); expect(b.camera).toEqual(a.camera)
  })
})

describe('the scoring', () => {
  it('the followed exercises are the ones the app follows', () => {
    const follows = (f: Figure) => cameraMove(session(partsOf(f).move, partsOf(f).side).exercises[0]!)
    for (const f of FOLLOWED) expect(follows(f), f).toBe(partsOf(f).move)
    for (const f of DEBUG_ONLY) expect(follows(f), f).toBeNull()
    expect([FOLLOWED.length, DEBUG_ONLY.length]).toEqual([30, 8])
  })
  it('no two figures or seeds share their shaking', () => { expect(new Set(SEEDS.flatMap((s) => FIGURES.map((f) => seedFor(s, f)))).size).toBe(SEEDS.length * FIGURES.length) })
  it('the intervals are the known ones', () => {
    expect(interval(5, 10).map((x) => +x.toFixed(3))).toEqual([0.237, 0.763])
    expect(interval(0, 100)[0]).toBeCloseTo(0, 6); expect(interval(0, 100)[1]).toBeCloseTo(0.037, 3)
    expect(rate(0, 100)[1]).toBeCloseTo(3.7, 0); expect(rate(10, 100).map((x) => Math.round(x * 10) / 10)).toEqual([4.8, 18.4])
  })
})
