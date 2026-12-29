import { describe, expect, it } from 'vitest'
import { turned, type World } from '../src/shared/turn.ts'

// Made-up bodies, not people. x to the right of the picture, y down, z away from the camera, in metres.
type P = [number, number, number]
const STANDING: Record<number, P> = { 11: [0.17, -0.5, 0], 12: [-0.17, -0.5, 0], 23: [0.1, 0, 0], 24: [-0.1, 0, 0], 25: [0.1, 0.42, 0], 26: [-0.1, 0.42, 0], 27: [0.1, 0.82, 0], 28: [-0.1, 0.82, 0] }
const rad = (d: number) => (d * Math.PI) / 180
/** Turns the body round the line from head to feet. More than 0: its left side goes away from the camera. */
const turn = ([x, y, z]: P, d: number): P => [x * Math.cos(rad(d)) - z * Math.sin(rad(d)), y, x * Math.sin(rad(d)) + z * Math.cos(rad(d))]
/** Bends the body above the hips forward, towards the camera. */
const bend = ([x, y, z]: P, d: number): P => (y >= 0 ? [x, y, z] : [x, y * Math.cos(rad(d)) - z * Math.sin(rad(d)), y * Math.sin(rad(d)) + z * Math.cos(rad(d))])
function body(change: (p: P, i: number) => P = (p) => p, visibility: (i: number) => number = () => 1): World[] {
  return Array.from({ length: 33 }, (_, i) => {
    const [x, y, z] = STANDING[i] ? change(STANDING[i]!, i) : [0, 0, 0]
    return { x, y, z, visibility: visibility(i) }
  })
}
/** Always the same noise. */
function noise(seed: number) { return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5 } }
const ANGLES = [0, 15, 30, 45, 60, 75, 90, 120, 150, 180]

describe('how far somebody is turned', () => {
  it.each(ANGLES)('%i degrees, to either side', (d) => {
    expect(turned(body((p) => turn(p, d)))).toBeCloseTo(d, 4)
    expect(turned(body((p) => turn(p, -d)))).toBeCloseTo(d, 4)
  })
  it('says the same in a mirrored picture, where left and right are swapped', () => {
    for (const d of ANGLES) {
      const real = body((p) => turn(p, d)), seen = real.map((p) => ({ ...p, x: -p.x }))
      for (const [l, r] of [[11, 12], [23, 24], [25, 26], [27, 28]] as const) [seen[l], seen[r]] = [seen[r]!, seen[l]!]
      expect(turned(seen)).toBeCloseTo(d, 4)
    }
  })
  it('stays close with every point up to 3 cm off', () => {
    const next = noise(7)
    for (const d of ANGLES) for (let i = 0; i < 50; i++) {
      const got = turned(body((p) => turn(p, d).map((v) => v + next() * 0.06) as P))
      if (got !== null) expect(Math.abs(got - d)).toBeLessThan(20)
    }
  })
  it.each([20, 45, 70, 90])('is not changed by bending forward %i degrees', (b) => {
    for (const d of ANGLES) expect(turned(body((p) => turn(bend(p, b), d)))).toBeCloseTo(d, 4)
  })
  it('reads somebody sitting', () => {
    const sit: Record<number, P> = { 25: [0.1, 0.05, -0.42], 26: [-0.1, 0.05, -0.42], 27: [0.1, 0.45, -0.42], 28: [-0.1, 0.45, -0.42] }
    for (const d of ANGLES) expect(turned(body((p, i) => turn(sit[i] ?? p, d)))).toBeCloseTo(d, 4)
  })
  it('takes the middle when the body is twisted a little', () => {
    expect(turned(body((p, i) => turn(p, i < 20 ? 40 : 10)))).toBeCloseTo(25, 4)
  })
})

describe('when it is not sure, it says nothing', () => {
  it('nobody, or too few points', () => { expect(turned(null)).toBeNull(); expect(turned([])).toBeNull(); expect(turned(body().slice(0, 20))).toBeNull() })
  it.each([11, 12, 23, 24])('point %i is hidden', (hidden) => { expect(turned(body(undefined, (i) => (i === hidden ? 0.3 : 1)))).toBeNull() })
  it('shoulders and hips disagree', () => { expect(turned(body((p, i) => turn(p, i < 20 ? 60 : 0)))).toBeNull() })
  it('both sides fall onto each other', () => { expect(turned(body(([x, y, z]) => [x * 0.2, y, z]))).toBeNull() })
  it('lying on the back, straight or with bent knees', () => {
    const lie = ([x, y, z]: P): P => [y, z, x]
    expect(turned(body(lie))).toBeNull()
    // Feet flat on the floor, just below the hips.
    expect(turned(body((p, i) => (i === 27 || i === 28 ? [0.4, 0.08, p[0]] : lie(p))))).toBeNull()
  })
  it('lying on one side', () => { expect(turned(body(([x, y, z]) => [y, x, z]))).toBeNull() })
  it('bent over with the feet out of the picture', () => { expect(turned(body((p) => bend(p, 80), (i) => (i > 26 ? 0.1 : 1)))).toBeNull() })
  it('a point that is not a number', () => { expect(turned(body((p, i) => (i === 11 ? [NaN, NaN, NaN] : p)))).toBeNull() })
})
