import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { emptyExercise, planProblems } from '../src/shared/plan.ts'
import { NUMBER_FIELDS } from '../src/shared/types.ts'
import { HINDI, words } from '../src/web/words.ts'

const hi = words('hi-IN')
const slots = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join()
const english = /[A-Za-z]{2,}/
/** Names and formats that stay as they are. */
const clean = (s: string) => s.replace(/Sarvam|Swasth|PDF|JPG|PNG|MB|\{\w+\}/g, '')

describe('Hindi screens', () => {
  test('every phrase used on a screen has Hindi', () => {
    const used = readdirSync('src/web').filter((f) => f.endsWith('.tsx')).flatMap((f) => {
      const code = readFileSync(`src/web/${f}`, 'utf8')
      return [...code.matchAll(/\bw\(([^)]*?'[^']+'[^)]*)/g)].flatMap((m) => [...m[1]!.split(/, \{/)[0]!.matchAll(/'([^']+)'/g)].map((x) => x[1]!))
    }).filter((t) => !['sample', 'listening', ' (seconds)'].includes(t))
    expect(used.length).toBeGreaterThan(60)
    expect(used.filter((t) => !(t in HINDI))).toEqual([])
  })
  test('no English is left in the Hindi, and no value is lost', () => {
    for (const [en, h] of Object.entries(HINDI)) {
      expect(clean(h), en).not.toMatch(english)
      expect(slots(h), en).toBe(slots(en))
    }
  })
  test('every message about the plan has Hindi', () => {
    const bad = { ...emptyExercise('a'), needs_confirmation: true, repetitions: 5000, duration_seconds: 9999, hold_seconds: 999, sets: 99, rest_seconds: 9999, times_per_day: 99, days_per_week: 9, for_days: 999 }
    const said = planProblems({ source: 'manual', confirmed_at: null, exercises: [bad] })
    expect(said.length).toBe(3 + NUMBER_FIELDS.length)
    for (const m of [...said.map((x) => x.replace('Exercise 1', '1')), 'Add or include at least one exercise.', 'Read as 500, which cannot be right']) expect(hi(m), m).not.toMatch(english)
  })
  test('every doubt raised while reading a sheet has Hindi', () => {
    const code = readFileSync('src/shared/plan.ts', 'utf8')
    const reasons = [...code.matchAll(/reason = '([^']+)'/g)].map((m) => m[1]!)
    expect(reasons.length).toBeGreaterThan(5)
    expect(reasons.filter((t) => !(t in HINDI))).toEqual([])
  })
  test('sheet words and unknown messages are shown as they are', () => {
    expect(hi('Heel slides needs a name.')).toBe('Heel slides का नाम लिखिए।')
    expect(hi('Something new')).toBe('Something new')
    expect(words('kn-IN')('Exercise {n} of {m}', { n: 1, m: 3 })).toBe('Exercise 1 of 3')
  })
})
