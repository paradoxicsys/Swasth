// Asks Prism what each sentence in samples/hands-free.tsv means, for the real server rules. It uses the API key.
//   npm run handsfree [-- file]     two columns: what was said, and what should happen
// Expected: the number of the exercise, an intent, `halt` for a stop or a pause, or `wish:...` on the report.
// The list it is told: 1 is finished, 2 was skipped, 3 is being done, 4 is still to come.
import { readFileSync } from 'node:fs'
import { classify, SarvamError, wishFor, type Listed } from '../src/server/sarvam.ts'
import { aim, decide } from '../src/shared/safety.ts'

const LIST: Listed[] = [{ name: 'Seated knee extension', state: 'done' }, { name: 'Heel slides', state: 'left_out' }, { name: 'Straight leg raise', state: 'now' }, { name: 'Standing calf raises', state: 'later' }]
const rows = readFileSync(process.argv[2] ?? 'samples/hands-free.tsv', 'utf8').trim().split(/\r?\n/).slice(1).map((l) => l.split('\t') as [string, string])

async function meaning(said: string, wish: boolean, tries = 0): Promise<string> {
  try {
    if (wish) return `wish:${(await wishFor(said)).wish}`
    const { top, which, ...p } = await classify(said, LIST)
    const { intent, target } = aim(decide(p, top), top, which, { now: 2, to_app: p.to_app })
    return target === null ? intent : String(target + 1)
  } catch (e) {
    if (!(e instanceof SarvamError) || e.status !== 429 || tries > 4) throw e
    await new Promise((r) => setTimeout(r, 2500 * (tries + 1)))
    return meaning(said, wish, tries + 1)
  }
}
let right = 0, next = 0
await Promise.all([0, 1, 2, 3].map(async () => {
  while (next < rows.length) {
    const [said, want] = rows[next++]!
    const got = await meaning(said, want.startsWith('wish:')).catch((e: Error) => e.message)
    // Leaving this one out and moving on do the same thing.
    if (got === want || (want === 'skip' && got === 'next') || (want === 'halt' && (got === 'stop' || got === 'pause'))) right++
    else console.log(`${said}: expected ${want}, got ${got}`)
  }
}))
console.log(`${right} of ${rows.length} as expected`)
