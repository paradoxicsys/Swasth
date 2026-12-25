import { z } from 'zod'
import { FIELDS, NUMBER_FIELDS, type Exercise, type ExerciseValues, type FieldMeta, type FieldName, type NumberField, type Plan, type Side } from './types.ts'

export const CONFIDENCE_FLOOR = 0.8

/** Limits only catch misreads and typos. They are not clinical advice. */
const LIMITS: Record<NumberField, number> = {
  repetitions: 200, duration_seconds: 3600, hold_seconds: 300, sets: 20, rest_seconds: 900,
}

const text = z.string().trim().transform((s) => s || null).nullable().catch(null)
const num = z
  .union([z.number(), z.string().trim().regex(/^\d+$/).transform(Number)])
  .nullable()
  .catch(null)
const sideSchema = z.string().trim().toLowerCase().pipe(z.enum(['left', 'right', 'both'])).nullable().catch(null)

export const rawExerciseSchema = z.object({
  name: text.default(null),
  instruction_text: text.default(null),
  side: sideSchema.default(null),
  repetitions: num.default(null),
  duration_seconds: num.default(null),
  hold_seconds: num.default(null),
  sets: num.default(null),
  rest_seconds: num.default(null),
  frequency_text: text.default(null),
  precautions_text: text.default(null),
  source_text: text.default(null),
})
export type RawExercise = z.infer<typeof rawExerciseSchema>
export const rawPlanSchema = z.object({ exercises: z.array(z.unknown()).max(40) })

/** Hindi and Kannada digits to ASCII, lower case, punctuation to spaces. */
export function normalise(s: string): string {
  return s
    .normalize('NFC')
    .replace(/\u093c/g, '') // nukta, and chandrabindu below: spelled both ways in real transcripts
    .replace(/\u0901/g, '\u0902')
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .replace(/[೦-೯]/g, (d) => String(d.charCodeAt(0) - 0x0ce6))
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim()
}

const NUMBER_WORDS: Record<number, string[]> = {
  1: ['one', 'once', 'ek', 'एक'], 2: ['two', 'twice', 'do', 'दो'], 3: ['three', 'thrice', 'teen', 'तीन'],
  4: ['four', 'char', 'चार'], 5: ['five', 'paanch', 'पांच', 'पाँच'], 6: ['six', 'chhe', 'छह'],
  8: ['eight', 'aath', 'आठ'], 10: ['ten', 'das', 'दस'], 12: ['twelve', 'barah', 'बारह'],
  15: ['fifteen', 'pandrah', 'पंद्रह'], 20: ['twenty', 'bees', 'बीस'], 30: ['thirty', 'tees', 'तीस'],
}

const UNITS: Record<NumberField, RegExp> = {
  repetitions: /\b(reps?|repetitions?|times|baar|bar|x)\b|बार|ಬಾರಿ|\dx/u,
  duration_seconds: /\b(s|secs?|seconds?|mins?|minutes?)\b|सेक|मिनट|\d(s|sec|min)/u,
  hold_seconds: /\b(holds?|holding|secs?|seconds?|roke\w*)\b|रोक|होल्ड|\d(s|sec)/u,
  sets: /\b(sets?|x)\b|सेट|ಸೆಟ್|\dx/u,
  rest_seconds: /\b(rest|gap|relax|break|aaram|aram)\b|आराम|विश्राम/u,
}

/** Is this number, with a unit that fits the field, really in the sheet's own words? */
export function numberIsTraceable(field: NumberField, value: number, source: string): boolean {
  const s = normalise(source)
  const seen = new Set((s.match(/\d+/g) ?? []).map(Number))
  const written = (n: number) => seen.has(n) || (NUMBER_WORDS[n] ?? []).some((w) => s.split(' ').includes(w))
  const minutes = /\b(mins?|minutes?)\b|मिनट|\dmin/u.test(s) && value % 60 === 0 && written(value / 60)
  return (written(value) || minutes) && UNITS[field].test(s)
}

/** "reps?" or "hold ?? sec": the sheet itself is unsure, so an empty value still needs the user's eye. */
const DOUBT: Record<NumberField, RegExp> = {
  repetitions: /(reps?|repetitions?|times|baar|बार)\s*\?|\?\s*(reps?|times|baar|बार)/i,
  duration_seconds: /(mins?|minutes?|मिनट)\s*\?|\?\s*(mins?|minutes?|मिनट)/i,
  hold_seconds: /hold[^.,;\n—–-]*\?|\?\s*(s|secs?|seconds?)?\s*hold/i,
  sets: /(sets?|सेट)\s*\?|\?\s*(sets?|सेट)/i,
  rest_seconds: /rest[^.,;\n—–-]*\?|\?\s*(s|secs?|seconds?)?\s*rest/i,
}

const SIDE_WORDS: Record<Side, RegExp> = {
  left: /\b(left|lt|l|baya|bayan|baayein|bayen)\b|बाय|बाएं|बाएँ|ಎಡ/u,
  right: /\b(right|rt|r|daya|dayan|daayein|dayen)\b|दाय|दाएं|दाएँ|ಬಲ/u,
  both: /\b(both|each|bilateral|b l|dono|donon|alternate)\b|दोनों|ಎರಡೂ/u,
}

export const sideIsTraceable = (side: Side, source: string) => SIDE_WORDS[side].test(normalise(source))

export function textIsTraceable(value: string, source: string): boolean {
  const have = new Set(normalise(source).split(' '))
  const words = normalise(value).split(' ').filter(Boolean)
  return words.length > 0 && words.filter((w) => have.has(w)).length / words.length >= 0.7
}

export type Confidences = Partial<Record<FieldName, number | null>>

/**
 * Turns untrusted model output into an Exercise. A value that cannot be traced to
 * the sheet's words is flagged for the user; an impossible number becomes null.
 */
export function buildExercise(raw: unknown, id: string, confidences: Confidences = {}): Exercise {
  const r = rawExerciseSchema.parse(raw && typeof raw === 'object' ? raw : {})
  const source = r.source_text
  const values: ExerciseValues = {
    name: r.name, instruction_text: r.instruction_text, side: r.side,
    repetitions: r.repetitions, duration_seconds: r.duration_seconds, hold_seconds: r.hold_seconds,
    sets: r.sets, rest_seconds: r.rest_seconds,
    frequency_text: r.frequency_text, precautions_text: r.precautions_text,
  }
  const fields = {} as Record<FieldName, FieldMeta>
  for (const f of FIELDS) {
    const confidence = confidences[f] ?? null
    let reason: string | undefined
    let value = values[f]
    if (typeof value === 'number' && !validNumber(f as NumberField, value)) {
      reason = `Read as ${value}, which cannot be right`
      value = null
      ;(values as unknown as Record<string, unknown>)[f] = null
    }
    if (value === null) {
      if (!reason && source && isNumberField(f) && DOUBT[f].test(source)) reason = 'The sheet has a question mark here'
      fields[f] = { status: reason ? 'uncertain' : 'missing', confidence, source_text: source, ...(reason && { reason }) }
      continue
    }
    if (!source) reason = 'No matching words found on the sheet'
    else if (typeof value === 'number') {
      if (!numberIsTraceable(f as NumberField, value, source)) reason = 'This number was not found in the sheet’s words'
      else if (DOUBT[f as NumberField].test(source) || new RegExp(`(^|\\D)${value}\\s*\\?`).test(source)) reason = 'The sheet has a question mark here'
    } else if (f === 'side') {
      if (!sideIsTraceable(value as Side, source)) reason = 'The side was not found in the sheet’s words'
    } else if (!textIsTraceable(value, source)) reason = 'This wording differs from the sheet'
    if (!reason && confidence === null) reason = 'The reader gave no confidence for this'
    if (!reason && confidence !== null && confidence < CONFIDENCE_FLOOR) reason = 'Hard to read on the sheet'
    fields[f] = { status: reason ? 'uncertain' : 'read', confidence, source_text: source, ...(reason && { reason }) }
  }
  const known = FIELDS.map((f) => (values[f] === null ? null : fields[f].confidence)).filter((c): c is number => c !== null)
  return refresh({
    ...values, id, source_text: source, fields, excluded: false, spoken: {},
    confidence: known.length ? Math.min(...known) : null, needs_confirmation: false,
  })
}

export function validNumber(f: NumberField, n: number): boolean {
  return Number.isInteger(n) && n > 0 && n <= LIMITS[f]
}
export const maxFor = (f: NumberField) => LIMITS[f]
export const isNumberField = (f: FieldName): f is NumberField => (NUMBER_FIELDS as readonly string[]).includes(f)

function refresh(e: Exercise): Exercise {
  return { ...e, needs_confirmation: FIELDS.some((f) => e.fields[f].status === 'uncertain') }
}

export function editField(e: Exercise, f: FieldName, value: string | number | null): Exercise {
  const meta: FieldMeta = { ...e.fields[f], status: 'edited' }
  delete meta.reason
  // Changed instructions make any earlier translation wrong.
  const spoken = f === 'instruction_text' ? {} : e.spoken
  return refresh({ ...e, [f]: value, spoken, fields: { ...e.fields, [f]: meta } } as Exercise)
}

/** The user checked these uncertain values against the sheet and accepts them. */
export function acceptField(e: Exercise, f: FieldName): Exercise {
  if (e.fields[f].status !== 'uncertain') return e
  return refresh({ ...e, fields: { ...e.fields, [f]: { ...e.fields[f], status: e[f] === null ? 'missing' : 'confirmed' } } })
}

export function emptyExercise(id: string): Exercise {
  const e = buildExercise({}, id)
  for (const f of FIELDS) e.fields[f] = { status: 'missing', confidence: null, source_text: null }
  return refresh(e)
}

/** Everything that still blocks confirmation, in words the user can act on. */
export function planProblems(plan: Plan): string[] {
  const active = plan.exercises.filter((e) => !e.excluded)
  if (!active.length) return ['Add or include at least one exercise.']
  return active.flatMap((e, i) => {
    const label = e.name ?? `Exercise ${i + 1}`
    const out: string[] = []
    if (!e.name) out.push(`${label} needs a name.`)
    if (e.needs_confirmation) out.push(`${label} has highlighted details to check.`)
    if (e.repetitions && e.duration_seconds) out.push(`${label} has both repetitions and a duration. Keep one.`)
    for (const f of NUMBER_FIELDS) if (e[f] !== null && !validNumber(f, e[f])) out.push(`${label}: ${f.replace('_', ' ')} must be a whole number from 1 to ${LIMITS[f]}.`)
    return out
  })
}

export function confirmPlan(plan: Plan, now: number): Plan {
  const problems = planProblems(plan)
  if (problems.length) throw new Error(problems.join(' '))
  return { ...plan, confirmed_at: now }
}

/** A translation may not add, drop or change any number. */
export function sameNumbers(a: string, b: string): boolean {
  const nums = (s: string) => (normalise(s).match(/\d+/g) ?? []).map(Number).sort((x, y) => x - y).join()
  return nums(a) === nums(b)
}
