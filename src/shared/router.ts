import { angleAsked, type AngleWish } from './angles.ts'
import { askAnswer, type Ask, type AskReply } from './asks.ts'
import { asksHow, type Session, type SessionEvent } from './engine.ts'
import { asHeard, languageOf } from './language.ts'
import { haltsAndMore, heardWords, interpret, isSafetyIntent, matchKeyword, painAnswer, saysMore, withoutOurs } from './safety.ts'
import type { Intent, SttMessage } from './types.ts'
import { withoutWarning } from './warning.ts'

/**
 * `ask`: with a halt, the whole sentence, because the model may find more in it than "stop". `halted`: the same, when the halt came earlier.
 * `pain`: a reply to "Are you in pain?". `answer` is what the words alone suggest, for when the model cannot be reached.
 * `reply`: to one of the questions in asks.ts. `answer` is the same as with pain, and `plain` when a word or two say it all.
 * `safetyOnly`: this may be our own voice misheard, so the model may report pain or pause, but give no other command.
 * `by`: the user's own words, when they are surely theirs. They decide the language of the reply.
 * `handled`: already acted on, but the next words may show the language better than the first ones did.
 * `angle`: they asked to see the figure from there. Only from words that are not our own.
 * `word`: the command one word of the sentence suggests. If the model is unsure or cannot be reached, the app pauses.
 */
export type Routed = { event: SessionEvent; by?: string; ask?: string; word?: Intent; safetyOnly?: true; angle?: AngleWish } | { classify: string; by?: string; safetyOnly?: true; word?: Intent; /** What to do when the meaning cannot be looked up. */ unread?: Intent; halted?: true; angle?: AngleWish } | { pain: string; answer: 'yes' | 'no' | 'stop' | null; by?: string } | { reply: string; to: Ask; answer: AskReply; plain: boolean; by?: string } | { handled: true; by: string } | null

const RANK: Partial<Record<Intent, number>> = { pause: 1, possible_pain: 2, stop: 3, pain_or_problem: 4, severe_symptom: 5 }

/** Hindi letters prove little: Hindi listening writes everything in them, English and clipped pieces of our own voice too. */
const showsLanguage = (words: string) => {
  const lang = languageOf(words)
  return lang !== null && !(lang === 'hi-IN' && /[\u0900-\u097f]/.test(words))
}

/**
 * Turns transcripts into session events. Safety words act on the first partial.
 * Ordinary commands wait for the final text, so "agla" cannot fire twice.
 */
export class VoiceRouter {
  /** How far our own reading of a warning had got when the last sentence ended. */
  private reached: { prompt: string; at: number } | null = null
  private heard = new Map<number, { speaking: string | null; said: Set<string>; rank: number; told: boolean; ended?: true }>()

  /**
   * `speaking` is what our own speaker is saying at this moment, if anything.
   * `someone` means the microphone has just heard a voice that was not our speaker.
   * `before` is the prompt that finished a moment ago: its last words can run into the next one.
   */
  route(m: SttMessage, speaking: string | null, s: Session, someone = false, before: string | null = null): Routed {
    // A new connection numbers its sentences from the start, so the old ones must not silence them.
    if (m.type === 'ready') this.reset()
    if (m.type !== 'speech_start' && m.type !== 'partial' && m.type !== 'final') return null
    let u = this.heard.get(m.utterance)
    if (!u) this.heard.set(m.utterance, (u = { speaking, said: new Set(), rank: 0, told: false }))
    if (before && !u.said.size) u.said.add(before)
    // Words that made us ask "are you in pain?" came before the question, so they cannot be its echo.
    const prompted = s.asking_pain && u.rank === RANK.possible_pain
    if (speaking && !prompted) u.said.add(speaking)
    if (m.type === 'speech_start' || !m.text.trim()) return null

    const final = m.type === 'final'
    if (final) this.heard.delete(m.utterance)
    const prompts = [...u.said]
    const said = prompts.map((p) => asHeard(p, m.text))
    const { hit, text, unsure } = this.settleWarning(m.text, u.speaking && asHeard(u.speaking, m.text), prompts, said, someone, s, final)
    const ours = new Set(said.flatMap(heardWords))
    // Even one or two words of ours, such as "ठीक है", could tip the language, so only the others count.
    const theirs = heardWords(text).filter((w) => !ours.has(w)).join(' ')
    const by: { by?: string } = !unsure && (theirs || someone) ? { by: theirs || withoutOurs(text, said) } : {}
    if (hit === 'echo') {
      // The question ends in the very words people use for pain. If somebody spoke over it, believe them.
      if (s.asking_pain && someone && painAnswer(text) === 'yes') return { event: { type: 'PAIN_ANSWER', pain: true, via: 'voice' }, by: text }
      return null
    }

    if (s.ask && hit?.intent !== 'severe_symptom') {
      // Everything has halted, so hear the sentence out. The one that made us ask is no answer.
      if (!final || u.rank || (!theirs && !someone)) return null
      const answer = askAnswer(s.ask, text)
      return { reply: text.trim().slice(0, 300), to: s.ask, answer, plain: answer !== null && heardWords(text).length < 3 && s.ask !== 'reason', ...by }
    }

    // "End session" is obeyed. In a longer sentence, such as "stop, it hurts", the pain comes first.
    if (s.asking_pain && hit?.intent !== 'severe_symptom' && !(hit?.intent === 'stop' && final && !haltsAndMore(text, 'stop'))) {
      // An echo of the question itself is not an answer.
      if (text === m.text && u.speaking && hit?.intent === 'possible_pain' && painAnswer(text) !== 'no') return null
      // Everything is already halted, so hear the sentence out: "ਕੋਈ ਦਰਦ" is "any pain", and "no" may come last.
      if (!final) return null
      const answer = painAnswer(text) ?? (hit?.intent === 'stop' ? 'stop' : null)
      if (heardWords(text).length > 2 && (theirs || someone) && !u.rank) return { pain: text.trim().slice(0, 300), answer, ...by }
      if (answer === 'stop') return { pain: text.trim().slice(0, 300), answer, ...by }
      if (answer) return { event: { type: 'PAIN_ANSWER', pain: answer === 'yes', via: 'voice' }, ...by }
      // Anything else, such as "skip it", gets the question again. Silence would leave someone across the room stuck.
      // Not the sentence that made us ask, and not while the question is still being spoken.
      if (final && !speaking && !u.rank && theirs) return { event: { type: 'INTENT', intent: 'repeat', via: 'voice' } }
      return null
    }
    // Our own "Heel slides", heard back in Hindi letters, looks like "next" to the model.
    const doubtful = text !== m.text || (u.said.size > 0 && !someone)
    // "Do you want to do the one you left out?" may be answered with a plain yes or no, also while it is still being asked.
    if (!hit && final && theirs && s.offer != null && heardWords(text).length < 4) {
      const answer = painAnswer(text)
      // "Why not" and "no problem" hold a "no" and mean yes, so only a bare one counts. The model reads the rest.
      if (answer === 'yes' || (answer && heardWords(text).length === 1)) return { event: { type: 'INTENT', intent: answer === 'yes' ? 'resume' : 'next', via: 'voice' }, ...by }
    }
    const own = u.said.size ? withoutOurs(text, said) : text.trim()
    // Our own "look to the left side" must not turn the figure, so only what is left of the sentence counts.
    const wish = final ? angleAsked(own) : null, angle = wish ? { angle: wish } : {}
    if (!hit) return final ? { classify: text.trim().slice(0, 300), ...angle, ...(doubtful ? { safetyOnly: true as const } : by) } : null

    let intent = hit.intent
    // "End session" halts at once, and our "say start, or end session to finish" then begins on top of it.
    // It was said before that, so it is no echo of it.
    if (!final && intent === 'stop') u.ended = true
    if (final && u.ended && intent === 'pause' && matchKeyword(m.text)?.intent === 'stop' && !haltsAndMore(m.text, 'stop')) return { event: { type: 'INTENT', intent: 'stop', via: 'voice', phrase: hit.phrase }, ...by }
    // One early "dard" might become "dard nahi hai": halt and ask now, let the next words settle it.
    if (!final && intent === 'pain_or_problem' && m.text.trim().split(/\s+/).length < 3) intent = 'possible_pain'
    // The first words of "close the door" can end a session. Halt on them, and end only when all of it has been heard.
    const more = final && haltsAndMore(own, intent)
    const whole = own.slice(0, 300)
    if (intent === 'stop' && (more || !final)) intent = 'pause'
    // "बस ठीक हूँ" answers "how are you feeling?" and begins like "बस". Nobody is moving yet, so the sentence is heard out, and a halting word alone still halts.
    if (intent === 'pause' && asksHow(s) && !u.rank && (!final || more)) return final ? { classify: whole, unread: 'pause', ...angle, ...(doubtful ? { safetyOnly: true as const } : by) } : null
    // It has been quiet since before this sentence, so there is nothing to halt. "Enough for today" is then an answer, and the model reads it.
    if (intent === 'pause' && s.phase === 'paused' && !u.rank) return final && whole ? { classify: whole, word: hit.intent, halted: true, ...angle, ...(doubtful ? { safetyOnly: true as const } : by) } : null
    const rank = RANK[intent] ?? 0
    if (rank ? rank <= u.rank : !final || u.rank > 0) {
      if (more && u.rank === RANK.pause) return { classify: whole, word: hit.intent, halted: true, ...angle, ...(doubtful ? { safetyOnly: true as const } : by) }
      // A sentence shows its language once. After that, our reply in it may be what we hear.
      if (u.told || !u.rank || !by.by || !showsLanguage(by.by)) return null
      u.told = true
      return { handled: true, by: by.by }
    }
    if (!rank && saysMore(text, intent)) return { classify: text.trim().slice(0, 300), word: intent, ...angle, ...(doubtful ? { safetyOnly: true as const } : by) }
    u.rank = rank
    u.told ||= !!by.by && showsLanguage(by.by)
    return { event: { type: 'INTENT', intent, via: 'voice', phrase: hit.phrase }, ...angle, ...by, ...(more && { ask: whole, word: hit.intent, ...(doubtful && { safetyOnly: true as const }) }) }
  }

  /**
   * Our own reading of the sheet's warning says "stop" and "pain". Take it out first, then judge what is left.
   * `prompts` are as we said them, because the sheet's exact words are looked for there. `said` are the same, spelled as heard.
   * `unsure`: the words may be ours, so they must not choose the language of the reply.
   */
  private settleWarning(text: string, speaking: string | null, prompts: string[], said: string[], someone: boolean, s: Session, final: boolean): ReturnType<VoiceRouter['settle']> & { unsure?: true } {
    for (const e of s.exercises) for (const prompt of prompts) {
      const warning = e.precautions_text?.trim()
      if (!warning || !prompt.includes(warning)) continue
      const echo = withoutWarning(text, prompt, warning, this.reached?.prompt === prompt ? this.reached.at : -1)
      if (!echo || (!echo.sure && someone && !echo.led)) continue
      const out = echo.rest ? this.settle(echo.rest, null, said, someone, s.asking_pain || !!s.ask) : { hit: 'echo' as const, text: '' }
      if (final) this.reached = { prompt, at: echo.at }
      if (echo.sure && echo.scrap && !someone && !out.hit) return { hit: 'echo', text: '' }
      const theirs = out.hit && out.hit !== 'echo' && isSafetyIntent(out.hit.intent)
      if (theirs || (!echo.split && echo.sure)) return out
      if (!echo.split && !final) return { hit: 'echo', text: '' }
      // It could be either of us: a "stop" said on top of ours reads exactly like ours cut off at a breath.
      // Halt, and never ignore it. A needless pause costs one word.
      const hit = matchKeyword(echo.split ?? text)
      if (!hit || !isSafetyIntent(hit.intent)) return out
      return { hit: { ...hit, intent: hit.intent === 'stop' || hit.intent === 'pause' ? 'pause' : 'possible_pain' }, text, unsure: true }
    }
    return this.settle(text, speaking, said, someone, s.asking_pain || !!s.ask)
  }

  /** One transcript can hold our prompt and the user's words together. Judge the user's part. */
  private settle(text: string, speaking: string | null, said: string[], someone: boolean, asking: boolean): { hit: ReturnType<typeof interpret>; text: string } {
    const hit = interpret(text, speaking)
    const safety = hit !== null && hit !== 'echo' && isSafetyIntent(hit.intent)
    const rest = withoutOurs(text, said)
    const own = rest !== withoutOurs(text, [])
    if (own && (asking || !safety)) {
      const ours = new Set(said.flatMap(heardWords))
      const theirs = rest.split(' ').filter((w) => w && !ours.has(w)).length
      const found = matchKeyword(rest)
      // Words left at the front, that also end one of our prompts, are the end of that prompt.
      const tail = heardWords(text).join(' ').startsWith(`${rest} `) && said.some((p) => heardWords(p).join(' ').endsWith(` ${rest}`))
      if (tail && !someone && !asking) return { hit: 'echo', text }
      // One strange word is usually our own voice misheard, unless somebody was heard or it answers us.
      if (found || theirs > 1 || (rest && someone) || (theirs && asking && painAnswer(rest))) return { hit: found, text: rest }
      return { hit: 'echo', text }
    }
    // Our paused prompt says the words that end the session. Hearing them back only pauses,
    // unless somebody else was heard or the user chose other words to end it.
    if (safety) {
      const theirs = own ? matchKeyword(rest) : hit
      const ourWords = said.some((p) => ` ${heardWords(p).join(' ')} `.includes(` ${heardWords(hit.phrase).join(' ')} `))
      const ends = theirs?.intent === 'stop' && (someone || !ourWords)
      return { hit: hit.intent === 'stop' && !ends ? { ...hit, intent: 'pause' } : hit, text }
    }
    if (hit === 'echo' && someone && rest.split(' ').length < 3) return { hit: matchKeyword(rest) ?? 'echo', text }
    return { hit, text }
  }

  reset() { this.heard.clear(); this.reached = null }
}
