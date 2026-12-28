import { ARRIVED, DEBUG_ONLY, FIGURES, FOLLOWED, holds, kept, leaves, live, partsOf, reps, still, track, type Figure, type Looks } from './replay.ts'

// What is measured, for scripts/score-final.ts and evidence.test.ts. It only counts. It sets no limits.

/**
 * Seeds that no setting was chosen with. They were written down before the first result was seen.
 * Do not tune on them. If you ever do, choose new ones and say so here.
 */
export const SEEDS = [1009, 2027, 3049, 4073, 5101, 6133, 7177, 8219, 9257, 10301]
/** Every figure shakes in its own way, so that ten seeds are not ten times the same shaking for all of them. */
export const seedFor = (seed: number, f: Figure) => seed * 100 + FIGURES.indexOf(f)

export const GROUPS = { 'the 15': FOLLOWED, 'the 4 behind debug': DEBUG_ONLY }
export type Counts = Record<string, number>
/** For each exercise, so that a weak one is not hidden by the others. */
export type Tally = Map<string, Counts>
export const add = (to: Counts, more: Counts) => { for (const [k, n] of Object.entries(more)) to[k] = k.startsWith('longest') ? Math.max(to[k] ?? 0, n) : (to[k] ?? 0) + n; return to }
export function sum(t: Tally, only: (move: string) => boolean = () => true): Counts { const all: Counts = {}; for (const [m, c] of t) if (only(m)) add(all, c); return all }

export function over(figures: readonly Figure[], seeds: readonly number[], looks: Looks, one: (f: Figure, looks: Looks) => Counts): Tally {
  const t: Tally = new Map()
  // Without shaking every seed gives the same.
  for (const f of figures) for (const seed of looks.size ? seeds : seeds.slice(0, 1)) {
    const { move } = partsOf(f)
    t.set(move, add(t.get(move) ?? {}, one(f, { ...looks, seed: seedFor(seed, f) })))
  }
  return t
}

const N = 6
const plus = (c: Counts, key: string, n = 1) => { c[key] = (c[key] ?? 0) + n }
/** Six whole repetitions, done well. */
export function whole(f: Figure, looks: Looks, how: Parameters<typeof reps>[0] = {}): Counts {
  const n = how.n ?? N, { doing, until } = reps({ n, ...how }), r = track(f, doing, until, looks), got = r.reps.length
  const c: Counts = { sets: 1, reps: n, missed: Math.max(0, n - got), extra: Math.max(0, got - n), exact: +(got === n), small: r.small.length, cued: +(r.cues.length > 0), unseen: r.pictures - r.ok, pictures: r.pictures }
  for (const { cue } of r.cues) plus(c, `cue ${cue}`)
  return c
}
/** Six at part of the size. An answer is a repetition or a small attempt. */
export function part(f: Figure, looks: Looks, share: number): Counts {
  const { doing, until } = reps({ n: N, share }), r = track(f, doing, until, looks), got = r.reps.length + r.small.length
  return { tries: N, answered: Math.min(N, got), over: Math.max(0, got - N), counted: r.reps.length }
}
/** A minute of sitting or standing still, with a session listening. */
export function rest(f: Figure, looks: Looks): Counts {
  const r = live(f, still, 60_000, looks, { reps: 50 })
  const c: Counts = { minutes: 1, reps: r.reps.length, small: r.small.length, spoken: r.lines.filter((l) => l.line.kind === 'small').length }
  for (const { cue } of r.cues) plus(c, `cue ${cue}`)
  return c
}
const SHEET = 5
/** One hold, kept until the session says it is over. */
export function steady(f: Figure, looks: Looks, share = 1, sheet = SHEET): Counts {
  const r = live(f, holds(f, kept(), share), ARRIVED + sheet * 1000 + 15_000, looks, { reps: 1, hold: sheet }), h = r.holds[0]
  if (!h) return { holds: 1, never: 1 }
  // From arriving to being told to come back, against the sheet. The first half second is the time it takes to see that they are there.
  const real = (h.to ?? Infinity) - ARRIVED - sheet * 1000
  return { holds: 1, started: 1, paused: +r.lines.some((l) => l.line.kind === 'hold_left'), full: r.camera?.holds?.full ?? 0, late: h.from - ARRIVED, over: Number.isFinite(real) ? real : 0, 'longest over': Number.isFinite(real) ? real : 0, 'over by 1 s': +(real > 1000), endless: +(h.to === null) }
}
/** Left after a second and a half. */
export function left(f: Figure, looks: Looks, share = 1): Counts {
  const AFTER = 1500, r = live(f, holds(f, leaves(AFTER), share), ARRIVED + 15_000, looks, { reps: 1, hold: SHEET }), gone = ARRIVED + AFTER
  if (!r.holds.length || r.holds[0]!.from >= gone) return { holds: 1, never: 1 }
  const seen = r.lines.find((l) => l.line.kind === 'hold_left' && l.t >= gone), log = r.log.find((l) => l.type === 'hold_short'), wrote = log ? log.held_ms! - (gone - r.holds[0]!.from) : 0
  return { holds: 1, started: 1, noticed: +!!seen, wait: seen ? seen.t - gone : 0, 'longest wait': seen ? seen.t - gone : 0, 'called full': r.camera?.holds?.full ?? 0, written: +!!log, wrote, 'longest wrote': wrote }
}
/** Eight at this speed: how many sets are called too fast. */
export function pace(f: Figure, looks: Looks, rep: number): Counts {
  const { doing, until } = reps({ n: 8, rep }), r = track(f, doing, until, looks)
  return { sets: 1, fast: +r.cues.some((c) => c.cue === 'fast'), reps: 8, counted: r.reps.length }
}

/** A simple 95% interval for a share (Wilson). The sets share figures, so the real one is wider. */
export function interval(n: number, of: number): [number, number] {
  if (!of) return [0, 1]
  const z = 1.96, p = n / of, mid = p + (z * z) / (2 * of), by = z * Math.sqrt((p * (1 - p)) / of + (z * z) / (4 * of * of)), d = 1 + (z * z) / of
  return [Math.max(0, (mid - by) / d), Math.min(1, (mid + by) / d)]
}
/** The same for how often something happens (Byar). */
export function rate(n: number, minutes: number): [number, number] {
  const lim = (x: number, z: number) => (x ? x * (1 - 1 / (9 * x) + z / (3 * Math.sqrt(x))) ** 3 : 0)
  return [(100 * lim(n, -1.96)) / minutes, (100 * lim(n + 1, 1.96)) / minutes]
}
