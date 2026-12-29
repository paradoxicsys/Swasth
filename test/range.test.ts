import { describe, expect, it } from 'vitest'
import { FormTracker, type Move, type Point } from '../src/shared/form.ts'
import { limitsFor, WarmUp, type Limits, type Range } from '../src/shared/range.ts'
import drawn from './fixtures/figure-moves.json' with { type: 'json' }
import { shaker } from './shaker.ts'

// Made-up movements and our own figures. It shows that the logic holds, not that the limits suit people.
const UP: Limits = { rest: 100, work: 130, range: 100 }, DOWN: Limits = { rest: 150, work: 120, range: 100 }
const wayOf = (l: Limits) => (l.work > l.rest ? 1 : -1)

interface Rep { far: number; ms?: number }
/** Rests at `from`, goes out by each `far` and back, with a pause in between, and rests again. */
function warm(l: Limits, from: number, reps: Rep[], { step = 100, pause = 1500, before = 2000, end = from, noise = (): number => 0 } = {}) {
  const w = new WarmUp(l), results: (Range | null)[] = []
  let t = 0
  const add = (v: number) => { w.add(t, v + noise()); results.push(w.result()); t += step }
  for (let at = 0; at < before; at += step) add(from)
  for (const { far, ms = 4000 } of reps) {
    for (let at = 0; at < ms; at += step) add(from + wayOf(l) * far * Math.sin((at / ms) * Math.PI))
    for (let at = 0; at < pause; at += step) add(end)
  }
  return { result: w.result(), results, w, t }
}

describe('learning a comfortable range', () => {
  it.each([['up', UP, 80], ['down', DOWN, 170]] as const)('two slow, similar repetitions going %s', (_, l, from) => {
    const { result, results } = warm(l, from, [{ far: 40 }, { far: 43 }])
    expect(result!.rest).toBeCloseTo(from, 0)
    expect(Math.abs(result!.far - from)).toBeGreaterThan(38)
    expect(Math.abs(result!.far - from)).toBeLessThan(43)
    expect(results.slice(0, 80).every((r) => r === null)).toBe(true) // nothing before the second one has ended
  })
  it.each<[string, Rep[], Parameters<typeof warm>[3]?]>([
    ['no repetition', []],
    ['only one', [{ far: 40 }]],
    ['one odd repetition', [{ far: 40 }, { far: 60 }]],
    ['an odd one between two good ones', [{ far: 40 }, { far: 70 }, { far: 40 }]],
    ['a quick one', [{ far: 40 }, { far: 40, ms: 1200 }]],
    ['very small ones, which may be drift', [{ far: 25 }, { far: 25 }]],
    ['no rest before', [{ far: 40 }, { far: 40 }], { before: 300 }],
    ['no rest at the end', [{ far: 40 }, { far: 40 }], { pause: 300 }],
    ['much shaking', [{ far: 40 }, { far: 40 }], { noise: (() => { const s = shaker(3, 9, 0); return () => s(0) })() }],
  ])('%s gives nothing', (_, reps, more) => expect(warm(UP, 80, reps, more).result).toBeNull())
  it('settling somewhere else is not the end of a repetition', () => {
    const { w } = warm(UP, 80, [{ far: 40 }])
    let t = 100_000
    for (const v of [80, 120, 120]) for (let i = 0; i < 40; i++) w.add((t += 100), v)
    expect(w.result()).toBeNull()
  })
  it('forgets everything after a gap, and ignores broken readings and the same picture twice', () => {
    const { w, t } = warm(UP, 80, [{ far: 40 }, { far: 40 }]), before = w.result()
    w.add(t, NaN); w.add(t - 100, 500)
    expect(w.result()).toEqual(before)
    w.add(t + 5000, 80)
    expect(w.result()).toBeNull()
  })
})

describe('the limits for this person', () => {
  it('today’s own, unchanged, when the warm-up was unclear', () => {
    for (const l of [UP, DOWN]) {
      expect(limitsFor(null, l)).toBe(l)
      for (const r of [{ rest: 80, far: NaN }, { rest: 80, far: 80 }, { rest: 120, far: 40 }, { rest: 80, far: 81 }]) if (l === UP) expect(limitsFor(r, l)).toBe(l)
    }
  })
  it('never ask for more, never go below the floor, and stay in order, wherever somebody rests and however far they go', () => {
    let easier = 0
    for (const l of [UP, DOWN, { rest: 7, work: 11, range: 21 }, { rest: 105, work: 145, range: 90 }]) for (let at = -1; at <= 1.5; at += 0.05) for (let far = -1.5; far <= 1.5; far += 0.05) {
      const way = wayOf(l), rest = l.rest + way * at * l.range, got = limitsFor({ rest, far: rest + way * far * l.range }, l)
      if (got === l) continue
      easier++
      expect(way * (l.work - got.work)).toBeGreaterThanOrEqual(0)
      expect(way * (got.rest - l.rest)).toBeGreaterThanOrEqual(0)
      expect(way * (got.work - got.rest)).toBeGreaterThan(0.099 * l.range)
      expect(way * (got.work - rest)).toBeGreaterThan(0.299 * l.range)
      expect(got.range).toBe(l.range)
      expect(far * l.range).toBeGreaterThanOrEqual(way * (got.work - rest)) // they can reach it
    }
    expect(easier).toBeGreaterThan(200)
  })
  it('a smaller movement counts, in both directions', () => {
    expect(limitsFor({ rest: 80, far: 125 }, UP)).toEqual({ rest: 100, work: 110, range: 100 })
    expect(limitsFor({ rest: 170, far: 125 }, DOWN)).toEqual({ rest: 150, work: 140, range: 100 })
  })
  it('somebody who goes as far as our figure keeps today’s', () => expect(limitsFor({ rest: 80, far: 180 }, UP)).toBe(UP))
  it('somebody who only just gets back to today’s rest has it a little easier', () => expect(limitsFor({ rest: 98, far: 138 }, UP)).toEqual({ rest: 104, work: 128, range: 100 }))
  it('somebody who rests too near today’s least keeps today’s', () => expect(limitsFor({ rest: 104, far: 150 }, UP)).toBe(UP))
  it('changes nothing it was given', () => {
    const l = Object.freeze({ ...UP }), r = Object.freeze({ rest: 80, far: 125 })
    expect(Object.keys(limitsFor(r, l)).sort()).toEqual(['range', 'rest', 'work'])
  })
})

// Feet and heads drift too much for this, so it is not meant for them.
const names = (Object.keys(drawn.moves) as (keyof typeof drawn.moves)[]).filter((n) => !/heel_raise|calf_raise|ankle_pump|neck_turn/.test(n))
interface Play { share?: number; size?: number; from?: number; seed?: number; step?: number; n?: number; still?: number; limits?: Limits }
/** Our own tracker, counting with other limits when it is given them. */
function play(name: keyof typeof drawn.moves, { share = 1, size = 0, from = 0, seed = 1, step = 77, n = 2, still = 0, limits }: Play = {}) {
  const [, move, side] = name.split(' ') as [string, Move, 'right' | 'both'], frames = drawn.moves[name], rest = frames[0]!, tr = new FormTracker(move, side), shake = shaker(seed, size, from), rep = 5600
  const inside = tr as unknown as { rule: Limits }, today = inside.rule, warmUp = new WarmUp(today)
  if (limits) inside.rule = { ...today, ...limits }
  let reps = 0, range: Range | null = null
  for (let t = 0; t < (still || 2500 + n * rep + 2500); t += step) {
    const u = still || t < 2500 || t >= 2500 + n * rep ? 0 : (((t - 2500) % rep) / rep) * frames.length, i = Math.floor(u), a = frames[i]!, b = frames[(i + 1) % frames.length]!
    const v = a.map((x, c) => { const y = x + (b[c]! - x) * (u - i); return c % 3 === 2 ? y : rest[c]! + (y - rest[c]!) * share + (size ? shake(c) : 0) }), ps: Point[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0 }))
    drawn.joints.forEach((j, k) => { ps[j] = { x: v[k * 3]!, y: v[k * 3 + 1]!, visibility: v[k * 3 + 2]! } })
    const r = tr.frame(ps, drawn.aspect, t)
    if (r.rep) reps++
    if (r.angle !== null) { warmUp.add(t, r.angle); range ??= warmUp.result() }
  }
  return { reps, range, today }
}

describe('our own figures', () => {
  it.each([77, 167])('steady pictures every %s ms: no repetition is lost, and small ones are won', (step) => {
    let today = 0, now = 0
    for (const n of names) for (const share of [0.4, 0.55, 0.7, 1]) {
      const w = play(n, { share, step }), before = play(n, { share, step, n: 4 }).reps, after = play(n, { share, step, n: 4, limits: limitsFor(w.range, w.today) }).reps
      expect(after, `${n} ${share}`).toBeGreaterThanOrEqual(before)
      expect(after).toBeLessThanOrEqual(4)
      today += before; now += after
    }
    expect(now).toBeGreaterThan(today + 40)
  }, 30_000)
  // Measured on more seeds: none at 0.3 or 0.5%. At 0.8% there are a few more than today, which is one reason this is only for ?debug=1.
  it.each([0, 0.7, 0.9])('sitting still never counts with the easiest limits, with shaking of 0.5%% carried over by %s', (from) => {
    for (const n of names) {
      const w = play(n, { share: 0.4 }), limits = limitsFor(w.range, w.today)
      for (const step of [77, 167]) expect(play(n, { size: 0.005, from, seed: 5, step, still: 60_000, limits }).reps, `${n} ${step}`).toBe(0)
    }
  }, 30_000)
  it.each([0, 0.7, 0.9])('with shaking of 0.5%% carried over by %s, what it learns is hardly ever far off, and no repetition is counted twice', (from) => {
    let learned = 0, off = 0
    for (const n of names) for (const share of [0.4, 0.7]) {
      const clean = play(n, { share }).range, w = play(n, { share, size: 0.005, from, seed: 6 })
      expect(play(n, { share, size: 0.005, from, seed: 7, limits: limitsFor(w.range, w.today) }).reps).toBeLessThanOrEqual(2)
      if (!clean || !w.range) continue
      const span = Math.abs(clean.far - clean.rest)
      learned++
      if (Math.abs(Math.abs(w.range.far - w.range.rest) - span) > 0.2 * span) off++
    }
    expect(learned).toBeGreaterThan(30)
    expect(off).toBeLessThanOrEqual(4)
  }, 30_000)
})
