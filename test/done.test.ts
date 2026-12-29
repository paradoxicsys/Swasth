import { expect, it } from 'vitest'
import { createSession, reduce, type SessionEvent } from '../src/shared/engine.ts'
import { counts } from '../src/shared/form.ts'
import { LIBRARY } from '../src/shared/library.ts'
import { confirmPlan } from '../src/shared/plan.ts'
import { workoutPlan } from '../src/shared/sample.ts'
import { DONE, keepDone, keyOf, leftToday, loadDone } from '../src/web/done.ts'
import { removeMine } from '../src/web/saved.ts'

const box = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) } }
const noon = new Date(2026, 11, 29, 12).getTime(), late = new Date(2026, 11, 29, 23, 59).getTime(), next = new Date(2026, 11, 30, 0, 1).getTime()
const plan = () => { const p = workoutPlan(); p.exercises = p.exercises.slice(0, 2).map((e) => ({ ...e, sets: 1, repetitions: 1 })); return confirmPlan(p, 1) }
const run = (...evs: SessionEvent[]) => evs.reduce((s, e) => reduce(s, e, 0), createSession(plan()))
const go: SessionEvent = { type: 'INTENT', intent: 'resume', via: 'touch' }, done: SessionEvent = { type: 'INTENT', intent: 'completed', via: 'touch' }

it('ticks what was finished in full, and nothing else', () => {
  const to = box(), [first, second] = plan().exercises
  expect(keepDone(run({ type: 'START' }, go, done, { type: 'INTENT', intent: 'skip', via: 'touch' }), noon, to)).toEqual([keyOf(first!)])
  expect(loadDone(noon, to)).not.toContain(keyOf(second!))
})
it('one that hurt is not ticked', () => expect(keepDone(run({ type: 'START' }, go, { type: 'INTENT', intent: 'severe_symptom', via: 'touch' }), noon, box())).toEqual([]))
it('adds up over the day, and is gone after midnight', () => {
  const to = box()
  to.setItem(DONE, JSON.stringify({ day: '2026-12-29', done: ['Bridge|both'] }))
  expect(keepDone(run({ type: 'START' }, go, done), late, to)).toHaveLength(2)
  expect(loadDone(late, to)).toHaveLength(2)
  expect(loadDone(next, to)).toEqual([])
})
it('the left and the right side are two exercises', () => expect(keyOf({ name: 'Heel slides', side: 'left' })).not.toBe(keyOf({ name: 'Heel slides', side: 'right' })))
it('starts what is left, and all of it once everything is done', () => {
  const all = plan().exercises, left = leftToday(all, [keyOf(all[0]!)])
  expect(left.map((e) => e.excluded)).toEqual([true, false])
  expect(all[0]!.excluded).toBe(false)
  expect(leftToday(all, all.map(keyOf))).toBe(all)
})
it('goes with the exercises when they are removed or somebody logs out, and damaged data counts as nothing', () => {
  const to = box()
  to.setItem(DONE, JSON.stringify({ day: '2026-12-29', done: ['a|'] }))
  removeMine(to)
  expect(to.getItem(DONE)).toBeNull()
  for (const bad of ['{', '[]', '{"day":"2026-12-29","done":3}', 'null']) { to.setItem(DONE, bad); expect(loadDone(noon, to)).toEqual([]) }
})
it('marks the fifteen exercises the camera can count', () => {
  const ids = LIBRARY.filter((m) => counts(m.id)).map((m) => m.id)
  expect(ids).toHaveLength(15)
  for (const id of ['heel_raise', 'calf_raise', 'ankle_pump', 'neck_turn', 'quad_set'] as const) expect(ids).not.toContain(id)
})
