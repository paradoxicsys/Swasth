import { EASIER } from './cues.ts'
import { FORM_CUES, type FormCue } from './form.ts'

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

export const STEPS: readonly Step[] = ['short', 'again', 'easier', 'rest']
const ANY_CUE_MS = 4500
const SAME_CUE_MS = 9000
const PRAISE_MS = 2500

/** What has been said about one mistake. `open`: spoken about, and not put right since. */
interface Told { step: number; times: number; at: number; seen: number; open: boolean }

const SETS_TOLD = 2

/** For one set of one exercise. Call it for every picture, also while nobody may be spoken to, or it misses what was put right. */
export class Coach {
  private told = new Map<FormCue, Told>()
  /** The one being worked on. */
  private about: FormCue | null = null
  private last = -Infinity
  private inRep = new Set<FormCue>()
  private rested = false
  /** We have said that a smaller movement is fine. */
  private smaller = false
  private asked = false

  /** The whole sentence about these has been said, in the rest after a set. */
  private full: Set<FormCue>
  /** Seen again in this set, but not spoken about any more, and not put right. */
  private silent = new Set<FormCue>()

  /** `earlier`: in how many sets of this exercise each mistake has been spoken about already. */
  constructor(private earlier: ReadonlyMap<FormCue, number> = new Map(), full: Iterable<FormCue> = []) { this.full = new Set(full) }

  /** The coach for the next set of the same exercise. */
  next_set(): Coach { return new Coach(this.told_so_far(), this.full) }

  /** For the next set of the same exercise, so that nobody hears the same words in every one. */
  told_so_far(): Map<FormCue, number> {
    const all = new Map(this.earlier)
    for (const f of this.told.keys()) all.set(f, (all.get(f) ?? 0) + 1)
    return all
  }

  /** One thing at a time, or nothing. `better` when the last thing spoken about has been put right. */
  next({ t, raised, done, mayCue }: Now): Advice | 'better' | null {
    for (const f of raised) { this.inRep.add(f); const x = this.told.get(f); if (x) x.seen = t; else this.silent.add(f) }
    // A repetition that could not be judged is not clean, and has nothing in it either. It proves nothing.
    if (done && (done.clean || this.inRep.size)) for (const [f, x] of this.told) if (done.clean || !this.inRep.has(f)) x.open = false
    if (done && (done.clean || this.inRep.size)) for (const f of this.silent) if (done.clean || !this.inRep.has(f)) this.silent.delete(f)
    if (done) this.inRep.clear()
    if (!mayCue) return null

    const cue = t - this.last >= ANY_CUE_MS ? this.choose(raised, t) : null
    if (cue) return this.say(...cue, t)
    if (done?.clean && this.about && this.about !== 'shallow' && t - this.last >= PRAISE_MS) {
      this.about = null
      this.last = t
      return 'better'
    }
    return null
  }

  /** We have said that a smaller movement is fine, so nobody should be asked for a larger one. */
  get smallerIsFine() { return this.smaller }
  get offeredRest() { return this.rested }
  /** The session has said one of these itself, about movements too small to count. */
  heard(what: 'smaller' | 'rest') { if (what === 'rest') this.rested = true; else this.smaller = true }

  /** For the rest after the set: the one mistake that was never put right, if there was one. */
  between(): FormCue | null {
    if (this.asked) return null
    this.asked = true
    // Being tired is not a mistake, and the rest has come.
    const f = FORM_CUES.find((f) => f !== 'shallow' && !this.full.has(f) && (this.told.get(f)?.open || (this.earlier.has(f) && this.silent.has(f)))) ?? null
    if (f) this.full.add(f)
    return f
  }

  private choose(raised: readonly FormCue[], t: number): [FormCue, Step] | null {
    const now = this.about && this.told.get(this.about)
    // While they work on one thing, only something more important comes in between.
    const busy = now?.open && t - now.seen < SAME_CUE_MS && this.stepOf(this.about!) ? FORM_CUES.indexOf(this.about!) : Infinity
    for (const f of FORM_CUES) {
      if (!raised.includes(f) || FORM_CUES.indexOf(f) > busy || t - (this.told.get(f)?.at ?? -Infinity) < SAME_CUE_MS) continue
      const step = this.stepOf(f)
      if (step) return [f, step]
    }
    return null
  }

  /** What to say about it the next time, or null when enough has been said in this set. */
  private stepOf(f: FormCue): Step | null {
    const x = this.told.get(f), before = this.earlier.get(f) ?? 0
    // Said in two sets, it has been heard. In the second one it is said in other words.
    if (before >= SETS_TOLD || (before && f === 'shallow')) return null
    // Smaller movements after we said that they are fine are no sign of being tired.
    if (f === 'shallow') return x || this.rested || this.smaller ? null : 'short'
    if (!x) return before ? 'again' : 'short'
    if (x.times >= STEPS.length) return null
    // Words that worked before are used again. Only a mistake that went on needs others.
    const step = STEPS[x.open ? x.step + 1 : x.step]
    return !step || (step === 'rest' && this.rested) ? null : step
  }

  private say(cue: FormCue, step: Step, t: number): Advice {
    this.told.set(cue, { step: STEPS.indexOf(step), times: (this.told.get(cue)?.times ?? 0) + 1, at: t, seen: t, open: true })
    if (step === 'rest' || cue === 'shallow') this.rested = true
    else if (step === 'easier' && EASIER[cue] === 'smaller') this.smaller = true
    this.about = cue
    this.last = t
    return { cue, step }
  }
}
