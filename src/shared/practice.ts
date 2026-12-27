import type { Intent, SttMessage } from './types.ts'
import { isSafetyIntent, matchKeyword } from './safety.ts'

/**
 * Before the first exercise the user tries "ruko" once. The prompt never contains the
 * word itself, so hearing it proves that the user, and not our own speaker, said it.
 */
export function practised(text: string): 'heard' | 'pain' | null {
  const hit = matchKeyword(text)
  if (!hit) return null
  if (hit.intent === 'pause' || hit.intent === 'stop') return 'heard'
  return isSafetyIntent(hit.intent) ? 'pain' : null
}

/** The same, from the model's reading of words that are not on our lists. A mere "maybe pain" is not enough to begin. */
export const practisedMeaning = (intent: Intent): 'heard' | 'pain' | null =>
  intent === 'pause' || intent === 'stop' ? 'heard' : intent === 'pain_or_problem' || intent === 'severe_symptom' ? 'pain' : null

/**
 * What to do with the model's answer, which can come seconds after the words.
 * `over`: the session has begun meanwhile, so a report of pain goes to it. `maybeOurs`: this may be our own prompt
 * misheard, which must not prove that the user can be heard.
 */
export function practiceAnswer(intent: Intent, over: boolean, maybeOurs: boolean): 'heard' | 'pain' | 'report' | null {
  if (over) return intent === 'possible_pain' || practisedMeaning(intent) === 'pain' ? 'report' : null
  const means = practisedMeaning(intent)
  return means === 'heard' && maybeOurs ? null : means
}

/** The rest of the practice sentence arrives after the session has begun, and must not pause it. */
export const leftover = (m: SttMessage, utterance: number | null): boolean =>
  (m.type === 'partial' || m.type === 'final') && m.utterance === utterance && practised(m.text) !== 'pain'
