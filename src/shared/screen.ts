import type { Phase } from './engine.ts'

/** A second tap within this time was meant for the button that was there before. */
export const SECOND_TAP_MS = 1000

/**
 * The large button changes from Start to Done under the thumb, and back. A quick second tap must not end a set that
 * nobody did, or skip a rest. Pausing and reporting pain are never held back.
 */
export const isSecondTap = (changedAt: number | null, now: number) => changedAt !== null && now - changedAt < SECOND_TAP_MS

/**
 * Stopping because it hurts, and reporting pain, wait only for a true double tap: somebody in pain who presses at once must not see
 * nothing happen. Every other answer goes on in some way, so it waits as long as the large button does. "Leave this one
 * out" appears under the finger that has just pressed "I have pain".
 */
export const ASK_TAP_MS = 350
const AT_ONCE: readonly string[] = ['no', 'pain']
export const tooSoon = (answer: string, askedAt: number | null, now: number) => (AT_ONCE.includes(answer) ? askedAt !== null && now - askedAt < ASK_TAP_MS : isSecondTap(askedAt, now))

/** A camera correction may take the place of the main word only while moving. A question about pain keeps its heading. */
export const correctionLeads = (phase: Phase, askingPain: boolean) => !askingPain && (phase === 'exercising' || phase === 'holding')
