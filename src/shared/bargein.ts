// The speech service follows the louder, longer voice, so a short "ruko" can vanish under our own prompt.
// When the microphone hears something louder than our echo, the prompt turns itself down and goes on speaking.
// Measured with Saaras, 29 Dec 2026: over our voice at full volume "ruko" was heard 2 times in 8, turned down 7 in 8, silent 8 in 8.

const LEARN = 5 // frames of our own echo to hear before judging
const LOUDER = 1.5
const FLOOR = 250 // 16-bit level below which it is only room noise
const QUIET = 12 // frames of silence before the prompt carries on
const KNOCK = 4 // the same, when it was too short to be a word
const LONGEST = 30 // longer than a command. After this it is a television, and the prompt is spoken over it
const SETTLE = 2 // frames for our own sound to die away
const RECENT = 25 // a transcript arrives within this many frames of the voice
const SPOKEN = 3 // frames of voice that make a word. A knock or a click is shorter
const PER_PROMPT = 3 // a television must not stutter one prompt for ever

/** Fed one microphone level every 100 ms. It never decides what was said, only when to listen. */
export class BargeIn {
  private echo = 0
  private learned = 0
  private prompt: number | null = null
  private holds = 0
  private run = 0
  private sinceOurs = 0
  private sinceSomeone = Infinity
  private voiced = 0
  private hold: { bar: number; level: number; frames: number; quiet: number; voice: boolean } | null = null

  /** True just after a voice, at least a word long, heard since our own speaker last made a sound. */
  get someone(): boolean { return this.voiced >= SPOKEN && this.sinceSomeone <= RECENT }
  private heardSomeone() { this.sinceSomeone = 0; this.voiced++ }

  /**
   * `prompt` numbers each playing of a prompt. Urgent messages are never held.
   * `after`: loud frames before it acts. 1 where the prompt can be turned down. Where it can only fall silent, it waits for a voice.
   */
  frame(level: number, prompt: number | null, mayHold = true, after = 1): 'hold' | 'release' | null {
    this.sinceSomeone++
    this.sinceOurs = prompt === null ? this.sinceOurs + 1 : 0
    if (prompt === null) {
      this.hold = null
      if (this.sinceOurs > SETTLE && level > Math.max(this.echo * LOUDER, FLOOR)) this.heardSomeone()
      return null
    }
    if (prompt !== this.prompt) { this.prompt = prompt; this.holds = this.run = 0; this.hold = null }

    if (this.hold) {
      const h = this.hold
      h.frames++
      const loud = level > h.bar
      h.quiet = loud ? 0 : h.quiet + 1
      // Our own sound takes a moment to die away. Anything loud after that is somebody else.
      if (loud && h.frames > SETTLE) { h.voice = true; this.heardSomeone() }
      if (h.quiet < (h.voice ? QUIET : KNOCK) && h.frames < LONGEST) return null
      // A knock far louder than our echo says little about our echo.
      if (!h.voice) this.echo = Math.max(this.echo, Math.min(h.level, Math.max(this.echo * 2, FLOOR)))
      if (h.frames >= LONGEST) this.holds = PER_PROMPT
      this.hold = null
      return 'release'
    }

    this.voiced = 0
    const bar = Math.max(this.echo * LOUDER, FLOOR)
    if (!mayHold && level > bar) return null
    this.run = level > bar ? this.run + 1 : 0
    if (++this.learned > LEARN && level > bar && this.holds < PER_PROMPT) {
      if (this.run < after) return null
      this.run = 0
      this.holds++
      this.hold = { bar, level, frames: 0, quiet: 0, voice: after >= SPOKEN }
      return 'hold'
    }
    // Somebody else's voice is not our echo, or it would be deaf to the next one.
    if (level <= bar || this.learned <= LEARN) this.echo = Math.max(this.echo * 0.985, level)
    return null
  }
}

export function loudness(pcm: Int16Array): number {
  let sum = 0
  for (const x of pcm) sum += x * x
  return Math.sqrt(sum / (pcm.length || 1))
}
