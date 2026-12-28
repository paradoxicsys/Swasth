import type { Body, Both, Move, Rest } from './form.ts'

// Proposed form checks. No physio has approved them, so they are used only with ?debug=1 and never spoken.

export interface Check {
  id: string
  /** Shown on the debug panel, in English only. */
  say: string
  /** For the physio: what it measures, the limit, and where the limit comes from. */
  why: string
  wrong: (b: Body, both: Both, rest: Rest) => boolean
}
export const PROPOSED: Partial<Record<Move, Check[]>> = {}
