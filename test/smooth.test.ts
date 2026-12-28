import { describe, expect, it } from 'vitest'
import { FormTracker, type Move, type Point } from '../src/shared/form.ts'
import { Smoother } from '../src/shared/smooth.ts'
import drawn from './fixtures/figure-moves.json' with { type: 'json' }

const at = (x: number, y = 0.5, visibility = 1): Point[] => [{ x, y, visibility }]
/** Made-up shaking, the same on every run. `from` 0 is new in every picture. Nearer to 1 it drifts. */
function shaker(seed: number, size: number, from: number) {
  let s = (seed * 7919) % 2147483647
  const one = () => (s = (s * 48271) % 2147483647) / 2147483647
  for (let i = 0; i < 9; i++) one()
  const normal = () => Math.sqrt(-2 * Math.log(one())) * Math.cos(2 * Math.PI * one()), was: number[] = []
  return (i: number) => (was[i] = was[i] === undefined ? size * normal() : from * was[i]! + Math.sqrt(1 - from * from) * size * normal())
}

describe('smoothing the body points', () => {
  it('leaves a point that is still where it is, and keeps how sure the model was', () => {
    const s = new Smoother()
    for (let i = 0; i < 20; i++) expect(s.points(at(0.4, 0.5, 0.7), i * 80)).toEqual(at(0.4, 0.5, 0.7))
  })
  it('takes away most of the shaking', () => {
    const s = new Smoother(), shake = shaker(3, 0.005, 0)
    const out = Array.from({ length: 400 }, (_, i) => s.points(at(0.5 + shake(0)), i * 80)[0]!.x - 0.5).slice(20)
    expect(Math.sqrt(out.reduce((a, x) => a + x * x, 0) / out.length)).toBeLessThan(0.0025)
  })
  it('one wild picture leaves no trace', () => {
    const s = new Smoother()
    for (let i = 0; i < 30; i++) expect(s.points(at(i === 15 ? 0.9 : 0.3), i * 80)[0]!.x).toBeCloseTo(0.3, 6)
  })
  it('starts again after a gap, when a hidden point comes back, and when told to', () => {
    const s = new Smoother()
    for (let i = 0; i < 10; i++) s.points(at(0.2), i * 80)
    expect(s.points(at(0.8), 2000)[0]!.x).toBe(0.8)
    for (let i = 1; i < 10; i++) s.points(at(0.2, 0.5, 0.1), 2000 + i * 80)
    s.points(at(0.7), 2800)
    expect(s.points(at(0.7), 2880)[0]!.x).toBeCloseTo(0.7, 6)
    s.reset()
    expect(s.points(at(0.1), 2960)[0]!.x).toBe(0.1)
  })
  it('the same moment twice changes nothing', () => {
    const s = new Smoother()
    s.points(at(0.2), 0); const a = s.points(at(0.3), 80)
    expect(s.points(at(0.9), 80)).toEqual(a)
  })
})

// Our own figures with made-up shaking. This shows that the logic holds, not that it is accurate for people.
const names = Object.keys(drawn.moves) as (keyof typeof drawn.moves)[]
function set(name: keyof typeof drawn.moves, { step = 77, rep = 5600, size = 0, from = 0, seed = 1, n = 6 } = {}) {
  const [, move, side] = name.split(' ') as [string, Move, 'right' | 'both'], frames = drawn.moves[name], tr = new FormTracker(move, side), shake = shaker(seed, size, from)
  const cues: string[] = []
  let count = 0
  for (let t = 0; t < 2500 + n * rep + 1200; t += step) {
    const u = t < 2500 || t >= 2500 + n * rep ? 0 : (((t - 2500) % rep) / rep) * frames.length, i = Math.floor(u), a = frames[i]!, b = frames[(i + 1) % frames.length]!
    const v = a.map((x, c) => x + (b[c]! - x) * (u - i) + (size && c % 3 < 2 ? shake(c) : 0)), ps: Point[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0 }))
    drawn.joints.forEach((j, k) => { ps[j] = { x: v[k * 3]!, y: v[k * 3 + 1]!, visibility: v[k * 3 + 2]! } })
    const r = tr.frame(ps, drawn.aspect, t)
    if (r.rep) count++
    if (r.cue) cues.push(r.cue)
  }
  return { name, count, cues }
}

describe.each([4, 6, 8, 13])('%i pictures a second', (fps) => {
  const step = 1000 / fps
  it('slow repetitions are all counted, with nothing to say', () => { for (const n of names) expect(set(n, { step })).toEqual({ name: n, count: 6, cues: [] }) })
  it('2.8 seconds is not called fast', () => expect(names.filter((n) => set(n, { step, rep: 2800 }).cues.includes('fast'))).toEqual([]))
  // At four a second a hurried repetition is hardly in the pictures at all.
  if (fps >= 8) it('a hurried one is', () => expect(names.filter((n) => !set(n, { step, rep: 1260, n: 8 }).cues.includes('fast'))).toEqual([]))
})

describe.each([0, 0.7, 0.9])('shaking of half a percent of the picture, carried over by %s', (from) => {
  const runs = [1, 2, 3].flatMap((seed) => names.map((n) => set(n, { size: 0.005, from, seed })))
  it('small foot movements are counted: at least 5 of 6', () => { for (const r of runs) if (/heel_raise|calf_raise|ankle_pump/.test(r.name)) expect(r.count, r.name).toBeGreaterThanOrEqual(5) })
  // 114 sets. Too many counts as a failure, like too few. Measured: 0 to 7 with a cue, and 21 to 30 before smoothing.
  it('hardly any set has a repetition too many, or a cue nobody needed', () => {
    expect(runs.filter((r) => r.count > 6).length).toBeLessThanOrEqual(5)
    expect(runs.filter((r) => r.cues.length).length).toBeLessThanOrEqual(10)
  })
})
