import type { TalkContext } from './context.ts'
import { inBreak, type Feels, type Session } from './engine.ts'
import { asHeard, languageOf } from './language.ts'
import { foldScript, numbersOnSheet } from './numbers.ts'
import { normalise } from './plan.ts'
import { heardWords, isSafetyIntent, matchKeyword, settle, THRESHOLDS, wantsWords, withoutOurs } from './safety.ts'
import type { Classification, Intent, Lang } from './types.ts'

// Checks on what the conversation model wrote, before it is spoken, and what to do with it.
// They can catch a wrong amount. They cannot tell whether advice is good: see docs/EVALUATION.md.

/** Others wait until a native speaker has read the replies. */
export const TALKS: readonly Lang[] = ['en-IN', 'hi-IN']
const LONGEST = 320

const NUMBERS: Record<string, number> = {}
const count = (from: number, words: string) => words.split(' ').forEach((w, i) => w.split('/').forEach((x) => { NUMBERS[normalise(x)] = from + i }))
count(3, 'three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty')
count(3, 'तीन चार पांच/पाँच छह/छः/छे सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह/पन्द्रह सोलह सत्रह अठारह उन्नीस बीस')
Object.assign(NUMBERS, { twice: 2, thrice: 3, thirty: 30, forty: 40, fifty: 50, sixty: 60, ninety: 90, hundred: 100, पच्चीस: 25, तीस: 30, चालीस: 40, पचास: 50, साठ: 60, सौ: 100 })
/** "This one", "एक बार फिर", "कर दो": numbers only before something that is counted. */
const SMALL: Record<string, number> = { one: 1, two: 2, एक: 1, दो: 2 }
const COUNTED = /^(more|reps?|repetitions?|times?|sets?|secs?|seconds?|minutes?|hours?|days?|weeks?|बार|सेट|सेकंड|सेकेंड|मिनट|घंटे?|दिन|हफ्ते|और)$/u
/** Changes an amount without naming one. */
const SCALES = /(^| )(double|triple|half|halve|दोगुना|दुगुना|दुगना|तिगुना|आधा|आधे|आधी)( |$)/u

/** `before`: only the numbers that come just before a word like this. */
function numbersSaid(text: string, before = /^/): number[] {
  const words = normalise(text).split(' ')
  return words.flatMap((w, i) => {
    if (!before.test(words[i + 1] ?? '')) return []
    const digits = w.match(/\d+/g)
    if (digits) return digits.map(Number)
    if (Object.hasOwn(NUMBERS, w)) return [NUMBERS[w]!]
    return Object.hasOwn(SMALL, w) && COUNTED.test(words[i + 1] ?? '') ? [SMALL[w]!] : []
  })
}

/** The voice cannot see anyone, so praise for how they move would be made up. */
const CLAIMS = /\b(you re|you are|youre) (doing|moving) (\w+ )?(right|correct|correctly|well|fine|good|great|perfect|perfectly|properly)\b|\byour form (is|looks)\b|(सही|ठीक|अच्छा|अच्छे से|बढिया|आराम से) कर रहे (हैं|हो)|(सही|ठीक|अच्छा) कर रही हैं/u

export type Fault = 'empty' | 'long' | 'language' | 'safety_word' | 'claim' | 'number'

/** Why a reply may not be spoken, or null if it may. */
export function faultIn(reply: string, lang: Lang, c: TalkContext): Fault | null {
  const text = reply.trim()
  if (!text) return 'empty'
  if (text.length > LONGEST) return 'long'
  const indic = (text.match(/[\u0900-\u0dff]/gu) ?? []).length, latin = (text.match(/[a-z]/giu) ?? []).length
  if (lang === 'en-IN' ? indic > 0 || languageOf(text) === 'hi-IN' : !/[\u0900-\u097f]/u.test(text) || latin > indic) return 'language'
  // Heard back through the microphone, one of these would halt the session.
  const hit = matchKeyword(text)
  if (hit && isSafetyIntent(hit.intent)) return 'safety_word'
  if (CLAIMS.test(normalise(text))) return 'claim'

  const e = c.exercise
  const written = [e.name, e.instruction, e.warning, e.frequency].filter(Boolean).flatMap((t) => numbersSaid(t!))
  const known = new Set([...written, e.repetitions, e.duration_seconds, e.hold_seconds, e.sets, e.rest_seconds, c.set, c.reps_left, c.seconds_left])
  if (/[^\P{Nd}0-9]/u.test(foldScript(text)) || SCALES.test(normalise(text)) || numbersSaid(text).some((n) => !known.has(n))) return 'number'
  // "Do two more" adds to the plan, unless two really are left.
  if (numbersSaid(text, /^(more|और)$/u).some((n) => n !== c.reps_left && n !== c.seconds_left)) return 'number'
  // "5 sets" is wrong when the sheet says 5 repetitions, even though it has a 5.
  const fits = { repetitions: [e.repetitions, c.reps_left], sets: [e.sets, c.set], hold_seconds: [e.hold_seconds], rest_seconds: [e.rest_seconds, c.seconds_left], duration_seconds: [e.duration_seconds, e.hold_seconds, e.rest_seconds, c.seconds_left] }
  const said = numbersOnSheet(text)
  for (const [field, ok] of Object.entries(fits) as [keyof typeof fits, (number | null)[]][]) for (const n of said[field]) if (!ok.includes(n) && !written.includes(n)) return 'number'
  return null
}

/** Talk in the room is no answer: "the curry came out great". Measured by Ratnesh on 32 answers (all kept) and 18 room sentences (15 left alone), 29 Dec 2026. */
export const FEELS_TO_APP = 0.2
/** Set on samples/conversation.tsv, 28 Dec 2026. Prism gives a question about medicine a low `to_app` but a high `physio`. */
const TO_APP = 0.35, PHYSIO = 0.6
/**
 * Set on 80 made-up sentences, 29 Dec 2026: 29 of 30 about health are over one of the first two limits and 0 of 30 ordinary ones.
 * `elsewhere`: 19 of 20 about cricket, jokes or the weather, and 0 of the other 60. "Hello, how are you?" comes near, so it is high.
 */
const REFER = { physio: 0.45, health: 0.4 }, /** "Can I do it?": 17 of 18 had 0.59 or more, and 18 other questions and commands 0.35 or less. */ ALLOWED = 0.5, ELSEWHERE = { is: 0.9, to_app: 0.5 }
export function meantFor(p: { to_app: number; physio: number; health?: number; allowed?: number; elsewhere?: number; words?: number }, top: Intent, topic?: Classification['topic']): Pick<Classification, 'talk' | 'refer' | 'allowed' | 'elsewhere'> {
  // A health programme on the television is not for us. A question about medicine is, however faintly it was said to the app.
  // "How many sets are there?" is answered from the sheet, word for word, unless they also speak of their health.
  const allowed = (p.allowed ?? 0) >= ALLOWED && p.to_app >= FEELS_TO_APP
  const onSheet = !!topic && (p.health ?? 0) < REFER.health
  const refer = allowed || !onSheet && (p.physio >= REFER.physio || (p.health ?? 0) >= REFER.health) && (p.to_app >= FEELS_TO_APP || p.physio >= PHYSIO)
  const elsewhere = !refer && (p.elsewhere ?? 0) >= ELSEWHERE.is && p.to_app >= ELSEWHERE.to_app
  return { talk: wantsWords(top, p.words) === 'question' || p.to_app >= TO_APP || p.physio >= PHYSIO || refer, refer, ...(allowed && { allowed }), ...(elsewhere && { elsewhere }) }
}

/** Our own sentences come back as runs of words. A sentence that only shares a few words with them, such as "can" and "do", is the user's. */
export function clearlyTheirs(text: string, lately: string[]): boolean {
  const said = lately.map((p) => asHeard(p, text)), ours = new Set(said.flatMap(heardWords))
  const all = heardWords(text).length, rest = heardWords(withoutOurs(text, said))
  return rest.length >= 3 && rest.length / all >= 0.6 && rest.filter((w) => !ours.has(w)).length >= 2
}

/** `otherwise`: what to do if no reply can be spoken after all. */
/** `fixed`: our own sentence, and no model is asked. Health is for the physio, and anything else is not what this app is for. */
export type Decision = { fixed: 'ask_physio' | 'off_topic' } | { intent: Intent } | { talk: true; otherwise: Intent | null } | null

/** They move nothing on, so they need less proof that it was not our own voice. */
const ANSWERS = new Set<Intent>(['question', 'repeat', 'slower', 'louder', 'quieter'])
/**
 * What to do with Prism's reading of a sentence. null: it could not be reached, and then nobody talks,
 * because nobody has checked the sentence for pain. Commands and safety always come before conversation.
 * `maybeOurs`: the router could not rule out our own voice. `theirs`: a voice was heard, and the words are not ours.
 * That is enough to answer a question, but a command needs more, so that the app never obeys itself.
 */
export function choose(c: Pick<Classification, 'intent' | 'talk' | 'refer' | 'allowed' | 'aside' | 'elsewhere'> | null, chatting: boolean, maybeOurs: boolean, word?: Intent, theirs = false, paused = false): Decision {
  const settled = c ? settle(c.intent, maybeOurs && !(theirs && (ANSWERS.has(c.intent) || word === 'stop' || word === 'pause')), word, c.aside, paused) : word === 'stop' && !maybeOurs ? 'stop' : word ? 'pause' : null
  const intent = settled === 'other' ? null : settled
  // "Am I allowed to do this one?" was taken as a wish to skip it. "Can I do the heel slides now?" does want the app to act.
  if (c?.allowed && (!maybeOurs || theirs) && !word && !isSafetyIntent(c.intent) && c.intent !== 'pause' && c.intent !== 'go_to') return { fixed: 'ask_physio' }
  // In every language, and also with conversation off. Pain, commands and halting words have been dealt with above.
  if (c && (!maybeOurs || theirs) && !word && (c.intent === 'question' || c.intent === 'other') && (c.refer || c.elsewhere)) return { fixed: c.refer ? 'ask_physio' : 'off_topic' }
  if (c && chatting && (!maybeOurs || theirs) && c.talk && (c.intent === 'question' || c.intent === 'other')) return { talk: true, otherwise: c.intent === 'question' ? 'question' : intent }
  return intent && { intent }
}

/**
 * "I am good" sounds like being ready, and "a bit tired" like a wish for a break. Asked how it felt, they are only the answer.
 * "It was really hard" also sounds like a possible pain, but `how` comes from a question of its own about pain, so a clear answer to it counts.
 * A reported pain, a serious symptom, ending, a command word or a longer sentence with a question in it is more than an answer. So is being tired and wanting a pause.
 */
export const onlyFeels = (how: Feels, what: Decision, text: string, word?: Intent): boolean => {
  if (!what) return true
  if ('fixed' in what) return false
  if (word) return false
  if ('talk' in what) return what.otherwise !== 'question' || heardWords(text).length <= 6
  return LIKE_FEELING.has(what.intent) || (what.intent === 'pause' && how !== 'tired')
}
const LIKE_FEELING = new Set<Intent>(['resume', 'completed', 'slower', 'question', 'possible_pain', 'repeat'])

/** While paused, "in half an hour" is an answer whatever else is in the sentence. A shorter time is one only for somebody who asked to wait. */
export const breakFor = (intent: Intent | null, minutes: number | null | undefined): number | null =>
  minutes && (intent === 'later' || intent === 'pause' || (minutes >= 5 && (intent === null || intent === 'other'))) ? minutes : null

/** "I need a break of five minutes", in the middle of an exercise. "Wait a moment" is only a pause. */
export const firstBreak = (intent: Intent | null, minutes: number | null | undefined): number | null =>
  minutes && minutes >= 5 && (intent === 'pause' || intent === 'later') ? minutes : null
/** In a timed break the room is full of talk that is not for us. Moving on or ending needs to be said to the app, and nothing else is answered. Pain counts as always. */
export const fromBreak = (what: Decision, c: Pick<Classification, 'probabilities'> | null): Decision => {
  if (!what || !('intent' in what)) return null
  // They have halted already, so a faint guess about talk in the room can wait. A clear one never does.
  if (what.intent === 'possible_pain') return (c?.probabilities.to_app ?? 1) >= THRESHOLDS.to_app ? what : null
  if (what.intent !== 'stop' && isSafetyIntent(what.intent)) return what
  const sure = what.intent === 'stop' || (c?.probabilities.intent ?? 0) >= BREAK.sure
  return LEAVES_BREAK.has(what.intent) && sure && (c?.probabilities.to_app ?? 0) >= BREAK.to_app ? what : null
}
const LEAVES_BREAK = new Set<Intent>(['resume', 'stop', 'next', 'skip', 'skip_set', 'previous', 'go_to'])
/** `sure`: "yes" and "haan, theek hai" come to 0.61 at most as a wish to begin, and seven real ones to 0.76 at least, 29 Dec 2026. */
const BREAK = { sure: 0.7, to_app: 0.1 }
/** "The food is ready in ten minutes" does not start the break again. Asking for more time does. */
export const moreBreak = (intent: Intent | null, minutes: number | null | undefined, c: Pick<Classification, 'probabilities'> | null): number | null =>
  intent === 'later' && minutes && (c?.probabilities.to_app ?? 0) >= BREAK.to_app ? minutes : null

/** The break is over, and they were asked if they want to go on. More time has to be asked for: talk in the room names times too. */
export const nextBreak = (intent: Intent | null, minutes: number | null | undefined): number | null =>
  intent === 'later' || intent === 'pause' ? breakFor(intent, minutes) : null

/** A slow "stop" or "pause" still counts, unless the user has done something newer or everything has halted already. */
export const stillHalts = (then: number, obeyed: number, s: Session): boolean =>
  obeyed <= then && !s.asking_pain && !s.ask && !['pain_stopped', 'completed', 'summary'].includes(s.phase)
/** What was going on when a sentence began, before any word in it halted the session. */
export const spokenAt = (s: Session): { moment: 'offered' | 'moving' | 'waiting' | 'paused' | 'resting'; paused: boolean } =>
  ({ moment: s.offer != null ? 'offered' : ['exercising', 'holding', 'instructing'].includes(s.phase) ? 'moving' : inBreak(s) ? 'resting' : s.phase === 'paused' ? 'paused' : 'waiting', paused: s.phase === 'paused' })
/** What the user was doing when they spoke. `turn` counts everything they have said or tapped. */
export interface Moment { turn: number; index: number; set: number }
/**
 * Counting on does not make an answer late. Something newer that was obeyed, another set or a pain report does.
 * `obeyed` is the turn of the newest thing acted on. Talk in the room comes after a question too, and takes nothing back.
 */
export const stillWanted = (then: Moment, obeyed: number, s: Session): boolean =>
  obeyed <= then.turn && then.index === s.index && then.set === s.set && !s.asking_pain && !s.ask && !['pain_stopped', 'completed', 'summary'].includes(s.phase)
