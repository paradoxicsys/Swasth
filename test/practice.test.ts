import { expect, it } from 'vitest'
import { PRACTICE_WORD, practicePrompt } from '../src/shared/lines.ts'
import { leftover, practiceAnswer, practised, practisedMeaning } from '../src/shared/practice.ts'
import type { Lang } from '../src/shared/types.ts'

const LANGS: Lang[] = ['hi-IN', 'en-IN', 'kn-IN']
it('accepts the word shown on the screen, and ways people say it', () => {
  for (const l of LANGS) expect(practised(PRACTICE_WORD[l]), l).toBe('heard')
  for (const t of ['ruko', 'रुको जरा', 'ruk jao', 'stop']) expect(practised(t), t).toBe('heard')
})
it('is never passed by our own prompt', () => {
  for (const l of LANGS) expect(practised(practicePrompt(l)), l).toBeNull()
})
it('is not passed by other words or commands', () => {
  for (const t of ['', 'haan bolo', 'शुरू', 'agla']) expect(practised(t), t).toBeNull()
})
it('treats pain as pain, even with the practice word', () => {
  for (const t of ['dard ho raha hai', 'ruko dard ho raha hai', 'seene mein dard']) expect(practised(t), t).toBe('pain')
})
it('drops the rest of the practice sentence, but never a pain report in it', () => {
  expect(leftover({ type: 'final', text: 'रुको', utterance: 3 }, 3)).toBe(true)
  expect(leftover({ type: 'final', text: 'रुको', utterance: 4 }, 3)).toBe(false)
  expect(leftover({ type: 'final', text: 'रुको दर्द हो रहा है', utterance: 3 }, 3)).toBe(false)
  expect(leftover({ type: 'final', text: 'रुको', utterance: 0 }, null)).toBe(false)
})

it('accepts a "stop" that is not on our lists, by its meaning', () => {
  // Heard on 28 Dec 2026 when a Gujarati voice said "રોકો".
  expect(practised('રૂકો.')).toBeNull()
  expect(practisedMeaning('pause')).toBe('heard')
  expect(practisedMeaning('stop')).toBe('heard')
  expect(practisedMeaning('pain_or_problem')).toBe('pain')
  for (const i of ['other', 'resume', 'possible_pain', 'next'] as const) expect(practisedMeaning(i), i).toBeNull()
})

it('never loses a pain report whose meaning arrives after the session has begun', () => {
  for (const i of ['pain_or_problem', 'severe_symptom', 'possible_pain'] as const) expect(practiceAnswer(i, true, false), i).toBe('report')
  for (const i of ['pause', 'stop', 'other'] as const) expect(practiceAnswer(i, true, false), i).toBeNull()
})

it('does not take our own prompt, misheard, for the practice word', () => {
  expect(practiceAnswer('pause', false, true)).toBeNull()
  expect(practiceAnswer('pause', false, false)).toBe('heard')
  expect(practiceAnswer('pain_or_problem', false, true)).toBe('pain')
})
