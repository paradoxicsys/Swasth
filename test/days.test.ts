import { expect, it } from 'vitest'
import { fitting, merge, MOST_PAST, nothing, readKept, type PastRow } from '../src/shared/account.ts'
import { emptyExercise } from '../src/shared/plan.ts'
import { byDay, monthOf, shared, shareOf, stateOf, weekOf, whole } from '../src/web/days.ts'
import { dayOf } from '../src/web/done.ts'

const at = (d: number, h = 9) => +new Date(2026, 11, d, h)
type Outcome = PastRow['rows'][number]['outcome']
const held = (when: number, outcomes: Outcome[], names = ['a', 'b', 'c'], sample = false): PastRow => ({ at: when, sample, rows: outcomes.map((outcome, i) => ({ name: names[i]!, outcome })) })

it('calls a day done only when every exercise was finished, also over two sessions', () => {
  expect(stateOf([held(at(1), ['completed', 'completed'])])).toBe('done')
  expect(stateOf([held(at(1), ['completed', 'skipped'])])).toBe('part')
  expect(stateOf([held(at(1), ['completed', 'not_started']), held(at(1, 18), ['stopped_user', 'completed'])])).toBe('done')
  expect(stateOf([held(at(1), ['stopped_user', 'not_started'])])).toBe('part')
  expect(stateOf([held(at(1), [])])).toBe('part')
})
it('never hides pain behind a finished session', () => {
  expect(stateOf([held(at(1), ['stopped_pain', 'not_started']), held(at(1, 18), ['completed', 'completed'])])).toBe('hurt')
})
it('fills the ring by what was finished that day, and leaves samples out', () => {
  expect(shareOf([held(at(1), ['completed', 'skipped'])])).toBe(.5)
  expect(shareOf([held(at(1), ['stopped_user', 'not_started'])])).toBe(0)
  expect(shareOf([held(at(1), ['completed', 'skipped', 'skipped']), held(at(1, 18), ['skipped', 'completed', 'skipped'])])).toBeCloseTo(2 / 3)
  expect(shareOf([held(at(1), ['completed'], ['a'], true)])).toBe(0)
})
it('needs both sides when the left and the right share a name', () => {
  expect(stateOf([held(at(1), ['completed', 'skipped'], ['a', 'a'])])).toBe('part')
  expect(stateOf([held(at(1), ['completed', 'completed'], ['a', 'a'])])).toBe('done')
})
it('does not count a sample as exercise', () => {
  expect(stateOf([held(at(1), ['completed'], ['a'], true)])).toBeNull()
  expect(stateOf()).toBeNull()
  expect(whole(held(at(1), []))).toBe(false)
})
it('puts a session on the day of the user\'s own clock, also around midnight', () => {
  const late = +new Date(2026, 11, 31, 23, 59), early = +new Date(2027, 0, 1, 0, 1), days = byDay([held(early, ['completed']), held(late, ['completed'])])
  expect([...days.keys()]).toEqual([dayOf(late), dayOf(early)])
})
it('starts weeks on Monday and gives each month all its days, in every month of ten years', () => {
  for (const d of [28, 29, 30, 31]) expect(weekOf(at(d, 23)).map((x) => x.getDate())).toEqual([28, 29, 30, 31, 1, 2, 3])
  expect(weekOf(+new Date(2027, 0, 3, 0, 5))[0]!.getDate()).toBe(28)
  for (let y = 2024; y < 2034; y++) for (let m = 0; m < 12; m++) {
    const all = monthOf(y, m), days = all.filter((d) => d !== null)
    expect(days.map((d) => d.getDate())).toEqual(Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, i) => i + 1))
    all.forEach((d, i) => { if (d) expect((d.getDay() + 6) % 7).toBe(i % 7) })
  }
})
it('shows a goal only when the sheet gives every exercise the same one', () => {
  const e = (days_per_week: number | null, excluded = false) => ({ ...emptyExercise('x'), days_per_week, excluded })
  expect(shared([e(5), e(5)], 'days_per_week')).toBe(5)
  expect(shared([e(5), e(3)], 'days_per_week')).toBeNull()
  expect(shared([e(5), e(null)], 'days_per_week')).toBeNull()
  expect(shared([e(5), e(3, true)], 'days_per_week')).toBe(5)
  expect(shared([], 'days_per_week')).toBeNull()
})
it('keeps the newest sessions, and never more than the account can hold', () => {
  const long = Array.from({ length: 200 }, (_, i) => held(i + 1, ['completed'])), kept = merge({ ...nothing(), past: long.slice(0, 120) }, { ...nothing(), past: long.slice(80) }).past
  expect(kept).toHaveLength(MOST_PAST); expect(kept[0]!.at).toBe(200)
  const heavy = Array.from({ length: 120 }, (_, i) => ({ at: 1000 - i, sample: false, rows: Array.from({ length: 40 }, () => ({ name: 'घुटना सीधा करना '.repeat(8), outcome: 'completed' as const })) }))
  const fits = fitting(heavy)
  expect(fits.length).toBeGreaterThan(0); expect(fits[0]!.at).toBe(1000)
  expect(new TextEncoder().encode(JSON.stringify(fits)).length).toBeLessThan(90_000)
  expect(readKept({ ...nothing(), past: kept })).not.toBeNull()
})
