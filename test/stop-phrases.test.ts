import { readdirSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { createSession, current, reduce, type Line } from '../src/shared/engine.ts'
import { render } from '../src/shared/lines.ts'
import { confirmPlan } from '../src/shared/plan.ts'
import { VoiceRouter } from '../src/shared/router.ts'
import { decide, matchKeyword, painAnswer } from '../src/shared/safety.ts'
import { samplePlan } from '../src/shared/sample.ts'
import type { Lang } from '../src/shared/types.ts'

/** One utterance, arriving word by word, while the app is talking or quiet. */
function say(text: string, lang: Lang, over: boolean) {
  let s = reduce(reduce(createSession(confirmPlan(samplePlan(), 1)), { type: 'START' }, 0), { type: 'INTENT', intent: 'resume', via: 'voice' }, 0)
  const r = new VoiceRouter(), words = text.split(' ')
  for (const [i, t] of [...words.map((_, n) => words.slice(0, n + 1).join(' ')), text].entries()) {
    const out = r.route({ type: i === words.length ? 'final' : 'partial', text: t, utterance: 1 }, over && s.line ? render(s.line, current(s), lang) : null, s, over)
    if (out && 'event' in out) s = reduce(s, out.event, 0)
  }
  return s
}

// The phrases from #34 that kept the session going.
it.each([
  ['चलो अब ख़त्म करते हैं', 'hi-IN'], ['छोड़ो, कल करेंगे', 'hi-IN'], ["I'm done for today", 'en-IN'], ['रहने दो अब', 'hi-IN'], ["let's finish here", 'en-IN'],
  ["that's enough for now", 'en-IN'], ['ಇನ್ನು ಮಾಡಲ್ಲ', 'kn-IN'], ['ಇನ್ನೂ ಮಾಡಲ್ಲ', 'kn-IN'], ['मुझे और नहीं करना है', 'hi-IN'],
] as const)('halts without the model, and skips or finishes nothing: %s', (text, lang) => {
  for (const over of [false, true]) expect(say(text, lang, over), `over the app: ${over}`).toMatchObject({ phase: 'paused', index: 0, set: 1 })
})

it('treats dizziness as severe, so 112 is shown', () => {
  for (const [text, lang] of [['everything is spinning', 'en-IN'], ['मेरा सिर घूम रहा है', 'hi-IN'], ['ತಲೆ ತಿರುಗ್ತಿದೆ', 'kn-IN']] as const) expect(say(text, lang, false).line, text).toEqual({ kind: 'severe' })
})

it('"lag gaya" halts and asks about pain, because it can also mean "it took time"', () => {
  for (const text of ['आ, लग गया', 'lag gaya', 'इतना टाइम लग गया']) for (const over of [false, true]) expect(say(text, 'hi-IN', over), text).toMatchObject({ phase: 'paused', asking_pain: true })
  expect(say('आह, लग गया', 'hi-IN', false).phase).toBe('pain_stopped')
  expect(painAnswer('हाँ लग गया')).toBe('yes')
})

it('understands the words on our own Kannada pain button, and that "ನೋವಿಲ್ಲ" is the opposite', () => {
  for (const over of [false, true]) expect(say('ನೋವಿದೆ', 'kn-IN', over).phase).toBe('pain_stopped')
  expect(say('ನೋವಿಲ್ಲ', 'kn-IN', false).phase).not.toBe('pain_stopped')
  expect(painAnswer('ನೋವಿಲ್ಲ')).toBe('no')
})

it('pauses when the model thinks it was probably "stop"', () => {
  const p = { pain: 0.02, severe: 0.01, unclear: 0.3 }
  expect(decide({ ...p, intent: 0.51 }, 'stop')).toBe('pause')
  expect(decide({ ...p, intent: 0.45 }, 'stop')).toBe('pause')
  expect(decide({ ...p, intent: 0.3 }, 'stop')).toBe('other')
  expect(decide({ ...p, intent: 0.51 }, 'skip')).toBe('other')
  expect(decide({ ...p, intent: 0.8 }, 'stop')).toBe('stop')
})

it('the new phrases are in nothing the app says or our sheets say', () => {
  const NEW = /done for|enough for|finish here|end here|call it a day|khatam karte|aur nah|kal karenge|baad me|rehne do|करते|और नहीं करना|करेंगे|रहने दो|ಮಾಡಲ್ಲ|madalla|spinning|ghoom|घूम|ತಿರುಗ|lag gay|लग ग|ನೋವಿದೆ|novide/
  const e = samplePlan().exercises[0]!
  const kinds = ['hold', 'release', 'timed_start', 'open_start', 'rest_open', 'paused', 'cannot_answer', 'not_on_sheet', 'finished', 'ended', 'waiting', 'guided', 'instruction'] as const
  const ours = (['en-IN', 'hi-IN', 'kn-IN'] as const).flatMap((l) => kinds.map((kind) => render({ kind } as Line, e, l)))
  const sheets = readdirSync('samples').filter((f) => f.endsWith('.json')).map((f) => readFileSync(`samples/${f}`, 'utf8'))
  for (const text of [...ours, ...sheets]) expect(matchKeyword(text)?.phrase ?? '').not.toMatch(NEW)
})
