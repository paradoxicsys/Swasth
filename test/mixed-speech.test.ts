import { describe, expect, it } from 'vitest'
import { createSession, reduce, summarise, type Line, type Session } from '../src/shared/engine.ts'
import { render } from '../src/shared/lines.ts'
import { confirmPlan, editField, emptyExercise } from '../src/shared/plan.ts'
import { VoiceRouter } from '../src/shared/router.ts'
import { matchKeyword } from '../src/shared/safety.ts'
import { samplePlan } from '../src/shared/sample.ts'
import { sheetParts } from '../src/shared/sheet.ts'
import type { Lang } from '../src/shared/types.ts'

const session = reduce(createSession(confirmPlan(samplePlan(), 1)), { type: 'START' }, 0)
const asking = reduce(session, { type: 'INTENT', intent: 'possible_pain', via: 'voice' }, 0)
const e = session.exercises[0]!
const prompt = (kind: 'instruction' | 'ask_pain' | 'do_reps', lang: Lang = 'hi-IN') => render({ kind }, e, lang)
function hear(text: string, speaking: string, s: Session = session, someone = false) {
  const r = new VoiceRouter()
  r.route({ type: 'speech_start', utterance: 1 }, speaking, s)
  return r.route({ type: 'final', text, utterance: 1 }, null, s, someone)
}

describe('the user’s words joined to our prompt', () => {
  it.each([
    ['when you are ready my knee is burning badly now', 'en-IN', 'my knee is burning badly now'],
    ['say start when you are my knee just gave way and it is swelling', 'en-IN', 'my knee just gave way and it is swelling'],
    ['तैयार होने पर बोलिए घुटने में बहुत सूजन आ गई है', 'hi-IN', 'घुटने में बहुत सूजन आ गई है'],
  ] as const)('sends the rest to the classifier: %s', (text, lang, rest) => {
    expect(hear(text, prompt('instruction', lang))).toEqual({ classify: rest, safetyOnly: true })
  })
  it.each([
    ['i have paused yes a lot', 'en-IN'], ['i have paused are you in pain yes or no yes it does', 'en-IN'], ['मैंने रोक दिया है हाँ बहुत ज़्यादा', 'hi-IN'],
  ] as const)('hears yes to the pain question: %s', (text, lang) => {
    expect(hear(text, prompt('ask_pain', lang), asking)).toMatchObject({ event: { type: 'PAIN_ANSWER', pain: true } })
  })
  it('never answers its own pain question', () => {
    for (const lang of ['hi-IN', 'en-IN', 'kn-IN'] as const) {
      const p = prompt('ask_pain', lang)
      expect(hear(p, p, asking)).toBeNull()
      expect(hear(p.replaceAll('ँ', 'ं'), p, asking)).toBeNull()
    }
  })
  it('does not act on our own prompt alone', () => {
    for (const lang of ['hi-IN', 'en-IN', 'kn-IN'] as const) expect(hear(prompt('instruction', lang), prompt('instruction', lang))).toBeNull()
    expect(hear('हो गया', prompt('do_reps'))).toBeNull()
    expect(hear('शुरू', prompt('instruction'))).toBeNull()
  })
})

it('lets the model give commands only when the words cannot be our own voice misheard', () => {
  const ours = prompt('instruction')
  expect(hear('हील स्लाइड्स', ours)).toEqual({ classify: 'हील स्लाइड्स', safetyOnly: true })
  expect(hear('सीटेड नी एक्सटेंशन दाईं तरफ़ कुर्सी पर बैठिए', ours)).toEqual({ classify: 'सीटेड नी एक्सटेंशन', safetyOnly: true })
  expect(hear('यह वाला रहने दीजिए', ours, session, true)).toEqual({ classify: 'यह वाला रहने दीजिए', by: 'यह वाला रहने दीजिए' })
  const quiet = new VoiceRouter()
  expect(quiet.route({ type: 'final', text: 'यह वाला रहने दीजिए', utterance: 1 }, null, session)).toEqual({ classify: 'यह वाला रहने दीजिए', by: 'यह वाला रहने दीजिए' })
})

it.each([
  ['the instruction', []], ['an exercise', ['resume']], ['a pause', ['resume', 'pause']], ['a rest', ['resume', 'completed']], ['the pain question', ['resume', 'possible_pain']],
] as const)('the pain button during %s marks that exercise in the summary', (_, before) => {
  let s: Session = session
  // Once the instruction and the sheet's warning have been read out.
  if (before.length) while (s.phase === 'instructing') s = reduce(s, { type: 'SPEECH_DONE', seq: s.seq }, 0)
  for (const intent of [...before, 'pain_or_problem'] as const) s = reduce(s, { type: 'INTENT', intent, via: 'touch' }, 0)
  const [first, ...others] = summarise(reduce(s, { type: 'FINISH' }, 0))
  expect(first).toMatchObject({ outcome: 'stopped_pain', pain_at: { set: before.includes('completed' as never) ? 2 : 1 } })
  expect(others.every((r) => r.outcome === 'not_started')).toBe(true)
})

it('a new connection does not inherit what an old sentence already did', () => {
  const r = new VoiceRouter()
  const ruko = { type: 'partial', text: 'ruko', utterance: 1 } as const
  expect(r.route(ruko, null, session)).toMatchObject({ event: { intent: 'pause' } })
  expect(r.route(ruko, null, session)).toBeNull()
  r.route({ type: 'ready' }, null, session)
  expect(r.route(ruko, null, session)).toMatchObject({ event: { intent: 'pause' } })
})

describe('questions', () => {
  it.each(['which leg, my knee is burning', 'kaunsa pair sujan aa rahi hai', 'kaunsa pair, sunn pad gaya', 'kitne aur din karna hai', 'कितने और दिन करना है', 'kis taraf dekhna hai', 'which hand should I hold the chair with', 'how many more times a day', 'which leg do I start with'])(
    'leaves the whole sentence to the classifier: %s', (t) => expect(matchKeyword(t)).toBeNull())
  it.each(['which leg?', 'which leg is it', 'kaunsa pair hai', 'कौन सा पैर है', 'how many left in this set', 'kitne bache hain ab', 'kitne aur karna hai'])(
    'still answers a plain question: %s', (t) => expect(matchKeyword(t)?.intent).toBe('question'))
  it('hears "dukh rahe" as pain', () => {
    expect(matchKeyword('kitne bache hain dukh rahe hain')?.intent).toBe('pain_or_problem')
    expect(matchKeyword('पैर दुख रहे हैं')?.intent).toBe('pain_or_problem')
  })
})

it('says "plan", not "sheet", for a value the user typed or changed', () => {
  const says = (x: typeof e, line: Line) => render(line, x, 'en-IN')
  const reps: Line = { kind: 'left', unit: 'sheet_reps', n: 7, set: 1 }
  expect(says(e, { kind: 'side' })).toContain('Your sheet says the right')
  expect(says(editField(e, 'side', 'left'), { kind: 'side' })).toContain('Your plan says the left')
  expect(says(editField(e, 'repetitions', 7), reps)).toContain('Your plan says 7')
  expect(says(editField(e, 'side', null), { kind: 'not_on_sheet', topic: 'side' })).toContain('Your plan does not say')
  expect(says(editField(emptyExercise('x'), 'side', 'left'), { kind: 'side' })).toContain('Your plan says')
  for (const lang of ['hi-IN', 'kn-IN'] as const) for (const line of [{ kind: 'side' }, reps, { kind: 'not_on_sheet', topic: 'side' }] as Line[]) {
    const changed = editField(editField(e, 'side', 'left'), 'repetitions', 7)
    expect(render(line, changed, lang)).toMatch(/प्लान|ಯೋಜನೆ/)
    expect(render(line, e, lang)).not.toMatch(/प्लान|ಯೋಜನೆ/)
  }
})

it('marks a warning on the strip only when all of it is there', () => {
  const warned = (source_text: string, precautions_text: string) => sheetParts({ ...e, source_text, precautions_text }, { kind: 'instruction' }).filter((p) => p.warning).map((p) => p.text.trim())
  expect(warned('Heel slide. Right knee. 10 reps.', 'Do not bend the right knee past 90')).toEqual([])
  expect(warned('1. Heel slide. 10 reps.', 'Do not go past 1 hand width')).toEqual([])
  expect(warned('Heel slide. Do not twist. Stop if knee swells.', 'Do not twist. Stop if knee swells.')).toEqual(['Do not twist.', 'Stop if knee swells.'])
})
