// Checks collected phrases before the spoken test. It only reports: nothing in the file is changed.
// It never says how the app would understand a phrase, so nobody tunes the keywords before the test is scored.
// npm run heldout [-- file], default private/heldout.tsv. Columns: phrase, language, meaning, person.
import { readFileSync } from 'node:fs'
import { normalise } from '../src/shared/plan.ts'

const MEANINGS = ['pain', 'stop', 'severe']
const file = process.argv[2] ?? 'private/heldout.tsv'
const rows = (path: string) => readFileSync(path, 'utf8').split(/\r?\n/).slice(1).filter((l) => l.trim()).map((l) => l.split('\t').map((c) => c.trim()))

const known = new Set(rows('samples/voice-commands.tsv').map(([p]) => normalise(p!)))
const seen = new Set<string>()
const count: Record<string, number> = Object.fromEntries(MEANINGS.map((m) => [m, 0]))
const people = new Set<string>()
const problems: string[] = []

rows(file).forEach(([phrase = '', language, meaning = '', person], i) => {
  const key = normalise(phrase)
  const at = `line ${i + 2} "${phrase}"`
  if (!key || !language || !person || !MEANINGS.includes(meaning)) problems.push(`${at}: needs phrase, language, ${MEANINGS.join('/')} and person`)
  else if (known.has(key)) problems.push(`${at}: already in voice-commands.tsv, remove it`)
  else if (seen.has(key)) problems.push(`${at}: repeated`)
  else { seen.add(key); count[meaning]!++; people.add(person) }
})

for (const p of problems) console.log(p)
console.log(`${seen.size} of 50 new phrases from ${people.size} people: ${MEANINGS.map((m) => `${count[m]} ${m}`).join(', ')}`)
if (problems.length || seen.size < 50) process.exitCode = 1
