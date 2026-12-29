// The speech service follows the louder, longer voice, so a short "ruko" can vanish under our own prompt.
// When the microphone hears something louder than our echo, the prompt turns itself down and goes on speaking.
// Measured with Saaras, 29 Dec 2026: over our voice at full volume "ruko" was heard 2 times in 8, turned down 7 in 8, silent 8 in 8.

const LEARN = 5 // frames of our own echo to hear before judging
const LOUDER = 1.5
const FLOOR = 250 // 16-bit level below which it is only room noise
const QUIET = 12 // frames of silence before the prompt carries on
const KNOCK = 4 // the same, when it was too short to be a word
const LONGEST = 30 // longer than a command. After this it is a television, and the prompt is spoken over it
const OURS = 0.15 // turned down, our echo keeps more than this part of its loudness
const SETTLE = 2 // frames for our own sound to die away
const RECENT = 25 // a transcript arrives within this many frames of the voice
const SPOKEN = 3 // frames of voice that make a word. A knock or a click is shorter
const PER_PROMPT = 3 // where it falls silent, a television must not stutter one prompt for ever

/** Fed one microphone level every 100 ms. It never decides what was said, only when to listen. */
export class BargeIn {
  private echo = 0
  /** The same, only from ordinary moments. Knocks may raise `echo` to twice this and no further. */
  private plain = 0
  private learned = 0
  private prompt: number | null = null
  private holds = 0
  private run = 0
  /** A long noise is still going on. Turning down again for it would only make the voice go up and down. */
  private noisy = false
  private calm = 0
  private sinceOurs = 0
  private sinceSomeone = Infinity
  private voiced = 0
  private hold: { bar: number; level: number; frames: number; quiet: number; voice: boolean; /** Loud frames before it was sure whose they were. */ opening: number; /** The loudest since our own sound changed. */ rest: number } | null = null

  /** True just after a voice, at least a word long, heard since our own speaker last made a sound. */
  get someone(): boolean { return this.voiced >= SPOKEN && this.sinceSomeone <= RECENT }
  private heardSomeone(frames = 1) { this.sinceSomeone = 0; this.voiced += frames }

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
    if (prompt !== this.prompt) { this.prompt = prompt; this.holds = this.run = 0; this.noisy = false; this.hold = null }

    if (this.hold) {
      const h = this.hold
      h.frames++
      // Turned down, our own voice still comes back, but far more softly than what set this off.
      const loud = level > (after === 1 ? Math.max(h.bar, h.level * 0.5) : h.bar)
      if (h.frames > SETTLE) h.rest = Math.max(h.rest, level)
      h.quiet = loud ? 0 : h.quiet + 1
      // Our own sound takes a moment to die away. Anything loud after that is somebody else.
      // Then the start of the word was theirs too: "start" lasts hardly longer than our own sound takes to go.
      if (loud && h.frames <= SETTLE) h.opening++
      if (loud && h.frames > SETTLE) { h.voice = true; this.heardSomeone(1 + h.opening); h.opening = 0 }
      if (h.quiet < (h.voice ? QUIET : KNOCK) && h.frames < LONGEST) return null
      // It became softer when we did, so it was us. A knock is simply gone, and says little about our echo.
      if (!h.voice && after === 1 && h.rest > h.level * OURS) this.echo = this.plain = Math.max(this.echo, h.level)
      else if (!h.voice) this.echo = Math.max(this.echo, Math.min(h.level, Math.max(this.plain * 2, FLOOR)))
      if (h.frames >= LONGEST) { this.noisy = true; this.calm = 0 }
      this.hold = null
      return 'release'
    }

    this.voiced = 0
    const bar = Math.max(this.echo * LOUDER, FLOOR)
    if (!mayHold && level > bar) return null
    this.run = level > bar ? this.run + 1 : 0
    this.calm = level > bar ? 0 : this.calm + 1
    if (this.calm >= QUIET) this.noisy = false
    if (++this.learned > LEARN && level > bar && !this.noisy && (after === 1 || this.holds < PER_PROMPT)) {
      if (this.run < after) return null
      this.run = 0
      this.holds++
      this.hold = { bar, level, frames: 0, quiet: 0, voice: after >= SPOKEN, opening: after, rest: 0 }
      return 'hold'
    }
    // Somebody else's voice is not our echo, or it would be deaf to the next one.
    if (level > bar && this.learned > LEARN) return null
    this.echo = Math.max(this.echo * 0.985, level)
    this.plain = Math.max(this.plain * 0.985, level)
    return null
  }
}

export function loudness(pcm: Int16Array): number {
  let sum = 0
  for (const x of pcm) sum += x * x
  return Math.sqrt(sum / (pcm.length || 1))
}
