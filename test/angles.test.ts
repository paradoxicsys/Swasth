import { beforeAll, expect, test } from 'vitest'
import { learnAll } from '../src/server/tongues.ts'
import { confirmPlan } from '../src/shared/plan.ts'
import { alsoLost, type Angle, angleAsked, angleOf, OTHER_ANGLE, turnsTo } from '../src/shared/angles.ts'
import { LIBRARY } from '../src/shared/library.ts'
import { createSession, reduce, type SessionEvent } from '../src/shared/engine.ts'
import { render } from '../src/shared/lines.ts'
import { samplePlan } from '../src/shared/sample.ts'
import { VoiceRouter } from '../src/shared/router.ts'
import { matchKeyword } from '../src/shared/safety.ts'

test('every drawn exercise has a second angle', () => {
  expect(Object.keys(OTHER_ANGLE).sort()).toEqual([...new Set(LIBRARY.map((m) => m.id))].sort())
})
test.each([
  ['Samajh nahi aa raha, side se dikhao', 'side'], ['समझ नहीं आ रहा, साइड से दिखाओ', 'side'], ['show me the right profile', 'side'], ['can you show it from the side', 'side'],
  ['Saamne se dikhao', 'front'], ['aage se dikhao', 'front'], ['ಮುಂದಿನಿಂದ ತೋರಿಸಿ', 'front'], ['सामने से दिखाइए', 'front'], ['show me from the front', 'front'], ['front angle please', 'front'],
  ['peeche se dikhao', 'behind'], ['ಹಿಂದಿನಿಂದ ತೋರಿಸಿ', 'behind'], ['பின்னாலிருந்து காட்டுங்கள்', 'behind'], ['मागून दाखवा', 'behind'], ['પાછળથી બતાવો', 'behind'], ['show another angle', 'other'], ['एंगल बदलो', 'other'], ['doosre angle se dikhao', 'other'],
  ['பக்கவாட்டில் காட்டுங்கள்', 'side'], ['ముందు నుంచి చూపించండి', 'front'], ['সামনে থেকে দেখান', 'front'], ['ಸೈಡ್ ಇಂದ ತೋರಿಸಿ', 'side'], ['समोरून दाखवा', 'front'],
  ['સામેથી બતાવો', 'front'], ['മുന്നിൽ നിന്ന് കാണിക്കൂ', 'front'], ['ਸਾਹਮਣੇ ਤੋਂ ਦਿਖਾਓ', 'front'], ['ସାମ୍ନାରୁ ଦେଖାନ୍ତୁ', 'front'],
])('%s', (said, wish) => { expect(angleAsked(said)).toBe(wish) })
test.each(['which side', 'kaunsi side dikhao', 'right side', 'side se seedha karke', 'samajh nahi aa raha', 'show me again', 'dobara dikhao', 'start', 'ruko', 'my right side feels strange', 'agla dikhao', 'मेरी साइड में अजीब लग रहा है'])('no angle: %s', (said) => { expect(angleAsked(said)).toBeNull() })
test('pain in the same sentence is still found first', () => {
  for (const said of ['side se dikhao, dard ho raha hai', 'show me the side, it hurts', 'साइड से दिखाओ, दर्द हो रहा है']) expect(matchKeyword(said)?.intent).toMatch(/pain/)
  for (const said of ['ruko, side se dikhao', 'stop, show me the front']) expect(matchKeyword(said)?.intent).toMatch(/pause|stop/)
})
test('front and side go to the angle that shows them', () => {
  expect(turnsTo('squat', 'front', false)).toBe(true)
  expect(turnsTo('squat', 'side', true)).toBe(false)
  expect(turnsTo('side_arm_raise', 'side', false)).toBe(true)
  expect(turnsTo('side_arm_raise', 'front', false)).toBe(false)
  expect(turnsTo('squat', 'other', true)).toBe(false)
})
test('not understanding is heard too', () => {
  for (const said of ['Samajh nahi aa raha, side se dikhao', 'समझ नहीं आ रहा', "I don't understand, show me the side"]) expect(alsoLost(said)).toBe(true)
  expect(alsoLost('side se dikhao')).toBe(false)
})

test('the reply names the angle that is really shown', () => {
  expect([angleOf('squat', true), angleOf('squat', false), angleOf('calf_raise', true), angleOf('hip_abduction', false), angleOf('side_arm_raise', false)]).toEqual(['front', 'side', 'behind', 'behind', 'front'])
  // Asked for the front, where a chair would be in the way.
  expect(turnsTo('calf_raise', 'front', false)).toBe(true)
  expect(turnsTo('calf_raise', 'behind', false)).toBe(true)
})
beforeAll(learnAll)
const LANGS = ['en-IN', 'hi-IN', 'kn-IN', 'ta-IN', 'te-IN', 'bn-IN', 'mr-IN', 'gu-IN', 'ml-IN', 'pa-IN', 'od-IN'] as const
test('every language says each angle, and none of it asks for an angle when it is heard back', () => {
  const e = samplePlan().exercises[0]!
  for (const lang of LANGS) {
    const said = (['side', 'front', 'behind', 'feet', 'head'] as Angle[]).map((seen) => render({ kind: 'angle', seen }, e, lang))
    expect(new Set(said).size).toBe(5)
    for (const s of said) { expect(angleAsked(s)).toBeNull(); expect(matchKeyword(s)).toBeNull(); if (lang !== 'en-IN') expect(s).not.toMatch(/[a-z]/i) }
  }
})
const run = (events: SessionEvent[]) => { const plan = confirmPlan(samplePlan(), 1); return events.reduce((s, ev, i) => reduce(s, ev, 1000 + i), createSession(plan, plan.exercises.map((e) => e.id))) }
const begun: SessionEvent[] = [{ type: 'START', greet: false }, { type: 'INTENT', intent: 'resume', via: 'voice' }, { type: 'INTENT', intent: 'resume', via: 'voice' }]
test('while exercising it says one line and the count goes on', () => {
  const before = run(begun), s = reduce(before, { type: 'ANGLE', seen: 'front' }, 9000)
  expect(before.phase).toBe('exercising')
  expect(s).toMatchObject({ phase: 'exercising', rep: before.rep, set: before.set, line: { kind: 'angle', seen: 'front' } })
})
test('not understanding brings the instruction back, with the angle first', () => {
  const s = reduce(run(begun), { type: 'ANGLE', seen: 'front', lost: true }, 9000)
  expect(s).toMatchObject({ phase: 'instructing', line: { kind: 'instruction', seen: 'front' } })
  expect(render(s.line!, s.exercises[0]!, 'en-IN')).toMatch(/^Here it is from the front\. /)
})
test('it says nothing over the pain question or after a pain stop', () => {
  for (const intent of ['possible_pain', 'pain_or_problem', 'severe_symptom'] as const) { const s = run([...begun, { type: 'INTENT', intent, via: 'voice' }]); expect(reduce(s, { type: 'ANGLE', seen: 'front' }, 9000)).toBe(s) }
})
test.each([
  'should I look to the right side', "I can't see my left side", 'look at my right side, is this right', 'should my knee look like this from the side', 'is the knee angle right', 'should I hold my knee at a different angle', 'can you see me from the side', 'show me the other side', 'dusri side dikhao', 'दूसरी साइड दिखाओ', 'साइड दिखाई नहीं दे रही', 'क्या मुझे दाईं साइड देखना है',
  'ಮೊಣಕಾಲಿನ ಆಂಗಲ್ ಸರಿ ಇದೆಯಾ', 'गुडघ्याचा अँगल बरोबर आहे का', 'முழங்கால் ஆங்கிள் சரியா',
])('a question is not an angle: %s', (said) => { expect(angleAsked(said)).toBeNull() })
test.each([['let me see it from the side', 'side'], ['side view', 'side'], ['view from the front', 'front'],
  ['साइड दिखाओ', 'side'], ['साइड दिखा दो', 'side'], ['फ्रंट दिखाओ', 'front'], ['front side dikhao', 'front'], ['show me the back side', 'behind'], ['दूसरा एंगल', 'other'], ['how does it look from the side', 'side'], ['how does it look from the front', 'front'], ['what does it look like from behind', 'behind'], ['different angle please', 'other'], ['show me the front', 'front'], ['साइड व्यू दिखाओ', 'side'], ['अँगल बदला', 'other'], ['ಆಂಗಲ್ ಬದಲಿಸಿ', 'other']])('still an angle: %s', (said, wish) => { expect(angleAsked(said)).toBe(wish) })
test('a wish to leave the exercise comes before the angle, and "aage se" is no such wish', () => {
  for (const said of ['skip this one, show me the front', 'skip karo, saamne se dikhao', 'show me the next exercise from the front', 'अगला वाला सामने से दिखाओ']) expect(angleAsked(said)).toBeNull()
  for (const said of ['aage se dikhao', "don't skip this one, show me from the front", 'skip mat karo, saamne se dikhao', 'मुझे आगे से दिखाओ', 'ಮುಂದಿನಿಂದ ತೋರಿಸಿ']) expect(angleAsked(said)).toBe('front')
})
test('our own voice does not turn the figure, and the user still can while it speaks', () => {
  const ours = 'Neck turn. Slowly look to the side. I will show you from the side. 10 times.'
  const heard = (text: string) => { const out = new VoiceRouter().route({ type: 'final', text, utterance: 1 }, ours, run(begun)); return out && 'angle' in out ? out.angle : null }
  expect(heard('slowly look to the side i will show you from the side okay fine')).toBeNull()
  expect(heard('slowly look to the side show me from the front')).toBe('front')
  expect(heard('show me from the front')).toBe('front')
  expect(heard('aage se dikhao')).toBe('front')
})
test('while a skipped exercise is offered, the finished one stays finished', () => {
  let s = run([{ type: 'START', greet: false }, { type: 'INTENT', intent: 'skip', via: 'voice' }])
  for (let at = 5000; s.offer == null && at < 200_000; at += 3000) s = reduce(s, { type: 'INTENT', intent: s.phase === 'exercising' || s.phase === 'holding' ? 'completed' : 'resume', via: 'voice' }, at)
  const last = s.exercises.at(-1)!.id, after = reduce(s, { type: 'ANGLE', seen: 'side', lost: true }, 300_000)
  expect(s.offer).toBe(0)
  expect(after).toMatchObject({ offer: 0, phase: s.phase, line: { kind: 'angle', seen: 'side' } })
  expect([s, after].map((x) => x.progress[last]!.outcome)).toEqual(['completed', 'completed'])
})
