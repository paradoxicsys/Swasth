// Scores Extract against Parse + Sarvam 105B on the sample sheets. Needs SARVAM_API_KEY.
// npm run compare -- https://the-live-site scores the deployed app instead, with no key.
// The app allows 6 readings a minute, so wait a minute between runs.
import { readdirSync, readFileSync } from 'node:fs'
import { viaExtract, viaParse } from '../src/server/extract.ts'
import { normalise } from '../src/shared/plan.ts'
import { FIELDS, type ExerciseValues, type ExtractStatus } from '../src/shared/types.ts'

const sheets = readdirSync('samples').filter((f) => f.endsWith('.expected.json')).map((f) => JSON.parse(readFileSync(`samples/${f}`, 'utf8')) as { sheet: string; exercises: ExerciseValues[] })
const same = (a: unknown, b: unknown) => (typeof a === 'string' && typeof b === 'string' ? normalise(a) === normalise(b) : (a ?? null) === (b ?? null))

const site = process.argv[2]?.replace(/\/$/, '')
const viaSite: typeof viaExtract = async (file) => {
  const form = new FormData()
  form.append('file', new Blob([new Uint8Array(file.data)], { type: file.mime }), file.filename)
  const sent = await fetch(`${site}/api/extract`, { method: 'POST', body: form, signal: AbortSignal.timeout(30_000) })
  const { token, message } = (await sent.json()) as { token?: string; message?: string }
  if (!token) throw new Error(message ?? `status ${sent.status}`)
  for (let i = 0; i < 120; i++) {
    await new Promise((r) => setTimeout(r, 1000))
    const s = (await (await fetch(`${site}/api/extract/${token}`, { signal: AbortSignal.timeout(10_000) })).json()) as ExtractStatus
    if (s.state === 'done') return s.plan
    if (s.state === 'failed') throw new Error(s.message)
  }
  throw new Error('No reading after 2 minutes')
}
const readers = site ? ([['live', viaSite]] as const) : ([['extract', viaExtract], ['parse', viaParse]] as const)

const lines = await Promise.all(sheets.flatMap((s) => readers.map(async ([name, read]) => {
  const t = performance.now()
  try {
    const plan = await read({ data: readFileSync(`samples/${s.sheet}`), filename: s.sheet, mime: 'image/png' })
    let right = 0
    const wrong: string[] = []
    s.exercises.forEach((want, i) => FIELDS.forEach((f) => {
      const got = plan.exercises[i]
      if (got && same(got[f], want[f])) right++
      else wrong.push(`${!got ? 'EXERCISE MISSING' : got.fields[f].status === 'uncertain' ? 'flagged' : 'NOT FLAGGED'}: ${want.name}.${f} wanted ${JSON.stringify(want[f])}, got ${JSON.stringify(got?.[f])}`)
    }))
    const total = s.exercises.length * FIELDS.length
    return `${name.padEnd(8)}${s.sheet.padEnd(36)}${right}/${total} exact, ${plan.exercises.length}/${s.exercises.length} exercises, ${Math.round(performance.now() - t)} ms${wrong.map((w) => `\n    ${w}`).join('')}`
  } catch (e) { return `${name.padEnd(8)}${s.sheet.padEnd(36)}FAILED: ${(e as Error).message}` }
})))
console.log(lines.join('\n'))
