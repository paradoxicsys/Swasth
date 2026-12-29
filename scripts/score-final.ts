// Scores the rules in form.ts, as they are, on seeds nobody tuned on. It reports and changes nothing.
// npx tsx scripts/score-final.ts <part> [pictures a second...] [--shake=0,0.3,0.5,0.8] [--json]
// Parts: reps, still, small, holds, pace, people. Give one speed and one shake to stay near a minute.
// --json prints every exercise on its own, one line each. Run at most three at once.
// Our own figures with made-up shaking, and two people. This is not proof that it is right for patients.
import { FIGURES, person, TRUTH } from '../test/replay.ts'
import { GROUPS, interval, left, over, pace, part, rate, rest, SEEDS, steady, sum, whole, type Counts, type Tally } from '../test/measure.ts'

const args = process.argv.slice(2), json = args.includes('--json'), [what = '', ...given] = args.filter((a) => !a.startsWith('--')), only = args.find((a) => a.startsWith('--shake='))?.slice(8).split(',').map(Number)
const speeds = given.length ? given.map(Number) : [4, 6, 8, 13]
const SHAKES = [[0, 0] as [number, number], ...[0.003, 0.005, 0.008].flatMap((size) => [0, 0.7, 0.9].map((from): [number, number] => [size, from]))].filter(([size]) => !only || only.includes(size * 100))
const pct = (n: number, of: number) => { const [a, b] = interval(n, of); return `${n}/${of} (${(100 * a).toFixed(1)}-${(100 * b).toFixed(1)}%)` }
const per = (n = 0, minutes: number) => { const [a, b] = rate(n, minutes); return `${((100 * n) / minutes).toFixed(1)} (${a.toFixed(1)}-${b.toFixed(1)})` }
const cues = (c: Counts) => Object.entries(c).filter(([k]) => k.startsWith('cue ')).map(([k, n]) => `${k.slice(4)} ${n}`).join(', ') || 'none'

const wholeRow = (c: Counts) => `exact ${pct(c.exact!, c.sets!)}  missed ${c.missed}  extra ${c.extra}  of ${c.reps}  small ${c.small}  sets with a cue ${pct(c.cued!, c.sets!)}: ${cues(c)}`
const holdRow = (c: Counts) => `started ${c.started ?? 0}/${c.holds}  paused ${pct(c.paused ?? 0, c.started ?? 0)}  told to come back after the sheet's time by ${Math.round((c.over ?? 0) / (c.started || 1))} ms, longest ${Math.round(c['longest over'] ?? 0)}, over 1 s ${c['over by 1 s'] ?? 0}, never ${c.endless ?? 0}`
const leftRow = (c: Counts) => `started ${c.started ?? 0}/${c.holds}  noticed ${c.noticed ?? 0}  after ${Math.round((c.wait ?? 0) / (c.noticed || 1))} ms, longest ${Math.round(c['longest wait'] ?? 0)}  called whole ${c['called full'] ?? 0}  written down too long by ${Math.round((c.wrote ?? 0) / (c.written || 1))} ms, longest ${Math.round(c['longest wrote'] ?? 0)}`
const PARTS: Record<string, [string, Parameters<typeof over>[3], (c: Counts) => string][]> = {
  reps: [['whole', (f, l) => whole(f, l), wholeRow]],
  still: [['still', rest, (c) => `${c.minutes} min, in 100: reps ${per(c.reps, c.minutes!)}  small ${per(c.small, c.minutes!)}  spoken ${per(c.spoken, c.minutes!)}  cues ${cues(c)}`]],
  small: [0.3, 0.5, 0.7].map((share) => [`${share * 100}%`, (f, l) => part(f, l, share), (c) => `answered ${pct(c.answered!, c.tries!)}  too many ${c.over}  counted ${c.counted}`]),
  holds: [['steady 100%', (f, l) => steady(f, l), holdRow], ['steady 70%', (f, l) => steady(f, l, 0.7), holdRow], ['left 100%', (f, l) => left(f, l), leftRow], ['left 70%', (f, l) => left(f, l, 0.7), leftRow]],
  pace: [1260, 2100, 2800].map((rep) => [`${rep / 1000} s`, (f, l) => pace(f, l, rep), (c) => `called fast ${pct(c.fast!, c.sets!)}  counted ${c.counted}/${c.reps}`]),
}

if (what === 'people') {
  for (const fps of [0, ...speeds]) for (const [size, from] of SHAKES) {
    const c = Object.fromEntries((['squat', 'pushup'] as const).map((move) => {
      const runs = (size ? SEEDS : SEEDS.slice(0, 1)).map((seed) => person(move, { size, from, seed, ...(fps && { step: 1000 / fps }) }))
      return [move, `exact ${runs.filter((r) => r.reps.length === TRUTH[move]).length}/${runs.length} counts ${runs.map((r) => r.reps.length).join(' ')} small ${runs.reduce((a, r) => a + r.small.length, 0)} cues ${runs.flatMap((r) => r.cues.map((x) => x.cue)).join(' ') || 'none'}`]
    }))
    for (const [move, text] of Object.entries(c)) console.log(`${fps || 'all'} pictures  shake ${size * 100}%/${from}  ${move} (${TRUTH[move as 'squat']}): ${text}`)
  }
} else if (PARTS[what]) {
  for (const fps of speeds) for (const [size, from] of SHAKES) for (const [name, one, row] of PARTS[what]!) {
    const t: Tally = over(FIGURES, SEEDS, { step: 1000 / fps, size, from }, one)
    if (json) { for (const [move, c] of t) console.log(JSON.stringify({ part: what, name, fps, size, from, move, ...c })); continue }
    for (const [group, figures] of Object.entries(GROUPS)) console.log(`${fps}/s  shake ${size * 100}%/${from}  ${name}  ${group}: ${row(sum(t, (m) => figures.some((f) => f.split(' ')[1] === m)))}`)
  }
} else { console.error(`Which part? ${[...Object.keys(PARTS), 'people'].join(', ')}`); process.exitCode = 1 }
