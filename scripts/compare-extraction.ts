// Scores Extract against Parse + Sarvam 105B on the sample sheets. Needs SARVAM_API_KEY.
import { readdirSync, readFileSync } from 'node:fs'
import { viaExtract, viaParse } from '../src/server/extract.ts'
import { normalise } from '../src/shared/plan.ts'
import { FIELDS, type ExerciseValues } from '../src/shared/types.ts'

const sheets = readdirSync('samples').filter((f) => f.endsWith('.expected.json')).map((f) => JSON.parse(readFileSync(`samples/${f}`, 'utf8')) as { sheet: string; exercises: ExerciseValues[] })
const same = (a: unknown, b: unknown) => (typeof a === 'string' && typeof b === 'string' ? normalise(a) === normalise(b) : (a ?? null) === (b ?? null))

const lines = await Promise.all(sheets.flatMap((s) => ([['extract', viaExtract], ['parse', viaParse]] as const).map(async ([name, read]) => {
  const t = performance.now()
  try {
    const plan = await read({ data: readFileSync(`samples/${s.sheet}`), filename: s.sheet, mime: 'image/png' })
    let right = 0
    const wrong: string[] = []
    s.exercises.forEach((want, i) => FIELDS.forEach((f) => {
      const got = plan.exercises[i]
      if (got && same(got[f], want[f])) right++
      else wrong.push(`${got?.fields[f].status === 'uncertain' ? 'flagged' : 'NOT FLAGGED'}: ${want.name}.${f} wanted ${JSON.stringify(want[f])}, got ${JSON.stringify(got?.[f])}`)
    }))
    const total = s.exercises.length * FIELDS.length
    return `${name.padEnd(8)}${s.sheet.padEnd(36)}${right}/${total} exact, ${plan.exercises.length}/${s.exercises.length} exercises, ${Math.round(performance.now() - t)} ms${wrong.map((w) => `\n    ${w}`).join('')}`
  } catch (e) { return `${name.padEnd(8)}${s.sheet.padEnd(36)}FAILED: ${(e as Error).message}` }
})))
console.log(lines.join('\n'))
