// Learns how far this person comfortably goes from two slow warm-up repetitions.
// Only with ?debug=1 until a physio has looked at it. It never changes what the sheet says, and never asks for more.

/** The numbers of a rule in form.ts: at rest, the least that counts, and what our figure does in a whole repetition. */
export interface Limits { rest: number; work: number; range: number }
/** Where this person rests, and how far they went, in the same unit. */
export interface Range { rest: number; far: number }

export class WarmUp {
  constructor(readonly limits: Limits) {}
  /** The smoothed reading of every picture, in order. */
  add(_t: number, _value: number): void {}
  /** null while there are not two slow, similar repetitions. */
  result(): Range | null { return null }
}
/** Today's limits when the warm-up was unclear. */
export function limitsFor(_range: Range | null, today: Limits): Limits { return today }
