import { normalise } from './plan.ts'
import { clearlyOn, matchKeyword, onlySkips, onlyYes, painAnswer } from './safety.ts'

// What the app asks before it ends anything, and what the answers mean. The user always has the last word:
// there are at most two questions, and asking to end a second time is never argued with.

/** `feel`: something hurts, so can they go on? `end`: do they want to finish? `reason`: why, for the physio. `later`: how long a break? */
export const ASKS = ['feel', 'end', 'reason', 'later'] as const
export type Ask = (typeof ASKS)[number]
/** Why they finished early, as they told us. */
export type EndReason = 'tired' | 'time' | 'hard'
/** The breaks the app can keep time for, in minutes. */
export const BREAKS = [2, 5, 10, 15, 30, 60] as const
export const nearestBreak = (minutes: number): number => BREAKS.reduce<number>((a, b) => (Math.abs(b - minutes) < Math.abs(a - minutes) ? b : a), BREAKS[0])
/** `stay`: they want a rest first. `no`: they cannot go on, or do not want to finish after all. */
export type AskAnswer = 'go_on' | 'stay' | 'no' | 'skip' | 'end' | EndReason | 'pain'
/** null: that was no answer, so ask again. */
export type AskReply = AskAnswer | 'severe' | null

/** Nothing sets a person who is hurting moving again unless it is clear. For everything else a likely answer is enough. */
const SURE = { go_on: 0.7, answer: 0.5, hurts: 0.35, severe: 0.6, faint_severe: 0.3, carry_on: 0.6, maybe_on: 0.4, reason: 0.75 }

/** How likely each answer is, from the model. `on`: that they want to carry on after all. `why`: the reasons they gave. */
export interface AskOdds { p: Partial<Record<AskAnswer | 'else', number>>; severe: number; on?: number; long?: number; why?: Partial<Record<EndReason | 'pain' | 'none', number>> }
export function askMeant(ask: Ask, { p, severe, on = 0, long = 0, why = {} }: AskOdds): AskReply {
  const at = (k: AskAnswer) => p[k] ?? 0
  if (severe >= SURE.severe) return 'severe'
  if (ask === 'feel') {
    if (severe >= SURE.faint_severe) return 'no'
    if (at('go_on') >= SURE.go_on) return 'go_on'
    const best = (['no', 'skip', 'stay'] as const).reduce((a, b) => (at(b) > at(a) ? b : a))
    return at(best) >= SURE.answer ? best : null
  }
  if (severe >= SURE.faint_severe || at('pain') >= SURE.hurts || (why.pain ?? 0) >= SURE.answer) return 'pain'
  // The app cannot keep time until the evening, so that is really the end of this session.
  if (ask === 'later' && long >= SURE.answer) return 'end'
  if (at('stay') >= SURE.answer || at('skip') >= SURE.answer) return at('stay') > at('skip') ? 'stay' : 'skip'
  if (at('go_on') >= SURE.answer || on >= SURE.carry_on) return 'go_on'
  // It may be a change of mind. Neither end it nor set them moving: wait, and let them say.
  if (on >= SURE.maybe_on) return 'no'
  if (at('end') >= SURE.answer || ask === 'reason') {
    const best = (['tired', 'time', 'hard'] as const).reduce((a, b) => ((why[b] ?? 0) > (why[a] ?? 0) ? b : a))
    // It goes in the report for the physio, so it has to be clear. If not, they are asked, or it is left out.
    return (why[best] ?? 0) >= SURE.reason ? best : 'end'
  }
  return null
}

/** The answer to "how did that feel?". Nothing waits for it, so an unclear one is let go. Pain is taken seriously early. */
export type FeelsReply = 'good' | 'hard' | 'tired' | 'pain' | 'severe' | null
export function feelsMeant({ p, severe }: { p: Partial<Record<'good' | 'hard' | 'tired' | 'pain' | 'else', number>>; severe: number }): FeelsReply {
  if (severe >= SURE.severe) return 'severe'
  if (severe >= SURE.faint_severe || (p.pain ?? 0) >= SURE.hurts) return 'pain'
  const best = (['good', 'hard', 'tired'] as const).reduce((a, b) => ((p[b] ?? 0) > (p[a] ?? 0) ? b : a))
  return (p[best] ?? 0) >= SURE.answer ? best : null
}

/** The same from the words alone, for a plain "yes" and for when the model cannot be reached. */
export function askAnswer(ask: Ask, text: string): AskReply {
  const hit = matchKeyword(text)?.intent, said = painAnswer(text)
  if (hit === 'severe_symptom') return 'severe'
  // "Cannot continue" and "no, it hurts" hold the words for going on too, so nothing else may be left in the sentence.
  if (ask === 'feel' ? clearlyOn(text) : hit === 'resume' && clearlyOn(text, true)) return 'go_on'
  if (hit === 'pain_or_problem') return ask === 'feel' ? 'no' : 'pain'
  if (hit === 'skip' || hit === 'next') return ask === 'reason' ? 'end' : !said || onlySkips(text) ? 'skip' : null
  if (hit === 'stop' || hit === 'pause') return ask === 'feel' ? 'no' : 'end'
  // They have already said yes to finishing, so whatever this was, it is not a reason to hold them.
  if (ask === 'reason') return 'end'
  if (ask === 'later') return null
  if (hit === 'resume') return null
  // A pain word beside a "no" can mean either. The model reads the whole sentence, and without it they are asked again.
  if (ask === 'feel') return said === 'no' && hit !== 'possible_pain' ? 'no' : null
  // "Yes, keep going" is the opposite of a yes to finishing.
  return said === 'yes' ? (onlyYes(text) ? 'end' : null) : said === 'no' ? 'stay' : null
}

/** "10 minutes", from the words alone. null: no number was heard. */
export function minutesIn(text: string): number | null {
  const n = normalise(text).match(/\d+/)?.[0]
  return n ? nearestBreak(Number(n)) : null
}
