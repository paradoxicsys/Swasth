import type { Phase } from './engine.ts'

/** A second tap within this time was meant for the button that was there before. */
export const SECOND_TAP_MS = 1000

/**
 * The large button changes from Start to Done under the thumb, and back. A quick second tap must not end a set that
 * nobody did, or skip a rest. Pausing and reporting pain are never held back.
 */
export const isSecondTap = (changedAt: number | null, now: number) => changedAt !== null && now - changedAt < SECOND_TAP_MS

/** A camera correction may take the place of the main word only while moving. A question about pain keeps its heading. */
export const correctionLeads = (phase: Phase, askingPain: boolean) => !askingPain && (phase === 'exercising' || phase === 'holding')
