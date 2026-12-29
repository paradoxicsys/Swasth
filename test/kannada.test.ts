import { expect, it } from 'vitest'
import { matchKeyword, topicOf } from '../src/shared/safety.ts'

const heard = (t: string) => { const k = matchKeyword(t); return k ? [k.intent, topicOf(k.phrase)] : null }

it('answers questions asked in Kannada instead of taking them for a command', () => {
  for (const t of ['ಮುಂದೆ ಏನು?', 'ಮುಂದೇನು', 'ಮುಂದಿನದು ಯಾವುದು', 'ಮುಂದಿನ ವ್ಯಾಯಾಮ ಯಾವುದು?', 'munde enu']) expect(heard(t), t).toEqual(['question', 'upcoming'])
  for (const t of ['ಯಾಕೆ ನಿಲ್ಲಿಸಿದಿರಿ?', 'ಏಕೆ ನಿಂತಿದೆ', 'ಯಾಕೆ ನಿಲ್ಲಿಸಿದೆ']) expect(heard(t), t).toEqual(['question', 'why'])
  for (const t of ['ಎಷ್ಟು ಉಳಿದಿದೆ?', 'ಇನ್ನು ಎಷ್ಟು ಉಳಿದಿದೆ', 'ಇನ್ನೂ ಎಷ್ಟು ಉಳಿದಿದೆ']) expect(heard(t), t).toEqual(['question', 'left'])
  expect(heard('ಯಾವ ಕಾಲು?')).toEqual(['question', 'side'])
})

it('still obeys the Kannada commands, and pain comes before any question', () => {
  expect([matchKeyword('ಮುಂದೆ')?.intent, matchKeyword('ನಿಲ್ಲಿಸಿ')?.intent, matchKeyword('ಶುರು')?.intent]).toEqual(['next', 'pause', 'resume'])
  for (const t of ['ಮುಂದೆ ಏನು, ನೋವು ಆಗುತ್ತಿದೆ', 'ಯಾಕೆ ನಿಲ್ಲಿಸಿದಿರಿ, ನೋವು ಇದೆ', 'ಎಷ್ಟು ಉಳಿದಿದೆ, ತುಂಬಾ ನೋವು']) expect(matchKeyword(t)?.intent, t).toBe('pain_or_problem')
  expect(matchKeyword('ಯಾಕೆ ನಿಲ್ಲಿಸಿದಿರಿ, ಈಗ ನಿಲ್ಲಿಸಿ')?.intent).toBe('pause')
})
