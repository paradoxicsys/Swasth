import { expect, it } from 'vitest'
import { fitting, merge, MOST_PAST, nothing, readKept, type PastRow } from '../src/shared/account.ts'
import { emptyExercise } from '../src/shared/plan.ts'
import { readMine, type Mine } from '../src/shared/saved.ts'
import { beginning, byDay, bySheet, hurtIn, lastDay, monthOf, plannedOn, shared, shareOf, spanOf, stateOf, tally, weekOf, whole } from '../src/web/days.ts'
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

const plan = (...lengths: (number | null)[]): Mine['plan'] => ({ source: 'manual', confirmed_at: at(10, 22), exercises: lengths.map((for_days, i) => ({ ...emptyExercise(`x${i}`), name: `x${i}`, for_days })) })
const on = (m: Pick<Mine, 'plan' | 'span'>, d: number) => plannedOn(m, new Date(2026, 11, d, 12)).map((e) => e.name)
it('shows the same exercises on each day until the last one, and none outside', () => {
  const m = { plan: plan(7, 7) }
  expect(dayOf(+lastDay(spanOf(m))!)).toBe('2026-12-16')
  expect([9, 10, 16, 17].map((d) => on(m, d).length)).toEqual([0, 2, 2, 0])
})
it('follows the days the user chose, counted from the first day', () => {
  const m = { plan: plan(7), span: { from: at(3, 23), days: 14 } }
  expect([2, 3, 16, 17].map((d) => on(m, d).length)).toEqual([0, 1, 1, 0])
  expect(dayOf(+lastDay({ from: at(20), days: 42 })!)).toBe('2027-1-30')
})
it('never guesses an end the sheet does not give', () => {
  expect(spanOf({ plan: plan(7, null) }).days).toBeNull()
  expect(on({ plan: plan(7, null) }, 11)).toEqual([])
  expect(plannedOn(null, new Date())).toEqual([])
})
it('stops an exercise on its own last day when the sheet ends it sooner', () => {
  const m = { plan: plan(3, 10) }
  expect(on(m, 12)).toEqual(['x0', 'x1']); expect(on(m, 13)).toEqual(['x1']); expect(on(m, 19)).toEqual(['x1']); expect(on(m, 20)).toEqual([])
  expect(on({ ...m, plan: { ...m.plan, exercises: m.plan.exercises.map((e, i) => ({ ...e, excluded: i === 1 })) } }, 12)).toEqual(['x0'])
})
it('keeps the chosen days, and damaged ones never cost the exercises', () => {
  const m = { plan: { ...plan(7), exercises: [{ ...emptyExercise('x0'), name: 'Squats', repetitions: 10 }] }, figures: [], mic: false, camera: false, at: 1 }
  const ok = readMine(m)
  expect(readMine({ ...m, span: { from: 5, days: 14 } })?.span).toEqual(ok && { from: 5, days: 14 })
  expect(ok).not.toBeNull()
  for (const span of [{ from: 5, days: 0 }, { from: 5, days: 9999 }, 'x', null]) { const r = readMine({ ...m, span }); expect(r).not.toBeNull(); expect(r!.span).toBeUndefined() }
})

it('counts how each exercise went, once per session, whatever its sides', () => {
  const all = [held(at(1), ['completed', 'completed', 'skipped'], ['a', 'a', 'b']), held(at(2), ['completed', 'stopped_pain', 'completed'], ['a', 'a', 'b'])]
  expect(tally(all)).toEqual([{ name: 'a', done: 1, of: 2, hurt: 1 }, { name: 'b', done: 1, of: 2, hurt: 0 }])
  expect(tally([])).toEqual([])
})

it('never calls a day good when pain was reported, also after going on and finishing', () => {
  const p = { ...held(at(1), ['completed', 'completed']), rows: [{ name: 'a', outcome: 'completed' as const, hurt: true }, { name: 'b', outcome: 'completed' as const }] }
  expect(stateOf([p])).toBe('hurt'); expect(hurtIn(p)).toEqual(['a'])
  expect(readKept({ ...nothing(), past: [p] })!.past[0]!.rows[0]).toEqual({ name: 'a', outcome: 'completed', hurt: true })
})
it('waits for as many sessions as the sheet asked for on that day', () => {
  const day = (h: number, outcomes: Outcome[], times?: number) => { const p = held(at(1, h), outcomes, ['a', 'b']); return { ...p, rows: p.rows.map((r) => ({ ...r, ...(r.name === 'a' && times && { times }) })) } }
  const one = day(9, ['completed', 'completed'], 2), two = day(18, ['completed', 'skipped'], 2)
  expect(stateOf([one])).toBe('part'); expect(shareOf([one])).toBeCloseTo(2 / 3)
  expect(stateOf([one, two])).toBe('done'); expect(shareOf([one, two])).toBe(1)
  expect(stateOf([day(9, ['completed', 'completed'])])).toBe('done') // kept when the sheet still said once
  expect(readKept({ ...nothing(), past: [one] })!.past[0]!.rows[0]).toEqual({ name: 'a', outcome: 'completed', times: 2 })
})
it('counts new days from today when the old ones are over or there were none', () => {
  const old = { from: at(1), days: 7 }
  expect(beginning(old, at(5))).toBe(at(1)); expect(beginning(old, at(7, 23))).toBe(at(1)); expect(beginning(old, at(8))).toBe(at(8))
  expect(beginning({ from: at(1), days: null }, at(28))).toBe(at(28))
})
it('knows an exercise by its name on the sheet, whatever the language of the session', () => {
  const sheet = [{ ...emptyExercise('1'), name: 'Heel slides' }], past = [held(at(1), ['completed'], ['एड़ी सरकाना (Heel slides)']), held(at(2), ['completed'], ['Heel slides'])]
  expect(tally(bySheet(past, sheet))).toEqual([{ name: 'Heel slides', done: 2, of: 2, hurt: 0 }])
})
