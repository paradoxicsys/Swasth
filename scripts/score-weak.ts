// Looks for what breaks the rules in form.ts: the same good movement, with one thing different each time.
// npx tsx scripts/score-weak.ts <reps|still|holds> [pictures a second] [words from the names of the cases]
// It reports and changes nothing. Our own figures with made-up shaking, not proof for patients.
import { GROUPS, interval, over, rest, SEEDS, steady, sum, whole, type Counts } from '../test/measure.ts'
import { ARRIVED, holds, kept, live, passes, reps, top, track, type Doing, type Figure, type Looks } from '../test/replay.ts'

const [what = '', fps = '13', ...words] = process.argv.slice(2), BASE: Looks = { step: 1000 / Number(fps), size: 0.005, from: 0.7 }
type One = (f: Figure, looks: Looks) => Counts
const N = 6
const counted = (f: Figure, looks: Looks, doing: Doing, until: number, n = N): Counts => {
  const r = track(f, doing, until, looks), got = r.reps.length, c: Counts = { sets: 1, reps: n, missed: Math.max(0, n - got), extra: Math.max(0, got - n), exact: +(got === n), small: r.small.length, cued: +(r.cues.length > 0), unseen: r.pictures - r.ok, pictures: r.pictures }
  for (const { cue } of r.cues) c[`cue ${cue}`] = (c[`cue ${cue}`] ?? 0) + 1
  return c
}
/** Out and back smoothly every 5.6 s, going back only to `low` of the way between two. */
const never = (low: number): One => (f, l) => counted(f, l, (t) => ({ at: top(f), share: t < 2500 || t > 2500 + N * 5600 ? 0 : Math.max(t < 5300 || t > 2500 + (N - 0.5) * 5600 ? 0 : low, Math.sin((Math.PI * (t - 2500)) / 5600) ** 2) }), 2500 + N * 5600 + 1200)
/** Only the part in which the figure moves, one straight after the other. */
const noRest = (rep: number, lead = 2500): One => (f, l) => {
  const r = reps({ n: N, rep, lead }), from = passes(f, 0.03), to = passes(f, 0.03, true)
  return counted(f, l, (t) => { const w = r.doing(t)!; return t < lead || t >= r.ends.at(-1)! ? w : { ...w, at: from + w.at * (to - from) } }, r.until)
}
const wholeAs = (how: Parameters<typeof whole>[2], looks: Looks = {}): One => (f, l) => whole(f, { ...l, ...looks }, how)
/** Two sets with a rest of ten seconds, the second begun `after` ms after its rest is over. */
const twoSets = (after: number): One => (f, l) => {
  const r = reps({ n: 4 }); let from = -1
  const x = live(f, (t, s) => { if (s!.set === 1) return r.doing(t); if (s!.phase === 'resting' || s!.phase === 'completed') return { at: 0 }; if (from < 0) from = t; return r.doing(t - from - after + 2500) }, 90_000, l, { reps: 4, sets: 2, rest: 10 })
  const second = x.log.filter((e) => e.type === 'camera_rep' && e.set === 2).length
  return { sets: 1, reps: 4, missed: 4 - second, extra: 0, exact: +(second === 4), small: x.small.length, cued: +(x.cues.length > 0), unseen: 0, pictures: x.pictures }
}
/** They say start and move at once, after the camera has watched them stand for `ready` ms. */
const atOnce = (ready: number): One => (f, l) => {
  const r = reps({ n: 4, lead: ready }), x = live(f, r.doing, r.until, l, { reps: 20 }, { ready }), got = x.camera?.reps ?? 0
  return { sets: 1, reps: 4, missed: Math.max(0, 4 - got), extra: Math.max(0, got - 4), exact: +(got === 4), small: x.small.length, cued: 0, unseen: 0, pictures: x.pictures }
}
const slide = (to: number, from = 2500, long = 34_000) => (t: number) => to * Math.max(0, Math.min(1, (t - from) / long))
const only = (joints: number[], by: number) => ({ more: (j: number) => (joints.includes(j) ? by : 1) })

const REPS: Record<string, One> = {
  'as usual': wholeAs({}),
  'first picture half a step later': (f, l) => whole(f, { ...l, start: l.step! / 2 }),
  'moves 0.3 s after the camera starts': wholeAs({ lead: 300 }), 'moves 0.6 s after the camera starts': wholeAs({ lead: 600 }), 'moves 1.2 s after the camera starts': wholeAs({ lead: 1200 }),
  'watched 1.5 s, then moves at once': atOnce(1500), 'watched 3 s, then moves at once': atOnce(3000),
  'second set, begun at once': twoSets(0), 'second set, begun after 0.5 s': twoSets(500), 'second set, begun after 1 s': twoSets(1000),
  'slow: 10 s each': wholeAs({ rep: 10_000 }), 'slow: 16 s each': wholeAs({ rep: 16_000 }), 'slow: 25 s each': wholeAs({ rep: 25_000 }),
  'no rest between, 4 s each': noRest(4000), 'no rest between, 3 s each': noRest(3000), 'no rest between, 2.5 s each': noRest(2500), 'no rest between, 2 s each': noRest(2000), 'no rest between, begins after 0.3 s': noRest(4000, 300),
  'stops 2 s halfway out': (f, l) => whole(f, l, { pause: { at: passes(f, 0.5), ms: 2000 } }), 'stops 5 s halfway out': (f, l) => whole(f, l, { pause: { at: passes(f, 0.5), ms: 5000 } }),
  'stops 2 s a quarter out': (f, l) => whole(f, l, { pause: { at: passes(f, 0.25), ms: 2000 } }), 'stops 2 s halfway back': (f, l) => whole(f, l, { pause: { at: passes(f, 0.5, true), ms: 2000 } }), 'stops 2 s a quarter out on the way back': (f, l) => whole(f, l, { pause: { at: passes(f, 0.25, true), ms: 2000 } }), 'stops 14 s furthest out': (f, l) => whole(f, l, { pause: { at: top(f), ms: 14_000 } }),
  'sizes 100, 75, 90, 70%': wholeAs({ share: [1, 0.75, 0.9, 0.7] }), 'tiring: 100% to 65%': wholeAs({ share: [1, 0.95, 0.9, 0.8, 0.7, 0.65] }), 'larger than our figure: 120%': wholeAs({ share: 1.2 }),
  'speeds 3, 6, 4, 9 s': wholeAs({ rep: [3000, 6000, 4000, 9000] }),
  'comes back to 10% only': never(0.1), 'comes back to 20% only': never(0.2), 'comes back to 30% only': never(0.3),
  'comes closer, 40% larger': wholeAs({}, { nearer: (t) => 1 + slide(0.4)(t) }), 'goes back, 30% smaller': wholeAs({}, { nearer: (t) => 1 - slide(0.3)(t) }), 'far away: half as large': wholeAs({}, { nearer: () => 0.5 }),
  'moves 15% sideways': wholeAs({}, { aside: slide(0.15) }), 'steps 10% aside in 1 s': wholeAs({}, { aside: slide(0.1, 13_000, 1000) }),
  'facing the other way': wholeAs({}, { mirror: 'way' }), 'other side of the body': wholeAs({}, { mirror: 'side' }),
  'unsure of 2% of points': wholeAs({}, { flicker: 0.02 }), 'unsure of 5% of points': wholeAs({}, { flicker: 0.05 }), 'unsure of 15% of points': wholeAs({}, { flicker: 0.15 }), 'unsure of 30% of points': wholeAs({}, { flicker: 0.3 }),
  '1% of points jump': wholeAs({}, { jump: 0.01 }), '3% of points jump': wholeAs({}, { jump: 0.03 }),
  'uneven pictures, half': wholeAs({}, { uneven: 0.5 }), 'uneven pictures, 90%': wholeAs({}, { uneven: 0.9 }),
  'freezes 0.4 s every 4 s': wholeAs({}, { freeze: { every: 4000, ms: 400 } }), 'freezes 0.6 s every 4 s': wholeAs({}, { freeze: { every: 4000, ms: 540 } }), 'freezes 0.8 s every 4 s': wholeAs({}, { freeze: { every: 4000, ms: 800 } }), 'freezes 0.8 s every 10 s': wholeAs({}, { freeze: { every: 10_000, ms: 800 } }),
  '3 pictures a second': (f, l) => whole(f, { ...l, step: 333 }), '2 pictures a second': (f, l) => whole(f, { ...l, step: 500 }), '1.5 pictures a second': (f, l) => whole(f, { ...l, step: 667 }),
  'knees shake 3 times more': wholeAs({}, only([25, 26], 3)), 'ankles and feet shake 3 times more': wholeAs({}, only([27, 28, 29, 30, 31, 32], 3)), 'wrists shake 3 times more': wholeAs({}, only([15, 16], 3)), 'hips shake 3 times more': wholeAs({}, only([23, 24], 3)), 'shoulders shake 3 times more': wholeAs({}, only([11, 12], 3)),
}
const stillAs = (looks: (l: Looks) => Looks): One => (f, l) => rest(f, looks(l))
const fidget = (share: number, long: number, every: number): One => (f, l) => {
  const r = live(f, (t) => { const u = (t - 5000) % every; return { at: t < 5000 || u > long ? 0 : top(f) * Math.sin((Math.PI * u) / long) ** 2, share } }, 60_000, l, { reps: 50 }), c: Counts = { minutes: 1, reps: r.reps.length, small: r.small.length, spoken: r.lines.filter((x) => x.line.kind === 'small').length }
  for (const { cue } of r.cues) c[`cue ${cue}`] = (c[`cue ${cue}`] ?? 0) + 1
  return c
}
const STILL: Record<string, One> = {
  'as usual': rest,
  'sways 2% to the side every 5 s': stillAs((l) => ({ ...l, aside: (t) => 0.02 * Math.sin((2 * Math.PI * t) / 5000) })), 'leans in and out 5% every 6 s': stillAs((l) => ({ ...l, nearer: (t) => 1 + 0.05 * Math.sin((2 * Math.PI * t) / 6000) })),
  'comes closer, 40% larger': stillAs((l) => ({ ...l, nearer: (t) => 1 + slide(0.4)(t) })), 'far away: half as large': stillAs((l) => ({ ...l, nearer: () => 0.5 })), 'far away: a third as large': stillAs((l) => ({ ...l, nearer: () => 0.33 })),
  'unsure of 5% of points': stillAs((l) => ({ ...l, flicker: 0.05 })), 'unsure of 30% of points': stillAs((l) => ({ ...l, flicker: 0.3 })), '1% of points jump': stillAs((l) => ({ ...l, jump: 0.01 })), '3% of points jump': stillAs((l) => ({ ...l, jump: 0.03 })), '10% of points jump': stillAs((l) => ({ ...l, jump: 0.1 })),
  'uneven pictures, 90%': stillAs((l) => ({ ...l, uneven: 0.9 })),
  'slow drift, 97% carried over': stillAs((l) => ({ ...l, from: 0.97 })), 'slow drift, 99% carried over': stillAs((l) => ({ ...l, from: 0.99 })),
  'knees shake 3 times more': stillAs((l) => ({ ...l, ...only([25, 26], 3) })), 'ankles and feet shake 3 times more': stillAs((l) => ({ ...l, ...only([27, 28, 29, 30, 31, 32], 3) })), 'wrists shake 3 times more': stillAs((l) => ({ ...l, ...only([15, 16], 3) })), 'hips shake 3 times more': stillAs((l) => ({ ...l, ...only([23, 24], 3) })),
  'fidgets: 15% for 1.5 s, every 10 s': fidget(0.15, 1500, 10_000), 'fidgets: 25% for 1.5 s, every 10 s': fidget(0.25, 1500, 10_000), 'fidgets: 40% for 1 s, every 10 s': fidget(0.4, 1000, 10_000),
}
const held = (k: (t: number) => number, sheet = 5): One => (f, l): Counts => {
  const back = kept(), r = live(f, (t, s) => { const w = holds(f, back)(t, s)!; return t < ARRIVED ? w : { ...w, share: k(t - ARRIVED) } }, ARRIVED + sheet * 1000 + 25_000, l, { reps: 1, hold: sheet }), h = r.holds[0]
  if (!h) return { holds: 1 }
  const real = (h.to ?? NaN) - ARRIVED - sheet * 1000
  return { holds: 1, started: 1, paused: +r.lines.some((x) => x.line.kind === 'hold_left'), full: r.camera?.holds?.full ?? 0, over: real || 0, 'longest over': real || 0, 'over by 1 s': +(real > 1000) }
}
const heldAs = (looks: Looks, sheet = 5): One => (f, l) => steady(f, { ...l, ...looks }, 1, sheet)
const HOLDS: Record<string, One> = {
  'as usual': heldAs({}), 'sheet says 10 s': heldAs({}, 10), 'sheet says 30 s': heldAs({}, 30), 'sheet says 30 s, drift of 97%': heldAs({ from: 0.97 }, 30),
  'sinks to 80%': held((t) => 1 - 0.2 * Math.min(1, t / 4000)), 'sinks to 65%': held((t) => 1 - 0.35 * Math.min(1, t / 4000)), 'sinks to 55%': held((t) => 1 - 0.45 * Math.min(1, t / 4000)), 'arrives, then settles at 60%': held((t) => (t < 600 ? 1 : 0.6)), 'arrives, then settles at 50%': held((t) => (t < 600 ? 1 : 0.5)),
  'trembles 10%, 4 a second': held((t) => 1 - 0.1 * (1 + Math.sin(t / 40)) / 2), 'pulses down to 60% every 1.5 s': held((t) => 0.8 + 0.2 * Math.cos((2 * Math.PI * t) / 1500)),
  'comes closer, 20% larger': heldAs({ nearer: (t) => 1 + slide(0.2, 4000, 5000)(t) }), 'far away: half as large': heldAs({ nearer: () => 0.5 }), 'facing the other way': heldAs({ mirror: 'way' }),
  'unsure of 5% of points': heldAs({ flicker: 0.05 }), 'unsure of 30% of points': heldAs({ flicker: 0.3 }), '3% of points jump': heldAs({ jump: 0.03 }), 'uneven pictures, 90%': heldAs({ uneven: 0.9 }), '3 pictures a second': heldAs({ step: 333 }), '2 pictures a second': heldAs({ step: 500 }),
  ...Object.fromEntries([4.9, 5.2, 6, 6.5, 6.9].map((n) => [`${n} pictures a second`, heldAs({ step: 1000 / n })])), 'freezes 0.8 s every 4 s': heldAs({ freeze: { every: 4000, ms: 800 } }),
  'knees shake 3 times more': heldAs(only([25, 26], 3)), 'ankles and feet shake 3 times more': heldAs(only([27, 28, 29, 30, 31, 32], 3)), 'wrists shake 3 times more': heldAs(only([15, 16], 3)),
}

const CASES = { reps: REPS, still: STILL, holds: HOLDS }[what]
if (!CASES) { console.error('Which part? reps, still, holds'); process.exit(1) }
const pct = (n = 0, of = 0) => { const [a, b] = interval(n, of); return `${n}/${of} (${(100 * a).toFixed(1)}-${(100 * b).toFixed(1)}%)` }
const cues = (c: Counts) => Object.entries(c).filter(([k]) => k.startsWith('cue ')).map(([k, n]) => `${k.slice(4)} ${n}`).join(', ') || 'none'
const bad: Record<string, (c: Counts) => number> = { reps: (c) => c.sets! - c.exact! + 0.001 * (c.small ?? 0), still: (c) => c.reps! + c.spoken! + 0.001 * c.small!, holds: (c) => c.holds! - (c.started ?? 0) + (c.paused ?? 0) }
const say: Record<string, (c: Counts) => string> = {
  reps: (c) => `exact ${pct(c.exact, c.sets)} missed ${c.missed} extra ${c.extra} of ${c.reps}, small ${c.small}, sets with a cue ${c.cued} (${cues(c)}), not seen ${((100 * c.unseen!) / c.pictures!).toFixed(0)}%`,
  still: (c) => `${c.minutes} min: reps ${c.reps} small ${c.small} spoken ${c.spoken} cues ${cues(c)}`,
  holds: (c) => `started ${c.started ?? 0}/${c.holds} paused ${pct(c.paused, c.started)} over the sheet by ${Math.round((c.over ?? 0) / (c.started || 1))} ms, longest ${Math.round(c['longest over'] ?? 0)}, over 1 s ${c['over by 1 s'] ?? 0}`,
}
for (const [name, one] of Object.entries(CASES)) {
  if (words.length && !words.some((w) => name.includes(w))) continue
  const t = over(GROUPS['the 15'], SEEDS, BASE, one), worst = [...t].map(([m, c]) => ({ m, c, n: bad[what]!(c) })).filter((x) => x.n >= 1).sort((a, b) => b.n - a.n).slice(0, 5)
  console.log(`${name}: ${say[what]!(sum(t))}${worst.length ? `\n    worst: ${worst.map(({ m, c }) => `${m} ${what === 'reps' ? `${c.exact}/${c.sets} -${c.missed} +${c.extra}` : what === 'still' ? `${c.reps} reps ${c.spoken} spoken` : `${c.started ?? 0} started ${c.paused ?? 0} paused`}`).join(', ')}` : ''}`)
}
