import { expect, it } from 'vitest'
import { confirmPlan, buildExercise, editField, emptyExercise } from '../src/shared/plan.ts'
import { samplePlan } from '../src/shared/sample.ts'
import { stillShown, type Mine } from '../src/shared/saved.ts'
import { keepMine, keepPrefs, loadMine, loadPrefs, removeMine } from '../src/web/saved.ts'

const phone = (full = false) => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { if (full) throw new Error('full'); m.set(k, v) }, removeItem: (k: string) => { m.delete(k) } } }
const squat = editField(editField(emptyExercise('ex1'), 'name', 'Squats'), 'repetitions', 8)
const mine = (): Mine => ({ plan: confirmPlan({ source: 'manual', confirmed_at: null, exercises: [squat] }, 5), figures: ['ex1'], mic: false, camera: true, at: 6 })
const KEY = 'swasth-exercises'

it('gives back exactly what was confirmed', () => {
  const p = phone()
  expect(loadMine(p)).toBeNull()
  expect(keepMine(mine(), p)).toBe(true)
  expect(loadMine(p)).toEqual(mine())
})
it('never keeps a sample or a plan that was not confirmed', () => {
  const p = phone()
  expect(keepMine({ ...mine(), plan: confirmPlan(samplePlan(), 1) }, p)).toBe(false)
  expect(keepMine({ ...mine(), plan: { ...mine().plan, confirmed_at: null } }, p)).toBe(false)
  expect(p.m.size).toBe(0)
})
it('does not offer a doubtful value, even if its flag was lost', () => {
  const p = phone()
  const doubtful = { ...buildExercise({ name: 'Squats', repetitions: 8, source_text: 'Squats reps?' }, 'ex1'), needs_confirmation: false }
  p.m.set(KEY, JSON.stringify({ ...mine(), plan: { ...mine().plan, exercises: [doubtful] } }))
  expect(loadMine(p)).toBeNull()
})
it('treats damaged data as nothing', () => {
  const p = phone()
  const broken = [{ repetitions: 5000 }, { repetitions: '8' }, { side: 'up' }, { fields: {} }, { name: null }].map((x) => JSON.stringify({ ...mine(), plan: { ...mine().plan, exercises: [{ ...squat, ...x }] } }))
  for (const bad of ['{', '[]', 'null', '{"plan":{}}', ...broken, JSON.stringify({ ...mine(), plan: { ...mine().plan, exercises: [squat, squat] } })]) { p.m.set(KEY, bad); expect(loadMine(p), bad.slice(0, 60)).toBeNull() }
})
it('says so when the phone will not save, and leaves nothing after removing', () => {
  expect(keepMine(mine(), phone(true))).toBe(false)
  expect(keepMine(mine(), null)).toBe(false)
  const p = phone()
  keepMine(mine(), p); removeMine(p)
  expect(p.m.size).toBe(0)
})
it('asks about a picture again once the exercise has changed', () => {
  const m = mine()
  expect(stillShown(m, m.plan.exercises)).toEqual(['ex1'])
  expect(stillShown(m, [editField(squat, 'repetitions', 12)])).toEqual(['ex1'])
  expect(stillShown(m, [editField(squat, 'name', 'Wall squats')])).toEqual([])
  expect(stillShown(m, [editField(squat, 'precautions_text', 'Not on the left')])).toEqual([])
  expect(stillShown(null, m.plan.exercises)).toEqual([])
})
it('remembers language and figure separately', () => {
  const p = phone()
  keepPrefs({ lang: 'hi-IN' }, p); keepPrefs({ who: 'woman' }, p)
  expect(loadPrefs(p)).toEqual({ lang: 'hi-IN', who: 'woman' })
})
