import { expect, it } from 'vitest'
import type { SummaryRow } from '../src/shared/engine.ts'
import { deleteHistory, keepSession, loadHistory, stopKeeping } from '../src/web/history.ts'

const phone = (full = false) => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { if (full) throw new Error('full'); m.set(k, v) }, removeItem: (k: string) => { m.delete(k) } } }
const rows = [{ name: 'Heel slides', outcome: 'stopped_pain', sets_done: 1, sets_planned: 2, reps_done: 4, reps_planned: 20, self_reported: false, pain_at: { set: 1, rep: 4, severe: true } }] as SummaryRow[]

it('is off, and empty, until the user turns it on', () => {
  const p = phone()
  expect(loadHistory(p)).toEqual({ on: false, past: [] })
  expect(p.m.size).toBe(0)
})
it('keeps only the date, the names and how each one ended', () => {
  const p = phone()
  expect(keepSession(5, rows, false, p)).toBe(true)
  expect(JSON.parse([...p.m.values()][0]!)).toEqual({ on: true, past: [{ at: 5, sample: false, rows: [{ name: 'Heel slides', outcome: 'stopped_pain' }] }] })
})
it('keeps a session once, newest first, and no more than two months of twice a day', () => {
  const p = phone()
  for (let i = 1; i <= 125; i++) { keepSession(i, rows, false, p); keepSession(i, rows, false, p) }
  expect(loadHistory(p).past.map((x) => x.at)).toEqual(Array.from({ length: 120 }, (_, i) => 125 - i))
})
it('turning it off takes this session out, and "delete all" leaves nothing on the phone', () => {
  const p = phone()
  keepSession(1, rows, false, p); keepSession(2, rows, false, p); stopKeeping(2, p)
  expect(loadHistory(p)).toMatchObject({ on: false, past: [{ at: 1 }] })
  deleteHistory(p)
  expect(p.m.size).toBe(0)
})
it('survives damaged data, and says so when the phone will not save', () => {
  const p = phone()
  for (const bad of ['{', '[]', '{"on":1,"past":[{"at":"x"},null,{"at":1,"rows":[{"name":2}]}]}']) { p.m.set('swasth-history', bad); expect(loadHistory(p)).toEqual({ on: false, past: [] }) }
  expect(keepSession(1, rows, false, phone(true))).toBe(false)
  expect(keepSession(1, rows, false, null)).toBe(false)
})
