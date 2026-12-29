import { describe, expect, it } from 'vitest'
import { Coach, type Now } from '../src/shared/coach.ts'
import type { FormCue } from '../src/shared/form.ts'

const said = (x: ReturnType<Coach['next']>) => (x && x !== 'better' ? `${x.cue} ${x.step}` : x)
const now = (t: number, raised: FormCue[] = [], more: Partial<Now> = {}): Now => ({ t, raised, done: null, mayCue: true, ...more })
/** One repetition: the mistakes are seen in the middle of it, and it ends a second later. What was said, with its time. */
function rep(c: Coach, t: number, raised: FormCue[] = [], mayCue = true): string[] {
  const out = [c.next(now(t, raised, { mayCue })), c.next(now(t + 1000, [], { mayCue, done: { clean: !raised.length } }))]
  return out.flatMap((x) => said(x) ?? [])
}
/** `n` repetitions, 10 seconds apart. */
const reps = (c: Coach, from: number, n: number, raised: FormCue[] = [], mayCue = true) => Array.from({ length: n }, (_, i) => rep(c, from + i * 10_000, raised, mayCue)).flat()

describe('a mistake that goes on', () => {
  it('gets short words, then others, then something easier, then a rest, and after that nothing', () => {
    expect(reps(new Coach(), 0, 8, ['lean'])).toEqual(['lean short', 'lean again', 'lean easier', 'lean rest'])
  })
  it('is mentioned once more after the set', () => {
    const c = new Coach()
    reps(c, 0, 6, ['lean'])
    expect(c.between()).toBe('lean')
    expect(c.between()).toBeNull()
  })
  it('keeps 9 seconds between two cues about the same thing', () => {
    const c = new Coach(), at: number[] = []
    for (let t = 0; t < 60_000; t += 50) if (c.next(now(t, ['upright']))) at.push(t)
    expect(at).toEqual([0, 9000, 18_000, 27_000])
  })
  it('does not go a step further while nothing was said', () => {
    const c = new Coach()
    expect(rep(c, 0, ['heels'])).toEqual(['heels short'])
    expect(reps(c, 10_000, 5, ['heels'], false)).toEqual([])
    expect(rep(c, 60_000, ['heels'])).toEqual(['heels again'])
  })
  it('that was never spoken about is not brought up after the set', () => {
    const c = new Coach()
    reps(c, 0, 3, ['heels'], false)
    expect(c.between()).toBeNull()
  })
})

describe('a mistake that is put right', () => {
  it('gets one "better", after a clean repetition, and is not mentioned after the set', () => {
    const c = new Coach()
    expect(rep(c, 0, ['lean'])).toEqual(['lean short'])
    expect(reps(c, 10_000, 3)).toEqual(['better'])
    expect(c.between()).toBeNull()
  })
  it('is not praised within 2.5 seconds, nor over somebody who speaks, but at the next clean repetition', () => {
    const c = new Coach(), clean = { done: { clean: true } }
    c.next(now(0, ['lean']))
    expect(c.next(now(2499, [], clean))).toBeNull()
    expect(c.next(now(5000, [], { ...clean, mayCue: false }))).toBeNull()
    expect(c.next(now(8000, [], clean))).toBe('better')
  })
  it('gets the words that worked when it comes back, and not the next step', () => {
    const c = new Coach()
    reps(c, 0, 2, ['lean'])
    expect(rep(c, 20_000)).toEqual(['better'])
    expect(rep(c, 90_000, ['lean'])).toEqual(['lean again'])
    expect(rep(c, 100_000, ['lean'])).toEqual(['lean easier'])
  })
  it('counts as put right also while nobody could be praised for it', () => {
    const c = new Coach()
    rep(c, 0, ['lean'])
    expect(rep(c, 10_000, [], false)).toEqual([])
    expect(rep(c, 20_000, ['lean'])).toEqual(['lean short'])
  })
  it('is spoken about four times in a set at the most, however often it comes back', () => {
    const c = new Coach(), all = Array.from({ length: 10 }, (_, i) => [...rep(c, i * 20_000, ['lean']), ...rep(c, i * 20_000 + 10_000)]).flat()
    expect(all.filter((x) => x !== 'better')).toEqual(Array(4).fill('lean short'))
    expect(all.filter((x) => x === 'better')).toHaveLength(4)
  })
  it('is not taken as put right by a repetition that could not be judged', () => {
    const c = new Coach()
    rep(c, 0, ['lean'])
    expect(c.next(now(10_000, [], { done: { clean: false } }))).toBeNull()
    expect(c.between()).toBe('lean')
  })
})

describe('more than one mistake', () => {
  it('one at a time: the less important one waits until the first is put right', () => {
    const c = new Coach()
    expect(reps(c, 0, 2, ['upright', 'elbow'])).toEqual(['upright short', 'upright again'])
    expect(rep(c, 16_000, ['elbow'])).toEqual([])
    expect(rep(c, 18_000, ['elbow'])).toEqual(['elbow short'])
    expect(c.between()).toBe('elbow')
  })
  it('the other one has its turn when enough has been said about the first', () => {
    const all = reps(new Coach(), 0, 8, ['lean', 'heels'])
    // A rest was offered already, so the second one stops a step earlier.
    expect(all).toEqual(['lean short', 'lean again', 'lean easier', 'lean rest', 'heels short', 'heels again', 'heels easier'])
  })
  it('a more important one comes in between, but not within 4.5 seconds', () => {
    const c = new Coach()
    expect(said(c.next(now(0, ['heels'])))).toBe('heels short')
    expect(c.next(now(4400, ['lean', 'heels']))).toBeNull()
    expect(said(c.next(now(4500, ['lean', 'heels'])))).toBe('lean short')
  })
  it('one that is not seen any more does not keep the others waiting', () => {
    const c = new Coach()
    c.next(now(0, ['upright']))
    expect(c.next(now(6000, ['elbow']))).toBeNull()
    expect(said(c.next(now(9000, ['elbow'])))).toBe('elbow short')
  })
  it('only the most important one is mentioned after the set', () => {
    const c = new Coach()
    reps(c, 0, 8, ['lean', 'heels'])
    expect(c.between()).toBe('lean')
    expect(c.between()).toBeNull()
  })
})

describe('getting tired', () => {
  it('is an offer to rest: once in a set, without "better", and not again after the set', () => {
    const c = new Coach()
    expect(reps(c, 0, 3, ['shallow'])).toEqual(['shallow short'])
    expect(rep(c, 30_000)).toEqual([])
    expect(c.between()).toBeNull()
    expect(reps(c, 40_000, 6, ['lean'])).toEqual(['lean short', 'lean again', 'lean easier'])
  })
  it('is not said after an offer to rest', () => {
    const c = new Coach()
    reps(c, 0, 4, ['fast'])
    expect(reps(c, 50_000, 2, ['shallow'])).toEqual([])
  })
  it('is not said about the smaller movements that we suggested', () => {
    const c = new Coach()
    expect(reps(c, 0, 3, ['lean']).at(-1)).toBe('lean easier')
    expect(rep(c, 40_000, ['shallow'])).toEqual([])
  })
})
