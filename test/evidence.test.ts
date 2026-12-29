import { describe, expect, it } from 'vitest'
import { left, over, pace, part, rest, SEEDS, steady, sum, whole, type Counts } from './measure.ts'
import { FOLLOWED, person, TRUTH, type Looks } from './replay.ts'

// Guards the most important numbers of the 15 exercises the camera follows for everybody, on seeds nobody tuned on.
// Every limit has room above what was measured on 29 December 2026 (written beside it), so it fails only when something
// got clearly worse. Do not move a limit to make it pass: run scripts/score-final.ts and look at what changed.
// These are our own figures with made-up shaking, and two people. They are not proof that it is right for patients.
const HARD: Looks = { step: 125, size: 0.008, from: 0.9 }, USUAL: Looks = { step: 77, size: 0.005, from: 0.7 }
const total = (looks: Looks, seeds: number, one: Parameters<typeof over>[3]): Counts => sum(over(FOLLOWED, SEEDS.slice(0, seeds), looks, one))

describe('the 15 exercises, on seeds nobody tuned on', () => {
  // Hard: 0.8% of the picture, mostly drifting, at 8 pictures a second. Usual: 0.5%, at 13.
  it('whole repetitions are counted, and nothing is said about good ones', () => {
    const hard = total(HARD, 4, (f, l) => whole(f, l)), usual = total(USUAL, 1, (f, l) => whole(f, l))
    expect(hard.missed! + hard.extra!).toBeLessThanOrEqual(3) // measured 0 of 720
    expect(hard.cued).toBeLessThanOrEqual(9) // measured 4 of 120 sets
    expect(usual).toMatchObject({ exact: 30, cued: 0 })
  }, 30_000)
  it('sitting still counts nothing, and is hardly ever answered aloud', () => {
    const c = total(HARD, 3, rest)
    expect(c.minutes).toBe(90)
    expect(c.reps).toBeLessThanOrEqual(1) // measured 0
    expect(c.small).toBeLessThanOrEqual(35) // measured 18
    expect(c.spoken).toBeLessThanOrEqual(4) // measured 1
  }, 30_000)
  it('half a movement gets an answer', () => {
    const c = total(HARD, 2, (f, l) => part(f, l, 0.5))
    expect(c.answered! / c.tries!).toBeGreaterThan(0.74) // measured 295 of 360
  })
  it('a steady hold is not paused, and starts soon after they arrive', () => {
    const full = total(HARD, 4, (f, l) => steady(f, l)), smaller = total(HARD, 4, (f, l) => steady(f, l, 0.7))
    expect(full.paused).toBeLessThanOrEqual(1); expect(full.full).toBeGreaterThanOrEqual(118) // measured 0 and 120 of 120
    expect(full.over! / full.started!).toBeLessThan(600) // measured 380 ms longer than the sheet, the time it takes to see them arrive
    expect(smaller.paused).toBeLessThanOrEqual(3); expect(smaller.full).toBeGreaterThanOrEqual(113) // measured 0 and 120 of 120
  })
  it('a hold left early is noticed, and never called a whole one', () => {
    const c = total(HARD, 2, (f, l) => left(f, l))
    expect(c).toMatchObject({ holds: 60, noticed: 60, 'called full': 0 }) // the same was measured
    expect(c.wait! / c.noticed!).toBeLessThan(1300) // measured 1044 ms, with the 400 ms it takes to come back
  })
  it('a hurried one is called fast, an unhurried one hardly ever', () => {
    const fast = total(USUAL, 1, (f, l) => pace(f, l, 1260)), calm = total(USUAL, 3, (f, l) => pace(f, l, 2800))
    expect(fast.fast).toBeGreaterThanOrEqual(28) // measured 30 of 30
    expect(calm.fast).toBeLessThanOrEqual(7) // measured 2 of 90 sets
  })
  it('two real people, with some shaking added', () => {
    for (const move of ['squat', 'pushup'] as const) {
      const right = SEEDS.filter((seed) => person(move, { size: 0.003, from: 0.9, seed, step: 125 }).reps.length === TRUTH[move])
      expect(right.length, move).toBeGreaterThanOrEqual(8) // measured 10 of 10 for both
    }
  })
})
