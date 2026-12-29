import { expect, test } from 'vitest'
import { alsoLost, angleAsked, OTHER_ANGLE, turnsTo } from '../src/shared/angles.ts'
import { LIBRARY } from '../src/shared/library.ts'
import { matchKeyword } from '../src/shared/safety.ts'

test('every drawn exercise has a second angle', () => {
  expect(Object.keys(OTHER_ANGLE).sort()).toEqual([...new Set(LIBRARY.map((m) => m.id))].sort())
})
test.each([
  ['Samajh nahi aa raha, side se dikhao', 'side'], ['समझ नहीं आ रहा, साइड से दिखाओ', 'side'], ['show me the right profile', 'side'], ['can you show it from the side', 'side'],
  ['Saamne se dikhao', 'front'], ['सामने से दिखाइए', 'front'], ['show me from the front', 'front'], ['front angle please', 'front'],
  ['show another angle', 'other'], ['एंगल बदलो', 'other'], ['doosre angle se dikhao', 'other'],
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
