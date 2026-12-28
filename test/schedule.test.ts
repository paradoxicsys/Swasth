import { describe, expect, it } from 'vitest'
import { withSheetFrequency } from '../src/server/extract.ts'
import { scheduleOnSheet } from '../src/shared/numbers.ts'
import { buildExercise } from '../src/shared/plan.ts'
import { readMine } from '../src/shared/saved.ts'
import { samplePlan } from '../src/shared/sample.ts'
import { FIELDS, SCHEDULE_FIELDS } from '../src/shared/types.ts'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { schedule, Schedule } from '../src/web/Mine.tsx'
import { words } from '../src/web/words.ts'

const read = (s: string) => { const f = scheduleOnSheet(s); return SCHEDULE_FIELDS.map((k) => [...f[k]].join('|') || '-').join(' ') }
const sure = Object.fromEntries(FIELDS.map((f) => [f, 1]))

describe('how often and for how long, from the words on the sheet', () => {
  // times a day, days a week, days in all
  it.each([
    ['10 reps x 2 sets. Twice a day for 6 weeks', '2 7 42'], ['3 times daily x 10 days', '3 7 10'], ['3x/day', '3 7 -'], ['10 reps x 2/day', '2 7 -'],
    ['Din mein 2 baar, 15 din tak', '2 7 15'], ['दिन में दो बार, 2 हफ्ते तक', '2 7 14'], ['Roz subah aur shaam', '2 7 -'], ['morning/evening', '2 7 -'],
    ['3 times a week', '- 3 -'], ['Twice a day, 5 days a week, for 4 weeks', '2 5 28'], ['hafte mein 3 din', '- 3 -'], ['Once a week', '- 1 -'],
    ['BD x 2/52', '2 7 14'], ['TDS 5/7', '3 7 5'], ['Daily', '- 7 -'], ['Do 1 month', '- - 30'],
    ['Alternate days for 3 weeks', '- - 21'], ['Every 2 days', '- - -'], ['4-6 weeks', '- - -'], ['Review after 2 weeks', '- - -'], ['2 hafte baad dikhaiye', '- - -'],
    ['Hold 5 sec. 10 reps x 2 sets. Rest 30 sec', '- - -'], ['Do 10 times', '- - -'],
  ])('%s', (sheet, want) => expect(read(sheet)).toBe(want))

  it('asks the user when a week was read as a day, or a next visit as the length', () => {
    const e = buildExercise({ name: 'Bridge', times_per_day: 3, for_days: 14, source_text: 'Bridge. 3 times a week. Review after 2 weeks' }, 'a', sure)
    expect([e.fields.times_per_day.status, e.fields.for_days.status]).toEqual(['uncertain', 'uncertain'])
  })
  it('keeps what the sheet says clearly, and never fills in what it does not say', () => {
    const e = buildExercise({ name: 'Bridge', times_per_day: 2, for_days: 42, source_text: 'Bridge. Twice a day for 6 weeks' }, 'a', sure)
    expect([e.fields.times_per_day.status, e.fields.for_days.status, e.fields.days_per_week.status, e.days_per_week]).toEqual(['read', 'read', 'missing', null])
  })
})

describe('the schedule in words', () => {
  const e = (v: object) => ({ ...samplePlan().exercises[0]!, times_per_day: null, days_per_week: null, for_days: null, ...v })
  it.each([[{ times_per_day: 2, days_per_week: 7, for_days: 42 }, '2 times a day · For 6 weeks'], [{ days_per_week: 7 }, 'Every day'], [{ times_per_day: 1, days_per_week: 3, for_days: 10 }, 'Once a day · 3 days a week · For 10 days'], [{ days_per_week: 1, for_days: 7 }, 'Once a week · For 1 week'], [{}, '']])('%o', (v, want) => expect(schedule(e(v), words('en-IN'))).toBe(want))
  it('is in Hindi too', () => expect(schedule(e({ times_per_day: 2, for_days: 14 }), words('hi-IN'))).toBe('दिन में 2 बार · 2 हफ़्ते तक'))
})

it('still opens exercises saved before the schedule was read', () => {
  const plan = { ...samplePlan(), source: 'document', confirmed_at: 1 }
  const old = JSON.parse(JSON.stringify({ plan, figures: [], mic: true, camera: false, at: 1 }))
  for (const x of old.plan.exercises) for (const f of SCHEDULE_FIELDS) { delete x[f]; delete x.fields[f] }
  const now = readMine(old)
  expect(now?.plan.exercises[0]).toMatchObject({ times_per_day: null, for_days: null, fields: { for_days: { status: 'missing' } } })
})

it('gives a schedule written once for the whole sheet to every exercise without its own', () => {
  const line = 'Do all exercises morning and evening for 15 days.'
  const out = withSheetFrequency({ sheet_frequency_text: line, exercises: [
    { name: 'Quad sets', source_text: 'Quad sets. 10 times.', frequency_text: 'morning and evening for 15 days', times_per_day: 2, for_days: 15 },
    { name: 'Heel slides', source_text: 'Heel slides. 10 reps.', frequency_text: null },
    { name: 'Walk', source_text: 'Walk. Once a day', frequency_text: 'Once a day' }, { name: 'Lost', source_text: null }] }) as { exercises: { frequency_text: string; source_text: string | null }[] }
  expect(out.exercises.map((e) => e.frequency_text)).toEqual(['morning and evening for 15 days', line, 'Once a day', line])
  expect(out.exercises.map((e) => !!e.source_text?.includes(line))).toEqual([true, true, false, false])
  const e = buildExercise(out.exercises[0], 'a', { ...sure, times_per_day: 0.2, for_days: 0.2 })
  expect([e.fields.times_per_day.status, e.fields.for_days.status]).toEqual(['read', 'read'])
  // The words being clear does not help if the words themselves were hard to read.
  expect(buildExercise(out.exercises[0], 'a', { ...sure, frequency_text: 0.4 }).fields.for_days.status).toBe('uncertain')
})

describe('words that say more than the numbers', () => {
  const status = (frequency_text: string, v: object) => buildExercise({ name: 'Bridge', frequency_text, source_text: `Bridge. ${frequency_text}`, ...v }, 'a', sure).fields.frequency_text.status
  it.each([
    ['Twice a day, alternate days', { times_per_day: 2 }], ['Twice a day, not on Sunday', { times_per_day: 2 }], ['Twice a day for 6 weeks', { for_days: 42 }],
    ['Twice a day, Mon Wed Fri', { times_per_day: 2 }], ['Once a day, skip weekends', { times_per_day: 1 }], ['2 times a day every 3 days', { times_per_day: 2 }],
    ['Twice a day if there is no swelling', { times_per_day: 2 }], ['Din mein 2 baar, Itwar ko nahi', { times_per_day: 2 }], ['दिन में 2 बार, एक दिन छोड़कर', { times_per_day: 2 }],
    ['ದಿನಕ್ಕೆ 2 ಬಾರಿ, ಭಾನುವಾರ ಬೇಡ', { times_per_day: 2 }], ['Twice a day, build up to 4', { times_per_day: 2 }], ['BD until review', { times_per_day: 2 }],
  ])('%s: asks the user', (words, v) => expect(status(words, v)).toBe('uncertain'))
  it.each([
    ['Twice a day for 6 weeks', { times_per_day: 2, for_days: 42 }], ['BD x 2/52', { times_per_day: 2, for_days: 14 }], ['Roz subah aur shaam', { times_per_day: 2 }], ['morning/evening', { times_per_day: 2 }],
    ['Do all exercises twice a day, 5 days a week, for 4 weeks', { times_per_day: 2, days_per_week: 5, for_days: 28 }], ['दिन में दो बार, 2 हफ्ते तक', { times_per_day: 2, for_days: 14 }], ['3x/day', { times_per_day: 3 }],
    // Without numbers the words are shown alone, so nothing can be missed.
    ['Alternate days', {}],
  ])('%s: needs no check', (words, v) => expect(status(words, v)).toBe('read'))
  it('shows the words under the short version, also for the exercises on the home page', () => {
    const e = { ...samplePlan().exercises[0]!, times_per_day: 2, days_per_week: null, for_days: null, frequency_text: 'Twice a day, not on Sunday' }
    expect(renderToStaticMarkup(createElement(Schedule, { e, w: words('en-IN') }))).toBe('<small>2 times a day</small><small lang="und">Twice a day, not on Sunday</small>')
  })
})
