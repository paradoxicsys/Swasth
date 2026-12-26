// The speech service follows the louder, longer voice, so a short "ruko" can vanish under our own prompt.
// When the microphone hears something louder than our echo, the prompt goes quiet for a moment and listens.

const LEARN = 5 // frames of our own echo to hear before judging
const LOUDER = 1.5
const FLOOR = 250 // 16-bit level below which it is only room noise
const QUIET = 12 // frames of silence before the prompt carries on
const LONGEST = 40
const SETTLE = 2 // frames for our own sound to die away
const RECENT = 25 // a transcript arrives within this many frames of the voice
const PER_PROMPT = 3 // a television must not stutter one prompt for ever

/** Fed one microphone level every 100 ms. It never decides what was said, only when to listen. */
export class BargeIn {
  private echo = 0
  private learned = 0
  private prompt: string | null = null
  private holds = 0
  private sinceOurs = 0
  private sinceSomeone = Infinity
  private hold: { bar: number; level: number; frames: number; quiet: number; voice: boolean } | null = null

  /** True just after a voice that cannot have been our own speaker. */
  get someone(): boolean { return this.sinceSomeone <= RECENT }

  frame(level: number, prompt: string | null): 'hold' | 'release' | null {
    this.sinceSomeone++
    this.sinceOurs = prompt === null ? this.sinceOurs + 1 : 0
    if (prompt === null) {
      this.hold = null
      if (this.sinceOurs > SETTLE && level > Math.max(this.echo * LOUDER, FLOOR)) this.sinceSomeone = 0
      return null
    }
    if (prompt !== this.prompt) { this.prompt = prompt; this.holds = 0; this.hold = null }

    if (this.hold) {
      const h = this.hold
      h.frames++
      const loud = level > h.bar
      h.quiet = loud ? 0 : h.quiet + 1
      // Our own sound takes a moment to die away. Anything loud after that is somebody else.
      if (loud && h.frames > SETTLE) { h.voice = true; this.sinceSomeone = 0 }
      if (h.quiet < QUIET && h.frames < LONGEST) return null
      if (!h.voice) this.echo = Math.max(this.echo, h.level)
      this.hold = null
      return 'release'
    }

    const bar = Math.max(this.echo * LOUDER, FLOOR)
    if (++this.learned > LEARN && level > bar && this.holds < PER_PROMPT) {
      this.holds++
      this.hold = { bar, level, frames: 0, quiet: 0, voice: false }
      return 'hold'
    }
    this.echo = Math.max(this.echo * 0.985, level)
    return null
  }
}

export function loudness(pcm: Int16Array): number {
  let sum = 0
  for (const x of pcm) sum += x * x
  return Math.sqrt(sum / (pcm.length || 1))
}
