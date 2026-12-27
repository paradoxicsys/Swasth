import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { createSession, reduce } from '../src/shared/engine.ts'
import { confirmPlan } from '../src/shared/plan.ts'
import { VoiceRouter } from '../src/shared/router.ts'
import { matchKeyword, saysMore, settle, withoutOurs } from '../src/shared/safety.ts'
import { samplePlan } from '../src/shared/sample.ts'

const session = reduce(createSession(confirmPlan(samplePlan(), 1)), { type: 'START' }, 0)
const hear = (text: string, type: 'partial' | 'final' = 'final') => new VoiceRouter().route({ type, text, utterance: 1 }, null, session)

it.each([
  ['चलो अब घर चलते हैं।', 'resume'], ['छोड़ो, मन नहीं है।', 'skip'], ['I am done with all of this.', 'completed'], ['next time I will do more', 'next'],
] as const)('lets the meaning of the whole sentence decide: %s', (text, word) => {
  expect(hear(text)).toEqual({ classify: text, word, by: withoutOurs(text, []) })
  expect(hear(text, 'partial')).toBeNull()
})

it('still checks the meaning when the app was counting aloud at that moment', () => {
  const r = new VoiceRouter()
  r.route({ type: 'speech_start', utterance: 1 }, '1.', session)
  expect(r.route({ type: 'final', text: 'चलो अब घर चलते हैं।', utterance: 1 }, null, session)).toEqual({ classify: 'चलो अब घर चलते हैं।', word: 'resume', safetyOnly: true })
})

it('pauses when the meaning is unclear', () => {
  expect(settle('other', false, 'resume')).toBe('pause')
  expect(settle('stop', false, 'resume')).toBe('stop')
  expect(settle('skip', true, 'skip')).toBe('skip')
  expect(settle('other', false)).toBe('other')
})

it('pauses, and never ignores, a stop that may be our own voice', () => {
  expect(settle('stop', true)).toBe('pause')
  expect(settle('stop', true, 'resume')).toBe('pause')
  expect(settle('pain_or_problem', true)).toBe('pain_or_problem')
  expect(settle('next', true)).toBeNull()
})

it.each(['शुरू', 'शुरू करो', 'chalo shuru karo', 'start again', 'continue karo', 'agla exercise', 'next one please', 'finished this one', 'हो गया', 'phir se batao', 'इसे छोड़ दो', 'ಮುಂದಿನ ವ್ಯಾಯಾಮ'])(
  'acts on a plain command at once: %s', (text) => {
    expect(hear(text)).toMatchObject({ event: { type: 'INTENT' } })
  })

it('never makes a pain, stop or pause word wait for the model', () => {
  for (const text of ['चलो अब बस करो, बहुत हुआ', 'चलो दर्द हो रहा है अब', 'okay next, wait a second, my phone is ringing', 'let us start later, my chest is hurting']) {
    expect(hear(text)).toMatchObject({ event: { type: 'INTENT' } })
  }
})

it('keeps nearly all of our known commands instant', () => {
  const known = readFileSync('samples/voice-commands.tsv', 'utf8').trim().split('\n').slice(1).map((l) => l.split('\t')[0]!)
  const wait = known.filter((p) => { const hit = matchKeyword(p); return hit && saysMore(p, hit.intent) })
  expect(wait).toMatchInlineSnapshot(`
    [
      "ek baar phir",
      "samajh nahi aaya",
      "I did not understand",
      "what did you say",
      "move to the next one",
      "आगे चलो",
    ]
  `)
})
