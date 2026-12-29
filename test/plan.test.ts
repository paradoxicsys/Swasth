import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { acceptAll, acceptField, buildExercise, confirmPlan, editField, planProblems, sameNumbers } from '../src/shared/plan.ts'
import { numberIsTraceable, numbersOnSheet } from '../src/shared/numbers.ts'
import { FIELDS, NUMBER_FIELDS, type NumberField, type Plan } from '../src/shared/types.ts'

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

describe('which field a number belongs to', () => {
  const read = (source: string) => Object.fromEntries(Object.entries(numbersOnSheet(source)).filter(([, v]) => v.size).map(([k, v]) => [k, [...v]]))
  const reps = (n: number) => ({ repetitions: [n] })
  it.each<[string, Partial<Record<NumberField, number[]>>]>([
    ['5 second roke. 10 baar. Din mein 2 baar.', { hold_seconds: [5], repetitions: [10] }],
    ['Hold 5 sec 10 reps x 2 sets rest 30 sec', { hold_seconds: [5], repetitions: [10], sets: [2], rest_seconds: [30] }],
    ['Reps: 10 Sets: 3 Hold: 5', { repetitions: [10], sets: [3], hold_seconds: [5] }],
    ['3 sets of 10', { sets: [3], repetitions: [10] }],
    ['3 x 10 reps', { sets: [3], repetitions: [10] }],
    ['10 x 2', { repetitions: [10], sets: [2] }],
    ['10 x 5 sec hold', { repetitions: [10], hold_seconds: [5] }],
    ['1 min x 2', { duration_seconds: [60], sets: [2] }],
    ['1 min 30 sec', { duration_seconds: [90] }],
    ['5 sec. hold', { hold_seconds: [5] }],
    ['Do 10 times', reps(10)], ['Heel raises x 10', reps(10)], ['10x each leg', reps(10)], ['ten slow reps', reps(10)],
    ['10 reps twice a day', reps(10)], ['10 reps daily', reps(10)],
    ['५ सेकंड रोकें, १० बार, ३ सेट', { hold_seconds: [5], repetitions: [10], sets: [3] }],
    ['Reps - 10, Sets - 3, Hold - 5 sec', { repetitions: [10], sets: [3], hold_seconds: [5] }], ['10*3', { repetitions: [10], sets: [3] }],
    ['10 second rukiye, 5 baar', { hold_seconds: [10], repetitions: [5] }], ['10 reps x 2/day', reps(10)], ['2 times morning and evening', {}],
    ['दिन में 2 बार', {}], ['3x/day', {}], ['twice daily', {}], ['Lift 5 kg', {}],
  ])('%s', (source, want) => expect(read(source)).toEqual(want))
  it.each(['3 x 10', '10-12 reps', '8 to 10 reps', '10 sec hold 5 sec', '1.5 min'])('gives no answer for "%s"', (source) => expect(read(source)).toEqual({}))
  it('asks when the sheet gives two numbers for one field', () => {
    expect(numberIsTraceable('hold_seconds', 5, 'Hold 5 sec, later hold 10 sec')).toBe(false)
  })
  it('flags swapped repetitions and hold', () => {
    const e = buildExercise({ name: 'Pelvic tilt', repetitions: 5, hold_seconds: 10, source_text: 'Pelvic tilt. 5 second roke. 10 baar.' }, 'x', sure)
    expect([e.fields.repetitions.status, e.fields.hold_seconds.status]).toEqual(['uncertain', 'uncertain'])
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
    it(`${f} has every number flagged when it is put in the wrong field`, () => {
      const { exercises } = JSON.parse(readFileSync(`samples/${f}`, 'utf8'))
      for (const raw of exercises) for (const k of NUMBER_FIELDS) for (const n of new Set<number>((raw.source_text.match(/\d+/g) ?? []).map(Number))) {
        if (raw[k] === n) continue
        expect(buildExercise({ ...raw, [k]: n }, 'x', sure).fields[k].status, `${raw.name}: ${k} ${n}`).toBe('uncertain')
      }
    })
  }
})

describe('words crossed out on the sheet', () => {
  const sure = Object.fromEntries(FIELDS.map((f) => [f, 1]))
  const read = (raw: object) => buildExercise(raw, 'a', sure).fields
  const wall = { name: 'Wall walk', repetitions: 5, source_text: 'Wall push Wall walk - 5 times' }

  it('asks about a value that uses one, however sure the reader is', () => {
    expect(read({ ...wall, name: 'Wall push wall walk', crossed_out_text: 'Wall push' }).name).toMatchObject({ status: 'uncertain', reason: 'This may be crossed out on the sheet' })
    expect(read({ name: 'Bridge', repetitions: 10, source_text: 'Bridge - 10 times', crossed_out_text: '10' }).repetitions.status).toBe('uncertain')
    expect(read({ name: 'Pendulum', duration_seconds: 60, source_text: 'Pendulum - 1 min', crossed_out_text: '1 min' }).duration_seconds.status).toBe('uncertain')
    expect(read({ name: 'Pendulum', side: 'left', source_text: 'Pendulum - left arm', crossed_out_text: 'left' }).side.status).toBe('uncertain')
    expect(read({ name: 'ब्रिज', repetitions: 8, source_text: 'ब्रिज - ८ बार', crossed_out_text: '८ बार' }).repetitions.status).toBe('uncertain')
  })

  it('leaves the values that replaced it alone', () => {
    const f = read({ ...wall, crossed_out_text: 'Wall push, 15' })
    expect([f.name.status, f.repetitions.status]).toEqual(['read', 'read'])
    for (const none of [null, '', ' , ']) expect(read({ ...wall, crossed_out_text: none }).name.status).toBe('read')
  })
})

describe('"this matches my sheet"', () => {
  const read = () => buildExercise({ name: 'Bird flap', repetitions: 10, sets: 2, source_text: 'Bird flap 10 times, sets 2?' }, 'a', { name: 0.4, repetitions: 0.97, sets: 0.97 })
  it('accepts every highlighted detail of that exercise as it was read', () => {
    const e = read()
    expect(e.needs_confirmation).toBe(true)
    const ok = acceptAll(e)
    expect(ok).toMatchObject({ name: 'Bird flap', repetitions: 10, sets: 2, needs_confirmation: false, checked: true })
    expect([ok.fields.name.status, ok.fields.sets.status, ok.fields.repetitions.status]).toEqual(['confirmed', 'confirmed', 'read'])
  })
  it('does not accept the others, and leaves no mark in the confirmed plan', () => {
    const two = { source: 'document' as const, confirmed_at: null, exercises: [acceptAll(read()), { ...read(), id: 'b' }] }
    expect(planProblems(two)).toHaveLength(1)
    const done = confirmPlan({ ...two, exercises: two.exercises.map(acceptAll) }, 1)
    expect(done.exercises.some((e) => 'checked' in e)).toBe(false)
  })
})
