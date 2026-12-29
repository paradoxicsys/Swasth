import { expect, it } from 'vitest'
import { samplePlan } from '../src/shared/sample.ts'
import { cameraOffered, keepNow, loadNow } from '../src/web/pages.ts'

const watched = samplePlan().exercises.map((e) => ({ ...e, excluded: false }))

it('starting without an answer to the camera question leaves it to the session', () => {
  expect(cameraOffered(watched, false)).toBe(false)
})

it('an answer given before the session is not asked for again', () => {
  expect(cameraOffered(watched, true)).toBe(true)
})

it('with nothing the camera can follow there was no question before, so the session asks', () => {
  expect(cameraOffered([], true)).toBe(false)
  expect(cameraOffered(watched.map((e) => ({ ...e, excluded: true })), true)).toBe(false)
})

it('a yes or no, and "Not now" in the session, are still known after a reload', () => {
  const kept = new Map<string, string>()
  const tab = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v) }, removeItem: (k: string) => { kept.delete(k) } }
  keepNow({ camera: false, asked: true, start: { mic: false, camera: false, asked: true, figures: [] } }, tab)
  expect(loadNow(tab)).toMatchObject({ camera: false, asked: true, start: { asked: true } })
})
