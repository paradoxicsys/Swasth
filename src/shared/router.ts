import type { Session, SessionEvent } from './engine.ts'
import { interpret, painAnswer } from './safety.ts'
import type { Intent, SttMessage } from './types.ts'

export type Routed = { event: SessionEvent } | { classify: string } | null

const RANK: Partial<Record<Intent, number>> = { pause: 1, possible_pain: 2, stop: 3, pain_or_problem: 4, severe_symptom: 5 }

/**
 * Turns transcripts into session events. Safety words act on the first partial.
 * Ordinary commands wait for the final text, so "agla" cannot fire twice.
 */
export class VoiceRouter {
  private heard = new Map<number, { speaking: string | null; rank: number }>()

  /** `speaking` is what our own speaker is saying at this moment, if anything. */
  route(m: SttMessage, speaking: string | null, s: Session): Routed {
    if (m.type !== 'speech_start' && m.type !== 'partial' && m.type !== 'final') return null
    let u = this.heard.get(m.utterance)
    if (!u) this.heard.set(m.utterance, (u = { speaking, rank: 0 }))
    if (m.type === 'speech_start' || !m.text.trim()) return null

    const final = m.type === 'final'
    if (final) this.heard.delete(m.utterance)
    const hit = interpret(m.text, u.speaking)
    if (hit === 'echo') return null

    if (s.asking_pain && hit?.intent !== 'severe_symptom' && hit?.intent !== 'stop') {
      // An echo of the question itself is not an answer.
      if (u.speaking && hit?.intent === 'possible_pain' && painAnswer(m.text) !== 'no') return null
      const answer = painAnswer(m.text)
      if (answer === 'yes' || (answer === 'no' && final)) return { event: { type: 'PAIN_ANSWER', pain: answer === 'yes', via: 'voice' } }
      return null
    }
    if (!hit) return final ? { classify: m.text.trim().slice(0, 300) } : null

    let intent = hit.intent
    // One early "dard" might become "dard nahi hai": halt and ask now, let the next words settle it.
    if (!final && intent === 'pain_or_problem' && m.text.trim().split(/\s+/).length < 3) intent = 'possible_pain'
    const rank = RANK[intent] ?? 0
    if (rank ? rank <= u.rank : !final || u.rank > 0) return null
    u.rank = rank
    return { event: { type: 'INTENT', intent, via: 'voice', phrase: hit.phrase } }
  }

  reset() { this.heard.clear() }
}
