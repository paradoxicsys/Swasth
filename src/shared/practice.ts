import type { SttMessage } from './types.ts'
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

/** The rest of the practice sentence arrives after the session has begun, and must not pause it. */
export const leftover = (m: SttMessage, utterance: number | null): boolean =>
  (m.type === 'partial' || m.type === 'final') && m.utterance === utterance && practised(m.text) !== 'pain'
