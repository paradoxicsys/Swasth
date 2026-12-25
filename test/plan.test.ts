import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { acceptField, buildExercise, confirmPlan, editField, numberIsTraceable, planProblems, sameNumbers } from '../src/shared/plan.ts'
import { FIELDS, type Plan } from '../src/shared/types.ts'

const sure = Object.fromEntries(FIELDS.map((f) => [f, 0.99]))
const base = { name: 'Heel slides', repetitions: 10, sets: 2, source_text: 'Heel slides 10 reps x 2 sets' }
const plan = (...exercises: Plan['exercises']): Plan => ({ source: 'document', confirmed_at: null, exercises })

describe('extraction validation', () => {
  it('keeps missing details missing', () => {
    const e = buildExercise(base, 'a', sure)
    expect(e.hold_seconds).toBeNull()
    expect(e.fields.hold_seconds.status).toBe('missing')
    expect(e.needs_confirmation).toBe(false)
  })
  it('flags an invented number even at high confidence', () => {
    const e = buildExercise({ ...base, hold_seconds: 5 }, 'a', sure)
    expect(e.fields.hold_seconds.status).toBe('uncertain')
    expect(planProblems(plan(e))).toHaveLength(1)
  })
  it('flags an invented side, low confidence, and absent confidence', () => {
    expect(buildExercise({ ...base, side: 'left' }, 'a', sure).fields.side.status).toBe('uncertain')
    expect(buildExercise(base, 'a', { ...sure, sets: 0.4 }).fields.sets.status).toBe('uncertain')
    expect(buildExercise(base, 'a').needs_confirmation).toBe(true)
  })
  it('drops impossible values but still asks about them', () => {
    const e = buildExercise({ ...base, repetitions: 1000 }, 'a', sure)
    expect(e.repetitions).toBeNull()
    expect(e.fields.repetitions.status).toBe('uncertain')
  })
  it('flags a number the sheet itself doubts', () => {
    const e = buildExercise({ name: 'Scap squeeze', repetitions: 10, hold_seconds: 5, source_text: 'Scap squeeze - 10 reps, hold 5 ?? sec' }, 'a', sure)
    expect(e.fields.hold_seconds.status).toBe('uncertain')
    expect(e.fields.repetitions.status).toBe('read')
  })
  it('survives junk', () => {
    for (const junk of [null, 'x', { repetitions: { a: 1 }, side: 'upward', sets: 2.5 }]) expect(() => buildExercise(junk, 'a')).not.toThrow()
  })
  it('reads units, minutes and Hindi digits', () => {
    expect(numberIsTraceable('duration_seconds', 60, 'swing 1 min')).toBe(true)
    expect(numberIsTraceable('repetitions', 10, '१० बार')).toBe(true)
    expect(numberIsTraceable('hold_seconds', 10, '10 reps')).toBe(false)
  })
  it('blocks confirmation until each highlight is checked', () => {
    let e = buildExercise({ ...base, hold_seconds: 5 }, 'a', sure)
    expect(() => confirmPlan(plan(e), 1)).toThrow()
    expect(confirmPlan(plan(acceptField(e, 'hold_seconds')), 1).confirmed_at).toBe(1)
    e = editField(e, 'hold_seconds', null)
    expect(confirmPlan(plan(e), 1).exercises[0]!.hold_seconds).toBeNull()
  })
  it('editing the instruction discards its old translation', () => {
    const e = { ...buildExercise({ ...base, instruction_text: 'Lie down' }, 'a', sure), spoken: { 'hi-IN': 'लेटिए' } as const }
    expect(editField(e, 'instruction_text', 'Sit').spoken).toEqual({})
  })
  it('rejects a translation that changes a number', () => {
    expect(sameNumbers('Bend 90 degrees', '९० डिग्री मोड़िए')).toBe(true)
    expect(sameNumbers('Bend 90 degrees', '45 डिग्री मोड़िए')).toBe(false)
    expect(sameNumbers('Bend', '10 बार मोड़िए')).toBe(false)
  })
})

// The two places where a sheet marks its own detail with a question mark.
const DOUBTFUL: Record<string, string[]> = { 'Scap squeeze': ['hold_seconds'], 'Towel stretch': ['repetitions'] }

describe('prepared answers for the sample sheets', () => {
  for (const f of readdirSync('samples').filter((x) => x.endsWith('.expected.json'))) {
    it(`${f} is traceable, and flags only what the sheet doubts`, () => {
      const { exercises } = JSON.parse(readFileSync(`samples/${f}`, 'utf8'))
      for (const raw of exercises) {
        const e = buildExercise(raw, 'x', sure)
        expect(FIELDS.filter((k) => e.fields[k].status === 'uncertain'), raw.name).toEqual(DOUBTFUL[raw.name] ?? [])
      }
    })
  }
})
