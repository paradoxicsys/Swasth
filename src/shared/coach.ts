import type { FormCue } from './form.ts'

// Decides what to say about a mistake, and when to change the advice instead of repeating it.
// It knows nothing of the microphone or the session: the caller says whether anyone may be spoken to now.

/** The same mistake again: a short cue, the same in other words, a smaller or slower movement, and then a rest. */
export type Step = 'short' | 'again' | 'easier' | 'rest'
export interface Advice { cue: FormCue; step: Step }
export interface Now {
  t: number
  /** Mistakes seen at this moment, the most important first. */
  raised: readonly FormCue[]
  /** A repetition has just ended. `clean`: nothing was noticed in it. */
  done: { clean: boolean } | null
  /** False while anyone is speaking. */
  mayCue: boolean
}

/** For one set of one exercise. */
export class Coach {
  /** One thing at a time, or nothing. `better` when the last thing spoken about has been put right. */
  next(_now: Now): Advice | 'better' | null { throw new Error('not written yet') }
  /** For the rest after the set: the one mistake that was never put right, if there was one. */
  between(): FormCue | null { throw new Error('not written yet') }
}
