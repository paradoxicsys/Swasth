import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { lineFor, readFrames, readTruth, score, setsOf, totals } from '../scripts/score-recording.ts'
import { ARRIVED, holds, kept, leaves, live, person, reps, still, type Figure } from './replay.ts'

// Recordings made from our figures, saved the way ?debug=1 saves them.
const knee: Figure = 'man knee_extension right', LOOKS = { save: true, size: 0.003, from: 0.7, seed: 77 }
const good = reps({ n: 8, lead: 5000 }), some = reps({ n: 4, share: 0.3 })
const files = {
  'good.json': live(knee, good.doing, good.until, LOOKS, { reps: 20 }, { ready: 3000 }).saved,
  'small.json': live(knee, some.doing, some.until, { save: true }, { reps: 20 }).saved,
  'still.json': live(knee, still, 60_000, LOOKS, { reps: 20 }).saved,
  'kept.json': live(knee, holds(knee, kept()), ARRIVED + 24_000, LOOKS, { reps: 2, hold: 5 }).saved,
  'left.json': live(knee, holds(knee, leaves(1500)), ARRIVED + 9000, LOOKS, { reps: 1, hold: 5 }).saved,
}
const TRUTH = `file,set,reps,small,kept,left,hold,still,mistake,note
good.json,,8,,,,,,,P1, at a table
small.json,,0,4,,,,,,
still.json,,,,,,,yes,,
kept.json,,,,2,,5,,,
left.json,,,,0,1,5,,,`

describe('scoring a saved recording', () => {
  const { rows, problems } = readTruth(TRUTH), all = rows.map((r) => score(readFrames(JSON.stringify(files[r.file as keyof typeof files])), [r])), [a, b, c, d, e] = all.map((x) => x.results[0]!)
  it('finds what was done, and puts it next to the truth', () => {
    expect([...problems, ...all.flatMap((x) => x.problems)]).toEqual([])
    expect(a!.found).toMatchObject({ move: 'knee_extension', reps: 8, small: 0, cues: [] })
    expect(b!.found).toMatchObject({ reps: 0, small: 4, spoken: 2 })
    expect(c!.found).toMatchObject({ reps: 0, small: 0 })
    expect(d!.found).toMatchObject({ kept: 2, left: 0 })
    expect(e!.found).toMatchObject({ kept: 0, left: 1 })
    expect(lineFor(a!)).toContain('repetitions 8 of 8, small ones 0 of 0')
    expect(lineFor({ ...a!, truth: { ...a!.truth, reps: 10 } })).toContain('repetitions 8 of 10 (-2)')
    expect(totals(all.map((x) => x.results[0]!)).at(-1)).toMatch(/^ALL: repetitions 8 of 8 .*holds kept 2 of 2 .*holds left early 1 of 1 .*still for 1\.0 minutes/)
  })
  it('a real person', () => expect(score(person('squat', { save: true }).saved, [{ file: 'x', reps: 5 }]).results[0]!.found.reps).toBe(5))
  it('scores each set on its own', () => {
    const two = [...files['good.json'], ...files['small.json'].map((f) => ({ ...f, t: f.t + 200_000, set: f.set.replace('0:1', '0:2') }))]
    expect(setsOf(two)).toHaveLength(2)
    const r = score(two, [{ file: 'x', set: 1, reps: 8 }, { file: 'x', set: 2, reps: 0, small: 4 }])
    expect(r.results.map((x) => [x.found.reps, x.found.small])).toEqual([[8, 0], [0, 4]])
    expect(score(two, [{ file: 'x', set: 1, reps: 8 }]).problems[0]).toContain('nothing is written down for set 2')
    expect(score(two, [{ file: 'x', set: 3, reps: 8 }]).problems[0]).toContain('there is no set 3')
  })
  it('says what is wrong with the table, and never guesses', () => {
    expect(readTruth('file;reps\r\na.json;eight\r\n').problems).toEqual(['truth.csv line 2: reps is not a whole number: "eight"', 'truth.csv line 2: nothing says what was done'])
    expect(readTruth('file,kept\na.json,3').problems[0]).toContain('seconds')
    expect(readTruth('file,still,reps\na.json,yes,3').problems[0]).toContain('still')
    expect(readTruth('file,rep\na.json,3').problems).toEqual(['truth.csv: unknown column "rep"'])
    expect(() => readFrames('[]')).toThrow(); expect(() => readFrames('[{"t":1}]')).toThrow('debug=1')
  })
})

describe('from the command line', () => {
  const dir = mkdtempSync(join(tmpdir(), 'recordings-')), run = (...args: string[]) => spawnSync(process.execPath, ['--import', 'tsx', 'scripts/score-recording.ts', ...args], { encoding: 'utf8' })
  afterAll(() => rmSync(dir, { recursive: true }))
  for (const [name, frames] of Object.entries(files)) writeFileSync(join(dir, name), JSON.stringify(frames))
  writeFileSync(join(dir, 'truth.csv'), TRUTH)
  it('reads one file, and a folder', () => {
    const one = run(join(dir, 'good.json'), 'reps=8')
    expect(one.stdout).toContain('repetitions 8 of 8'); expect(one.status).toBe(0)
    const all = run(dir)
    expect(all.stdout).toContain('Totals'); expect(all.stdout).not.toContain('To check'); expect(all.status).toBe(0)
    expect(run(join(dir, 'good.json')).stderr).toContain('nothing says what was done')
    writeFileSync(join(dir, 'extra.json'), 'not json')
    expect(run(dir).stdout).toContain('extra.json: nothing usable')
  }, 30_000)
})
