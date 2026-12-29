import type { Angle } from './angles.ts'
import type { Step } from './coach.ts'
import { isFormCue, type Cue, type FormCue, type Hold, type View } from './form.ts'
import { nearestBreak, type Ask, type AskAnswer, type EndReason } from './asks.ts'
import { topicOf, type Question, type Topic } from './safety.ts'
import { POINTS } from './teach.ts'
import type { Exercise, Intent, Plan } from './types.ts'

// The session is a state machine. Models may label what was said; only this file
// decides what happens next. No I/O, no clock: time arrives as TICK events.

export type Phase =
  | 'setup' | 'confirming_plan' | 'placing' | 'instructing' | 'ready' | 'exercising' | 'holding'
  | 'resting' | 'paused' | 'pain_stopped' | 'completed' | 'summary'

/** Why the session is paused, for when the user asks. */
export type Reason = 'lost' | 'idle' | 'heard' | 'button' | 'phone' | 'check' | 'question'

/** `praise`: a set has just been finished, and that is said first. */
export type Line = { praise?: true; /** Which of the wordings, so that nobody hears the same one every time. */ way?: number; /** How to go on has been said often enough. The button shows it. */ quiet?: true } & (
  /** `more`: how to do it, or the sheet's warning, comes next, so it is not yet time to start. */
  | { kind: 'instruction'; more?: true; full?: true; /** They asked to see it from here, so that is said first. */ seen?: Angle }
  | { kind: 'angle'; seen: Angle }
  /** Where to put the phone, before an exercise that the camera follows. */
  | { kind: 'place'; view: View }
  /** Movements too small to count. `n`: how the answer changes, from encouraging to offering a rest. */
  | { kind: 'small'; n: 0 | 1 | 2 }
  /** Out of the hold before the time was up, and back in it. */
  | { kind: 'hold_left' | 'hold_back' }
  /** In a hold, but out of the picture. `lost`: the session waits until they can be seen again. */
  | { kind: 'unseen'; lost?: true }
  /** The camera is on, and nobody is moving yet. */
  | { kind: 'waiting' }
  /** Nobody can be seen, so the app keeps the time and says so. */
  | { kind: 'guided'; /** The camera is on, and cannot check this exercise. */ mirror?: true }
  /** One point about how to do the movement. `more`: another point or the warning comes next. */
  | { kind: 'form'; n: number; more?: true }
  /** The movement in a sentence or two, which is all that is said the first time. */
  | { kind: 'brief'; more?: true }
  /** `go`: the user has already said start. */
  | { kind: 'warning'; go?: true }
  | { kind: 'count'; n: number }
  /** The camera has just seen repetition n. */
  | { kind: 'tally'; n: number }
  | { kind: 'hold' }
  | { kind: 'release' }
  /** `watched`: the camera counts, so nobody has to say done. */
  /** `set`: a later set, so only which one and how many. */
  | { kind: 'do_reps'; set?: number; watched?: true; /** How many of them are still to be done. */ left?: number }
  | { kind: 'timed_start' }
  | { kind: 'open_start' }
  | { kind: 'rest_timed' }
  | { kind: 'rest_open' }
  | { kind: 'paused' }
  | { kind: 'ask_pain' }
  /** Asked before anything ends: see asks.ts. */
  | { kind: Ask }
  /** They asked for a pause: what would they like? */
  | { kind: 'choices' }
  | { kind: 'break'; minutes: number }
  | { kind: 'break_over' }
  | { kind: 'cannot_answer' }
  /** Answers read from the confirmed plan and the count so far. */
  | { kind: 'side' }
  | { kind: 'left'; n: number; unit: 'reps' | 'seconds' | 'sheet_reps'; set: number }
  | { kind: 'not_on_sheet'; topic: Topic }
  /** null: this is the last exercise. */
  | { kind: 'upcoming'; next: Exercise | null }
  | { kind: 'why'; reason: Reason | 'rest' | 'ready' | 'going' }
  /** Written by the conversation model, and checked in reply.ts. `go`: this has paused the session, so say how to carry on. */
  | { kind: 'reply'; text: string; go?: true }
  /** Short answers to "slower" and "louder". */
  | { kind: 'slower' | 'own_pace' | 'volume'; go?: true }
  /** What the camera seems to see. */
  /** `step`: the few words said while moving, see coach.ts. Without it, the whole sentence. */
  | { kind: 'cue'; cue: Cue; step?: Step }
  /** `why`: the user asked why we stopped. */
  | { kind: 'pain' | 'severe'; why?: true }
  /** Which exercise do you mean? */
  | { kind: 'which' }
  /** The last exercise is over, but this one was left out. */
  | { kind: 'offer'; next: Exercise }
  | { kind: 'finished' }
  | { kind: 'ended' }
  /** The app asks how they are, or how the last set felt. Nothing waits for an answer. */
  | { kind: 'hello' | 'how' }
  /** What it says to the answer. */
  | { kind: Feels }
  /** Meant for the app, but not understood. */
  | { kind: 'unclear' }
  /** How to start, once more, after a long silence. */
  | { kind: 'call' }
  /** About their health: the physio answers that. `go`: this has paused the session. */
  | { kind: 'ask_physio' | 'off_topic'; go?: true }
  /** After a pause, instead of explaining everything again. */
  | { kind: 'resumed' }
)
export type Feels = 'good' | 'hard' | 'tired'

export type Outcome = 'not_started' | 'started' | 'completed' | 'skipped' | 'stopped_pain' | 'stopped_user'

export interface Progress {
  outcome: Outcome
  sets_done: number
  /** Repetitions done in the set that was not finished. */
  partial_reps: number
  /** The user told us they finished; the app did not count it. */
  self_reported: boolean
  /** What was done before the user came back to this exercise. */
  earlier?: Progress
}

export interface LogEntry {
  at: number
  type: 'start' | 'exercise' | 'set_done' | 'pause' | 'resume' | 'skip' | 'asked_pain' | 'pain' | 'severe' | 'stop' | 'done' | 'unanswered' | 'camera_rep' | 'camera_small' | 'hold_short' | 'hold_unseen' | 'cue'
  exercise_id: string | null
  set: number
  rep: number
  via: Via
  /** The matched keyword only. Full transcripts are not kept. */
  phrase?: string
  cue?: FormCue
  /** For a hold that was shorter than the sheet's, or not seen: how long it was held. */
  held_ms?: number
}
export type Via = 'voice' | 'touch' | 'model' | 'app'

export interface Session {
  phase: Phase
  exercises: Exercise[]
  index: number
  set: number
  rep: number
  cue: 'move' | 'return'
  /** null means the user sets the pace and tells us when they are done. */
  remaining_ms: number | null
  resume_to: Phase | null
  asking_pain: boolean
  /** A question that has to be answered, or passed over with a button, before anything else happens. */
  ask?: Ask | null
  /** Why the user finished early, if they said. */
  ended_for?: EndReason
  /** Something hurts, and they have not yet said that they can go on. Nothing in this exercise starts before that. */
  hurting?: boolean
  /** When to remind them that the break is over, and how often that has been said. */
  break_until?: number | null
  reminded?: number
  /** They have heard the choices of a pause to the end, and finishing was one of them. */
  told_choices?: boolean
  paused_for: Reason | null
  /** Exercises whose warning has been spoken. Once is enough. */
  warned: string[]
  /** After the last exercise: the place of one that was left out, while we ask about it. */
  offer?: number | null
  /** Each one is asked about once. */
  offered?: string[]
  /** Exercises whose movement we can teach: the ones shown with a figure. */
  teach: string[]
  pace: number
  /** How often "say start" has been spoken. After a few times the button on the screen is enough. */
  hints?: number
  /** Exercises about which "how did that feel?" has been asked, and the ones where they were told to begin when they like. */
  felt?: string[]
  nudged?: string[]
  greeted?: boolean
  /** How long it has been quiet while the user is waited for, and where they have been called already. */
  quiet_ms?: number
  called?: string
  /** When a rest was last offered while they moved. A plain "yes" soon after is a yes to that. */
  rest_offered?: number
  /** The exercise whose name and amounts have just been said in full. */
  named?: string
  /** The exercise whose instruction, with its amounts, has been spoken to its end. */
  heard?: string
  /** How the sets of an exercise are counted, once that has been said. It is said again only when it changes. */
  told_how?: string
  /** The way they were last told: true when the camera counts. */
  told_mode?: boolean
  said_unclear?: boolean
  /** How often they have heard that the app only helps with the exercises. After that it stays quiet. */
  off_topic?: number
  /** Repetitions the camera has counted since this set was started. */
  seen: number
  /** The camera is on and can follow this exercise. Then only what the user does is counted, and time counts nothing. */
  watching: boolean
  /** The camera is on, but only as a mirror: it cannot check this exercise. */
  mirror: boolean
  /** Small attempts in a row, since the last repetition. */
  small: number
  /** How many of the answers to them have been spoken in this set. Each is said once. */
  small_said: number
  /** How long nothing has been seen to happen in a set that the camera follows. */
  idle_ms: number
  /** How often an open question has been said again because of what was heard, and when last. */
  again?: { n: number; at: number } | null
  /** In a hold: whether they are still in the position. While they are not, its time stands still. */
  hold: 'in' | 'left'
  left_ms: number
  /** Out of the picture now, in or after a hold. */
  lost: boolean
  /** Part of this hold was not seen. */
  unseen: boolean
  /** What has been said about this hold. The screen goes on showing it, but nobody is told the same thing over and over. */
  hold_said: string[]
  progress: Record<string, Progress>
  log: LogEntry[]
  /** seq changes whenever there is something new to say; line null means silence. */
  seq: number
  line: Line | null
}

export type SessionEvent =
  /** `greet`: somebody can answer by voice, so ask first how they are. */
  | { type: 'START'; greet?: boolean }
  /** `unseen`: the camera does not see enough, so standing still means nothing. */
  | { type: 'TICK'; ms: number; unseen?: boolean; /** Somebody is speaking, or an answer is being looked up. */ busy?: boolean }
  | { type: 'SPEECH_DONE'; seq: number }
  | { type: 'INTENT'; intent: Intent; via: Via; phrase?: string }
  | { type: 'PAIN_ANSWER'; pain: boolean; via: Via }
  | { type: 'ANSWER'; to: Ask; answer: AskAnswer; via: Via }
  | { type: 'BREAK'; minutes: number; via: Via }
  /** Ends without asking, from a page where that has just been asked. */
  | { type: 'END' }
  | { type: 'GO_TO'; index: number; via: Via }
  /** A quiet moment, and somebody who can answer by voice. The engine decides whether to ask how it is going. */
  | { type: 'CHECK_IN' }
  | { type: 'FEELS'; how: Feels }
  | { type: 'UNCLEAR' }
  /** The figure has been turned because they asked. `lost`: they also did not understand, so it is explained again. */
  | { type: 'ANGLE'; seen: Angle; lost?: boolean }
  /** `refer`: only the physio can answer, so it goes in the summary. */
  | { type: 'REPLY'; text: string; refer: boolean }
  /** A question that is answered with a sentence of our own. */
  | { type: 'FIXED'; kind: 'ask_physio' | 'off_topic' }
  /** `quiet`: a sentence is being spoken. It is counted, and the number is only shown. */
  | { type: 'CAMERA_REP'; quiet?: boolean }
  /** `aloud`: it was clear enough to speak about, and nobody is speaking. */
  | { type: 'CAMERA_SMALL'; aloud: boolean; /** The coach has said that smaller is fine, so nobody is asked for more. */ fine?: boolean; /** It has offered a rest already. */ rested?: boolean }
  /** The user has reached the position to hold. */
  /** `ago`: how long they had been there by then. */
  | { type: 'CAMERA_REACHED'; ago?: number }
  | ({ type: 'CAMERA_HOLD' } & Hold)
  | { type: 'CAMERA_FOLLOWS'; on: boolean }
  | { type: 'CAMERA_MIRROR'; on: boolean }
  /** The camera needs another place for this exercise. PLACED: it sees enough, or the user does not want to wait. */
  | { type: 'PLACE'; view: View }
  | { type: 'PLACED' }
  /** Without `step` it is the whole sentence: before the start, or, only when asked for with `between`, in the rest. */
  | { type: 'CAMERA_CUE'; cue: Cue; step?: Step; between?: true }
  | { type: 'FINISH' }

/** The app's own gap for moving into and out of a held position. Not from the sheet, and shown as such. */
export const MOVE_MS = 3000
/** When somebody whom the camera follows does not move: say that there is no hurry, once for each exercise, and then pause. */
export const NUDGE_MS = 8000
export const GIVE_UP_MS = 60_000
/**
 * Small attempts in a row before each answer: a little more, smaller is fine, a rest. A single one is only shown,
 * because somebody sitting still can drift that far now and then. In a row means within this time of each other.
 */
export const SMALL_AT = [2, 4, 6]
export const SMALL_ROW_MS = 20_000
/** How long somebody has to go back into a hold. After that it is over, and not counted as a whole one. */
export const RETURN_MS = 4000
/** After a whole hold: out of the position for this long is back, if the camera could not follow the way. */
const BACK_MS = 1500
/** Left the hold, and then the picture: wait this long before asking them back. */
export const LOST_MS = 10_000
/** The least rest that has to be left for a whole sentence about form. */
export const BETWEEN_MS = 8000
/** If the voice never finishes a sentence, the exercise must still go on. */
const VOICE_MS = 9000
/** Nobody answers. Someone who hurts may need help, so say what to do. Someone who has already said yes to finishing is let go. */
export const NO_ANSWER_MS = { feel: 60_000, reason: 25_000 }
/** The time of a break is running. Once it is over the app has asked something, and it is a pause like any other. */
const running = (s: Session): boolean => !!s.break_until && !s.reminded
export const inBreak = (s: Session): boolean => s.phase === 'paused' && !s.ask && !s.asking_pain && running(s)
/** They have just been asked if they want to go on. */
export const breakOver = (s: Session): boolean => s.phase === 'paused' && !s.ask && !s.asking_pain && s.line?.kind === 'break_over'
/** People rest, and others talk. Only going on, ending, skipping, a longer break or pain is answered then. */
const NOT_IN_BREAK = new Set<Intent>(['pause', 'repeat', 'question', 'slower', 'louder', 'quieter', 'later', 'completed', 'report', 'other'])
const CHATTER = new Set<SessionEvent['type']>(['UNCLEAR', 'REPLY', 'FIXED', 'FEELS', 'ANGLE'])
/** What was only overheard in a break. A tap always counts. */
const overheard = (s: Session, ev: SessionEvent): boolean => {
  if (ev.type === 'INTENT' && ev.via !== 'touch' && ev.intent === 'repeat' && running(s) && (s.ask || s.asking_pain)) return true
  return inBreak(s) && (CHATTER.has(ev.type) || (ev.type === 'INTENT' && ev.via !== 'touch' && NOT_IN_BREAK.has(ev.intent)))
}
/** After a break they are reminded once more. */
const REMIND = { again_ms: 60_000, times: 2 }
/** An open question is said again this often at once, and after that only now and then. */
const AGAIN = { times: 2, apart_ms: 20_000 }
const SLOWEST = 2.5

/** The start of every hold. */
const HELD = { hold: 'in' as const, left_ms: 0, lost: false, unseen: false, hold_said: [] as string[] }
const freshProgress = (): Progress => ({ outcome: 'not_started', sets_done: 0, partial_reps: 0, self_reported: false })

/** Going back to hear an exercise again must not erase what was already done. */
function furthest(p: Progress): Progress {
  const { earlier, ...now } = p
  if (!earlier) return now
  const further = earlier.sets_done > now.sets_done || (earlier.sets_done === now.sets_done && earlier.partial_reps > now.partial_reps)
  return further ? earlier : now
}

export function createSession(plan: Plan, teach: string[] = []): Session {
  if (plan.confirmed_at === null) throw new Error('The plan must be confirmed before a session can start.')
  const exercises = plan.exercises.filter((e) => !e.excluded)
  if (!exercises.length || exercises.some((e) => e.needs_confirmation)) throw new Error('The plan still has details to check.')
  return {
    phase: 'ready', exercises, index: 0, set: 1, rep: 1, cue: 'move', remaining_ms: null, resume_to: null,
    asking_pain: false, paused_for: null, warned: [], teach, pace: 1, seen: 0, watching: false, mirror: false, small: 0, small_said: 0, idle_ms: 0, ...HELD, progress: Object.fromEntries(exercises.map((e) => [e.id, freshProgress()])),
    log: [], seq: 0, line: null,
  }
}

/** A session that was cut off, by a reload for example, is taken up again as a pause. */
export const suspend = (s: Session): Session => {
  // One that was kept by an older version of the app may lack what has come since.
  const whole: Session = { ...({ ...HELD, small: 0, small_said: 0, watching: false, mirror: false, idle_ms: 0 } satisfies Partial<Session>), ...s }
  return ACTIVE.has(s.phase) ? { ...whole, phase: 'paused', resume_to: s.phase, paused_for: 'button', line: null } : whole
}

export const current = (s: Session): Exercise => s.exercises[s.index]!
const ACTIVE = new Set<Phase>(['placing', 'instructing', 'ready', 'exercising', 'holding', 'resting'])
export const isActive = (s: Session) => ACTIVE.has(s.phase)

/** The best that was done with an exercise, over every try. */
const doneWith = (s: Session, i: number): Outcome => furthest(s.progress[s.exercises[i]!.id]!).outcome
/** What comes after this one. What is already finished is not done again. null: this is the last. */
export function nextUp(s: Session): number | null {
  const i = s.exercises.findIndex((_, n) => n > s.index && doneWith(s, n) !== 'completed' && doneWith(s, n) !== 'skipped')
  return i < 0 ? null : i
}
export type State = 'now' | 'done' | 'left_out' | 'later'
/** The list as the user knows it, so that "the one I skipped" can be found. */
export const stateOf = (s: Session, i: number): State =>
  i === s.index && s.offer == null ? 'now' : doneWith(s, i) === 'completed' ? 'done' : doneWith(s, i) === 'not_started' && i > s.index ? 'later' : 'left_out'

const guided = (s: Session): Line => ({ kind: 'guided', ...(s.mirror && { mirror: true as const }) })
/** Something has hurt in this session, so nobody is encouraged to do more. */
export const hasHurt = (s: Session): boolean => s.log.some((l) => l.type === 'pain')
/** How long a "yes" still answers the offer of a rest. */
export const OFFER_MS = 12_000
export const restOffered = (s: Session, now: number): boolean => s.phase === 'exercising' && !s.asking_pain && !s.ask && s.rest_offered !== undefined && now - s.rest_offered <= OFFER_MS
const hurtIn = (s: Session, id: string): boolean => s.log.some((l) => l.type === 'pain' && l.exercise_id === id)
/** It hurt in this exercise, and they have not said since then that they can go on with it. */
const unsettled = (s: Session): boolean => {
  const last = (type: LogEntry['type']) => s.log.findLastIndex((l) => l.type === type && l.exercise_id === current(s).id)
  return last('pain') > last('resume')
}

/** These end by telling the user to say start. */
const HINTS = new Set<Line['kind']>(['instruction', 'brief', 'form', 'warning', 'upcoming', 'why', 'side', 'left', 'not_on_sheet', 'cannot_answer', 'rest_open', 'slower', 'own_pace', 'volume', 'reply', 'ask_physio', 'off_topic'])
const ONLY_WITH_GO = new Set<Line['kind']>(['slower', 'own_pace', 'volume', 'reply', 'ask_physio', 'off_topic'])
const hinting = (l: Line) => HINTS.has(l.kind) && !('more' in l && l.more) && (ONLY_WITH_GO.has(l.kind) ? 'go' in l && !!l.go : l.kind !== 'warning' || !l.go)
export const OFF_TOPIC_TIMES = 2
/** How often it is said how to go on. */
export const HINT_TIMES = 2
/** Nothing is said and nothing happens: say once more how to start. */
export const CALL_MS = 15_000
/** How long an answer to "how are you feeling?" is waited for, before the first exercise is explained. */
export const HELLO_MS = 5000
/** Wordings that take turns. */
export const WAYS = 3
/** Which wording it is the turn of. It changes with every finished set, and praise is for the one just finished. */
const turnOf = (s: Session, praise = false) => { const n = Object.values(s.progress).reduce((n, p) => n + p.sets_done, 0); return Math.max(0, praise ? n - 1 : n) % WAYS }
const cheers = (s: Session, l: Line) => {
  if (l.praise || l.kind === 'waiting') return true
  const all = current(s).repetitions ?? 0, left = l.kind === 'count' ? all - l.n + 1 : l.kind === 'tally' ? all - l.n : 0
  return left === 1 || (left > 0 && left === Math.floor(all / 2))
}
const say = (x: Session, line: Line | null): Session => {
  const s: Session = { ...x, quiet_ms: 0 }
  if (!line) return { ...s, line, seq: s.seq + 1 }
  // In a pause it is always said how to go on. Somebody away from the phone has nothing else to go by.
  const hints = s.hints ?? 0, hint = hinting(line), asked = 'full' in line && line.full, way = turnOf(s, !!line.praise)
  return { ...s, seq: s.seq + 1, ...(hint && { hints: hints + 1 }), line: { ...line, ...(hint && !asked && hints >= HINT_TIMES && s.phase !== 'paused' && { quiet: true as const }), ...(way && cheers(s, line) && { way }) } }
}
const patch = (s: Session, p: Partial<Progress>): Session => {
  const id = current(s).id
  return { ...s, progress: { ...s.progress, [id]: { ...s.progress[id]!, ...p } } }
}

/** Whether something about form may be said now. A hold is never made longer, so near its end there is no time left to speak. */
export const mayAdvise = (s: Session) => s.phase === 'exercising' || (s.phase === 'holding' && (s.remaining_ms ?? 0) >= MOVE_MS && s.hold === 'in' && !s.lost)

const FEELS = new Set<Line['kind']>(['good', 'hard', 'tired', 'off_topic', 'ask_physio'])
/** The first question and its answer come before anything is explained. */
export const greeting = (s: Session) => s.phase === 'instructing' && !!s.line && (s.line.kind === 'hello' || FEELS.has(s.line.kind))
/** "How did that feel?" is still open. */
export const asksHow = (s: Session) => (s.line?.kind === 'hello' && s.phase === 'instructing') || (s.line?.kind === 'how' && s.phase === 'resting')

/** Everything has been said, and only their "start" is missing. A plain yes is one. */
/** After "if you want a longer rest, just tell me", or an answer of the model, a yes may mean something else. */
const OTHER_YES = new Set<Line['kind']>(['tired', 'hard', 'reply'])
export const awaitsStart = (s: Session): boolean => !(s.line && OTHER_YES.has(s.line.kind)) && (s.phase === 'ready' || (s.phase === 'resting' && s.remaining_ms === null && !asksHow(s)))

export function reduce(s: Session, ev: SessionEvent, at: number): Session {
  if (overheard(s, ev)) return s
  const log = (x: Session, type: LogEntry['type'], via: Via, phrase?: string): Session => ({
    ...x,
    log: [...x.log, { at, type, exercise_id: x.exercises[x.index]?.id ?? null, set: x.set, rep: x.rep, via, ...(phrase && { phrase }) }],
  })

  const toWarn = (x: Session): boolean => !!current(x).precautions_text?.trim() && !x.warned.includes(current(x).id)
  const warned = (x: Session): Session => (toWarn(x) ? { ...x, warned: [...x.warned, current(x).id] } : x)

  const teaches = (x: Session): boolean => x.teach.includes(current(x).id)
  const instruct = (x: Session, full = false): Session =>
    say({ ...patch(x, { outcome: 'started', partial_reps: 0 }), hurting: false, break_until: null, phase: 'instructing', rep: 1, seen: 0, cue: 'move', remaining_ms: null, resume_to: null, asking_pain: false, ask: null, offer: null }, { kind: 'instruction', ...((toWarn(x) || teaches(x)) && { more: true as const }), ...(full && teaches(x) && { full: true as const }) })

  /** The phone has been placed. What was said before that is not said again. */
  const explain = (x: Session): Session => {
    const n = instruct(x)
    return x.named === current(x).id && teaches(x) ? { ...n, line: { kind: 'brief', ...(toWarn(x) && { more: true as const }) } } : n
  }

  const goTo = (x: Session, index: number, praise = false): Session => {
    let n: Session = { ...x, index: Math.max(0, index), set: 1, rep: 1 }
    const before = n.progress[current(n).id]!
    n = patch(n, { ...freshProgress(), ...(before.outcome !== 'not_started' && { earlier: furthest(before) }) })
    // However they come back to an exercise that hurt, how it feels is asked before it starts.
    if (unsettled(n)) return asks({ ...log(n, 'exercise', 'app'), phase: 'instructing', hurting: true, offer: null }, 'feel')
    const next = instruct(log(n, 'exercise', 'app'))
    return praise ? { ...next, line: { ...next.line!, praise } } : next
  }

  const finish = (x: Session, kind: 'finished' | 'ended', praise = false): Session =>
    say(log({ ...x, phase: 'completed', remaining_ms: null, asking_pain: false, ask: null, offer: null, hurting: false, break_until: null }, 'done', 'app'), { kind, ...(praise && { praise }) })

  /** Asks once about each exercise left out before the one just now, but never about one that hurt. When there is none, it is over. */
  const offerOr = (x: Session, end: 'finished' | 'ended', praise = false): Session => {
    const left = x.exercises.findIndex((e, i) => i !== x.index && doneWith(x, i) !== 'completed' && !x.offered?.includes(e.id) && !hurtIn(x, e.id))
    if (left < 0) return finish(x, end, praise)
    const e = x.exercises[left]!
    return say({ ...x, phase: 'paused', paused_for: 'question', resume_to: null, remaining_ms: null, ask: null, hurting: false, break_until: null, offer: left, offered: [...(x.offered ?? []), e.id] }, { kind: 'offer', next: e, ...(praise && { praise }) })
  }
  /** On to what is not finished yet. */
  const onward = (x: Session, praise = false): Session => {
    const next = nextUp(x)
    return next === null ? offerOr(x, 'finished', praise) : goTo(x, next, praise)
  }

  const beginSet = (x: Session): Session => {
    const e = current(x)
    const base: Session = { ...x, phase: 'exercising', rep: 1, seen: 0, small: 0, small_said: 0, idle_ms: 0, ...HELD, cue: 'move', remaining_ms: null, resume_to: null }
    if (e.duration_seconds) return say({ ...base, remaining_ms: e.duration_seconds * 1000 }, { kind: 'timed_start' })
    // Said once for each exercise, and before anything is timed.
    if (e.repetitions && e.hold_seconds) return x.watching || x.set > 1 ? beginRep(base, 1) : say(base, guided(x))
    const how = `${e.id}:${x.watching}`
    // The camera counts this one like the last, and the amounts have just been heard to the end. Without the camera they
    // are always told to say when they have finished.
    if (e.repetitions && x.set === 1 && x.watching && x.told_mode && x.heard === e.id) return say({ ...base, told_how: how }, { kind: 'timed_start' })
    if (e.repetitions) return say({ ...base, told_how: how, told_mode: x.watching }, { kind: 'do_reps', ...(x.set > 1 && x.told_how === how && { set: x.set }), ...(x.watching && { watched: true as const }) })
    if (e.hold_seconds && x.watching) return say(base, { kind: 'timed_start' })
    if (e.hold_seconds) return say({ ...base, phase: 'holding', remaining_ms: e.hold_seconds * 1000 }, { kind: 'hold' })
    return say(base, { kind: 'open_start' })
  }
  const beginRep = (x: Session, rep: number): Session =>
    say({ ...x, phase: 'exercising', rep, cue: 'move', ...HELD, idle_ms: 0, remaining_ms: x.watching ? null : MOVE_MS * x.pace }, { kind: 'count', n: rep })

  const endSet = (x: Session, selfReported: boolean, short = false): Session => {
    const e = current(x)
    const p = x.progress[e.id]!
    let n = patch(x, { sets_done: p.sets_done + 1, partial_reps: 0, self_reported: p.self_reported || selfReported })
    n = log(n, 'set_done', selfReported ? 'voice' : 'app')
    // Not after hardly any of it, when somebody just wants to move on.
    const praise = !short && !(selfReported && x.watching && e.repetitions && Math.max(x.seen, x.rep - 1) < e.repetitions / 2)
    if (x.set >= (e.sets ?? 1)) return onward(patch(n, { outcome: p.sets_done + 1 >= (e.sets ?? 1) ? 'completed' : 'started' }), praise)
    n = { ...n, phase: 'resting', set: x.set + 1, rep: 1, remaining_ms: e.rest_seconds ? e.rest_seconds * 1000 : null }
    return say(n, { kind: e.rest_seconds ? 'rest_timed' : 'rest_open', ...(praise && { praise: true as const }) })
  }

  const timeUp = (x: Session): Session => {
    const e = current(x)
    if (x.phase === 'resting') return beginSet(x)
    if (x.phase === 'holding') {
      if (x.unseen) x = note(x, 'hold_unseen', e.hold_seconds! * 1000)
      if (!e.repetitions) return endSet(x.watching && !x.unseen ? log({ ...x, seen: x.seen + 1 }, 'camera_rep', 'app') : x, false)
      return say({ ...x, phase: 'exercising', cue: 'return', idle_ms: 0, remaining_ms: x.watching && !x.lost ? null : MOVE_MS * x.pace }, { kind: 'release' })
    }
    if (e.duration_seconds) return endSet(x, false)
    return x.cue === 'move' ? holdNow(x) : x.lost ? holdDone(x) : repDone(x)
  }
  const holdNow = (x: Session, ago = 0): Session => say({ ...x, ...HELD, phase: 'holding', remaining_ms: Math.max(0, current(x).hold_seconds! * 1000 - ago) }, { kind: 'hold' })
  /** `short`: they left the hold and did not go back. It uses up one repetition of the sheet, and is written down as what it was. */
  const repDone = (x: Session, short = false): Session => {
    const n = patch(x, { partial_reps: x.rep })
    if (x.rep >= current(x).repetitions!) return endSet(n, false, short)
    // Nobody is taken through repetitions that cannot be seen.
    return x.watching && x.lost ? askBack({ ...n, rep: x.rep + 1 }) : beginRep(n, x.rep + 1)
  }
  /** Without the camera the clock leads. */
  const onClock = (x: Session): Session => (current(x).repetitions ? beginRep(x, x.rep) : holdNow(x))
  const askBack = (x: Session): Session => pause({ ...x, phase: 'exercising', cue: 'move', remaining_ms: null, ...HELD }, { kind: 'unseen', lost: true }, 'lost')
  /** Back after the whole time. One that was not seen all through is not claimed to be. */
  const holdDone = (x: Session): Session => repDone(x.unseen ? { ...x, small: 0 } : log({ ...x, seen: x.seen + 1, small: 0 }, 'camera_rep', 'app'))
  const heldFor = (x: Session) => current(x).hold_seconds! * 1000 - (x.remaining_ms ?? 0)
  const note = (x: Session, type: 'hold_short' | 'hold_unseen', held_ms: number): Session => ({ ...x, log: [...x.log, { ...log(x, type, 'app').log.at(-1)!, held_ms: Math.round(held_ms) }] })
  const once = (x: Session, kind: 'unseen' | 'hold_left' | 'hold_back'): Session => (x.hold_said.includes(kind) ? x : say({ ...x, hold_said: [...x.hold_said, kind] }, { kind }))
  const holdOver = (x: Session): Session => {
    const n = note(x, 'hold_short', heldFor(x))
    return current(x).repetitions ? repDone(n, true) : endSet(n, false, true)
  }

  /** A question in the middle of a break does not take the break away. */
  const keeps = (x: Session, line: Line) => running(x) && at < x.break_until! && ['ask_pain', 'end', 'paused', 'choices'].includes(line.kind)
  const pause = (x: Session, line: Line, reason: Reason, asking = false): Session =>
    say({ ...x, phase: 'paused', paused_for: asking || x.phase !== 'paused' ? reason : x.paused_for, resume_to: x.phase === 'paused' ? x.resume_to : x.phase, asking_pain: asking, ask: null, again: null, break_until: keeps(x, line) ? x.break_until : null, told_choices: false }, line)

  /** The open question once more. Talk in the room is no answer either, and must not make it repeat itself without end. */
  const askAgain = (x: Session, line: Line, via: Via): Session => {
    const { n, at: last } = x.again ?? { n: 0, at }
    return via !== 'touch' && n >= AGAIN.times && at - last < AGAIN.apart_ms ? x : say({ ...x, again: { n: n + 1, at } }, line)
  }
  /** `noted`: the report already has this pain. */
  const painStop = (x: Session, severe: boolean, via: Via, phrase?: string, noted = false): Session => {
    const y = patch(x, { outcome: 'stopped_pain' }), n = noted ? y : log(y, severe ? 'severe' : 'pain', via, phrase)
    return say({ ...n, phase: 'pain_stopped', remaining_ms: null, resume_to: null, asking_pain: false, ask: null, hurting: false, break_until: null }, { kind: severe ? 'severe' : 'pain' })
  }
  const asks = (x: Session, ask: Ask): Session => ({ ...pause(x, { kind: ask }, ask === 'feel' ? 'check' : 'question'), ask, idle_ms: 0 })
  /** Everything halts, and they say if they can go on. The second time in one exercise it is over, without a question. */
  const hurts = (x: Session, via: Via, phrase?: string): Session =>
    x.offer != null || hurtIn(x, current(x).id) ? painStop(x, false, via, phrase) : asks({ ...log(x, 'pain', via, phrase), hurting: true }, 'feel')
  const endFor = (x: Session, why?: EndReason): Session => {
    const n = patch(x, { outcome: 'stopped_user' })
    return say({ ...n, phase: 'completed', remaining_ms: null, asking_pain: false, ask: null, offer: null, hurting: false, break_until: null, ...(why && { ended_for: why }) }, { kind: 'ended' })
  }

  const resume = (x: Session, via: Via): Session => {
    const n = log({ ...x, asking_pain: false, ask: null, hurting: false, break_until: null, paused_for: null }, 'resume', via)
    switch (x.resume_to) {
      case 'resting':
        return x.remaining_ms === null ? beginSet(n) : { ...say(n, null), phase: 'resting', resume_to: null }
      case 'exercising':
      case 'holding': {
        const e = current(x)
        // A broken hold is not counted. That repetition starts again.
        if (e.repetitions && e.hold_seconds && !e.duration_seconds) return beginRep({ ...n, resume_to: null }, x.rep)
        if (e.duration_seconds) return { ...say(n, null), phase: 'exercising', resume_to: null }
        // What the camera has counted stands, and nothing is explained again.
        return e.repetitions && x.resume_to === 'exercising' ? say({ ...n, phase: 'exercising', resume_to: null, idle_ms: 0 }, { kind: 'resumed' }) : beginSet(n)
      }
      // All of it had been said, and now they have said start.
      case 'ready':
        return beginSet(n)
      // Their question came in the middle of the explanation, and "say start to go on" was the answer to it.
      case 'instructing':
        return x.paused_for === 'question' && !s.ask && x.named === current(x).id ? startNow({ ...n, phase: 'instructing', resume_to: null }) : instruct(n)
      default:
        return instruct(n)
    }
  }
  /** Starting early must not skip the warning. Saying it again, while the warning is being read, does. */
  const startNow = (x: Session): Session => (x.line?.kind !== 'warning' && toWarn(x) ? say(x, { kind: 'warning', go: true }) : beginSet(warned(x)))

  /** A few words that need no pause, unless they would cut the instruction short. */
  const aside = (x: Session, kind: 'slower' | 'own_pace' | 'volume'): Session =>
    x.phase === 'instructing' || x.phase === 'placing' ? pause(x, { kind, go: true }, 'question') : say(x, { kind })

  const answer = (x: Session, topic: Question | null): Line => {
    const e = current(x)
    if (!topic) return { kind: 'cannot_answer' }
    if (topic === 'upcoming') return { kind: 'upcoming', next: x.exercises[nextUp(x) ?? -1] ?? null }
    if (topic === 'why') return { kind: 'why', reason: x.phase === 'paused' ? x.paused_for ?? 'heard' : x.phase === 'resting' ? 'rest' : x.phase === 'ready' ? 'ready' : 'going' }
    if (topic === 'side') return e.side ? { kind: 'side' } : { kind: 'not_on_sheet', topic }
    const doing = x.phase === 'paused' ? x.resume_to : x.phase
    const working = doing === 'exercising' || doing === 'holding'
    const seconds = e.duration_seconds ?? (e.repetitions ? null : e.hold_seconds)
    if (seconds) return { kind: 'left', unit: 'seconds', set: x.set, n: working && x.remaining_ms !== null ? Math.ceil(x.remaining_ms / 1000) : seconds }
    if (!e.repetitions) return { kind: 'not_on_sheet', topic }
    // Without a hold the user sets the pace, so the app does not know how many are done.
    return e.hold_seconds ? { kind: 'left', unit: 'reps', set: x.set, n: e.repetitions - x.rep + 1 } : { kind: 'left', unit: 'sheet_reps', set: x.set, n: e.repetitions }
  }

  /** The app says when to hold and when to come back. */
  const holds = (x: Session) => !!current(x).hold_seconds && !current(x).duration_seconds
  const paced = (x: Session) => !!current(x).repetitions && !!current(x).hold_seconds && !current(x).duration_seconds

  switch (ev.type) {
    case 'START':
      if (s.seq > 0) return s
      return ev.greet ? say({ ...goTo(log(s, 'start', 'touch'), 0), greeted: true }, { kind: 'hello' }) : goTo(log(s, 'start', 'touch'), 0)

    case 'TICK': {
      if (s.phase === 'paused' && s.break_until && at >= s.break_until) {
        // Nobody has answered whether it hurts. That comes first, and is asked aloud once more.
        if (s.asking_pain) return say({ ...s, break_until: null }, { kind: 'ask_pain' })
        if (s.hurting) return asks(s, 'feel')
        const reminded = (s.reminded ?? 0) + 1
        return say({ ...s, ask: null, reminded, break_until: reminded < REMIND.times ? at + REMIND.again_ms : null }, { kind: 'break_over' })
      }
      // Asked how long to rest after pain, silence means the same as silence about the pain.
      const open = s.ask === 'later' && s.hurting ? 'feel' : s.ask
      if (open === 'feel' || open === 'reason') {
        const idle = s.idle_ms + ev.ms
        if (idle < NO_ANSWER_MS[open]) return { ...s, idle_ms: idle }
        return open === 'feel' ? painStop(s, false, 'app', undefined, true) : endFor(s)
      }
      const hello = s.phase === 'instructing' && s.line?.kind === 'hello'
      if (hello || s.phase === 'ready' || (s.phase === 'resting' && s.remaining_ms === null)) {
        const quiet_ms = ev.busy ? 0 : (s.quiet_ms ?? 0) + ev.ms, here = `${s.index}:${s.set}:${s.phase}`
        if (hello) return quiet_ms < HELLO_MS ? { ...s, quiet_ms } : instruct(s)
        if (s.called === here) return s
        return quiet_ms < CALL_MS ? { ...s, quiet_ms } : say({ ...s, called: here }, { kind: 'call' })
      }
      // After a gap the way back cannot be recognised as a whole. Being out of the position for a while has to do.
      if (s.phase === 'exercising' && s.cue === 'return' && s.watching && s.hold === 'left' && !s.lost) {
        const n = { ...s, left_ms: s.left_ms + ev.ms }
        return n.left_ms < BACK_MS ? n : holdDone(n)
      }
      if (s.phase === 'exercising' && s.remaining_ms === null) {
        // On the clock, but not begun yet: that waits for what is being said, and never for ever.
        if (!s.watching && holds(s)) return s.idle_ms + ev.ms >= VOICE_MS ? onClock(s) : { ...s, idle_ms: s.idle_ms + ev.ms }
        if (!s.watching || ev.unseen) return s
        // Time alone never counts anything here.
        const idle = s.idle_ms + ev.ms, n = { ...s, idle_ms: idle }
        if (idle >= NUDGE_MS && !s.nudged?.includes(current(s).id)) return say({ ...n, nudged: [...(s.nudged ?? []), current(s).id] }, { kind: 'waiting' })
        // At their own speed they may be moving in a way the camera does not count, so only a hold is given up.
        return idle >= GIVE_UP_MS && holds(s) ? pause(n, { kind: 'paused' }, 'idle') : n
      }
      if (s.phase === 'holding' && s.hold === 'left') {
        const n = { ...s, left_ms: s.left_ms + ev.ms }
        // Unseen, nobody knows whether they went back, so they get longer.
        return n.left_ms < (s.lost ? LOST_MS : RETURN_MS) ? n : holdOver(n)
      }
      if (s.remaining_ms === null || !['exercising', 'holding', 'resting'].includes(s.phase)) return s
      const left = s.remaining_ms - ev.ms
      return left > 0 ? { ...s, remaining_ms: left } : timeUp({ ...s, remaining_ms: 0 })
    }

    case 'SPEECH_DONE':
      if (ev.seq !== s.seq) return s
      if (s.line?.kind === 'instruction' && s.heard !== current(s).id) return reduce({ ...s, heard: current(s).id }, ev, at)
      if (s.phase === 'instructing') {
        // The question waits for an answer. After the answer to it, the exercise is explained.
        if (s.line?.kind === 'hello') return s
        if (s.line && FEELS.has(s.line.kind)) return instruct(s)
        if (s.line?.kind === 'warning') return s.line.go ? beginSet(warned(s)) : { ...warned(s), phase: 'ready' }
        const { line } = s
        if (line?.kind === 'instruction' && teaches(s) && !line.full) return say({ ...s, named: current(s).id }, { kind: 'brief', ...(toWarn(s) && { more: true as const }) })
        const n = line?.kind === 'form' ? line.n + 1 : line?.kind === 'instruction' && line.full ? 0 : POINTS
        if (teaches(s) && n < POINTS) return say(s, { kind: 'form', n, ...((n < POINTS - 1 || toWarn(s)) && { more: true as const }) })
        return toWarn(s) ? say(s, { kind: 'warning' }) : { ...s, phase: 'ready' }
      }
      if (s.phase === 'completed') return { ...s, phase: 'summary' }
      if (s.line?.kind === 'choices') return { ...s, told_choices: true }
      // A correction that has been said in full makes room for the next number.
      if (s.phase === 'exercising' && s.remaining_ms === null && !s.watching && holds(s)) return onClock(s)
      return s.line && ['cue', 'waiting', 'off_topic', 'angle', 'small', 'hold_left', 'hold_back', 'unseen'].includes(s.line.kind) && s.phase !== 'paused' && s.phase !== 'resting' ? { ...s, line: null } : s

    // The camera may count and comment while the user is exercising, and nothing else.
    // It cannot speak over a pause, the pain question or a pain stop.
    case 'CAMERA_REP': {
      const e = current(s)
      // Only the way back after the whole time is a repetition. Leaving a hold early is CAMERA_HOLD's business,
      // and without the hold it was none, also when the sheet gives no number of them.
      if (holds(s)) return paced(s) && s.phase === 'exercising' && s.cue === 'return' ? holdDone(s) : s
      if (s.phase !== 'exercising') return s
      const n = log({ ...s, seen: s.seen + 1, small: 0, idle_ms: 0 }, 'camera_rep', 'app')
      if (e.duration_seconds) return n
      if (!e.repetitions) return ev.quiet || s.line?.kind === 'cue' ? n : say(n, { kind: 'tally', n: n.seen })
      const x = patch(n, { partial_reps: n.seen })
      if (n.seen >= e.repetitions) return endSet(x, false)
      return ev.quiet || s.line?.kind === 'cue' ? x : say(x, { kind: 'tally', n: n.seen })
    }

    // Only on the way out. It is never a repetition, whatever the sheet says.
    case 'CAMERA_SMALL': {
      if (s.phase !== 'exercising' || !s.watching || (paced(s) && s.cue !== 'move')) return s
      const n = log({ ...s, small: s.idle_ms > SMALL_ROW_MS ? 1 : s.small + 1, idle_ms: 0 }, 'camera_small', 'app')
      // Nobody who was offered a rest is asked for more, and a rest is offered once.
      const due = Math.max(s.small_said, ev.fine || ev.rested || hasHurt(s) ? 1 : 0) as 0 | 1 | 2
      if (!ev.aloud || current(s).duration_seconds || (due === 2 && ev.rested) || due >= SMALL_AT.length || n.small < SMALL_AT[due]!) return n
      return say({ ...n, small_said: due + 1, ...(due === 2 && { rest_offered: at }) }, { kind: 'small', n: due })
    }

    case 'CAMERA_REACHED':
      return s.phase === 'exercising' && s.cue === 'move' && s.watching && holds(s) ? holdNow(s, ev.ago) : s

    case 'CAMERA_HOLD': {
      const { state, ago } = ev, { watching } = s
      if (!watching || !holds(s)) return s
      if (s.phase === 'exercising' && s.cue === 'return') {
        // The way back is not timed while they can be seen.
        if (state === 'unseen') return s.lost ? s : { ...s, lost: true, remaining_ms: MOVE_MS * s.pace }
        return s.lost || s.hold !== state ? { ...s, lost: false, remaining_ms: null, hold: state, left_ms: 0 } : s
      }
      if (s.phase !== 'holding') return s
      if (state === 'unseen') return s.lost ? s : once({ ...s, lost: true, unseen: s.unseen || s.hold === 'in' }, 'unseen')
      const x = s.lost ? { ...s, lost: false } : s
      if (state === x.hold) return x
      // What was counted before it was sure belongs to the other side. So the time held is neither more nor less than it was.
      const left = Math.max(0, Math.min(current(s).hold_seconds! * 1000, x.remaining_ms! + (state === 'left' ? ago : -ago)))
      if (state === 'left') return once({ ...x, hold: 'left', left_ms: ago, remaining_ms: left }, 'hold_left')
      const n: Session = { ...x, hold: 'in', left_ms: 0, remaining_ms: left }
      return left ? once(n, 'hold_back') : timeUp(n)
    }

    case 'CAMERA_FOLLOWS': {
      if (s.watching === ev.on) return s
      const n = { ...s, watching: ev.on, idle_ms: 0, lost: false }
      // They were told that the camera counts. Now they have to say when they are done.
      const e = current(s)
      if (s.phase === 'exercising' && !ev.on && e.repetitions && !e.hold_seconds && !e.duration_seconds) return say({ ...n, told_mode: false }, { kind: 'do_reps', ...(s.seen && { left: Math.max(1, e.repetitions - s.seen) }) })
      // Without the camera a hold runs on the clock. One that had been left starts again.
      if (s.phase === 'holding' && !ev.on && s.hold === 'left') return paced(s) ? say({ ...n, ...HELD, phase: 'exercising', remaining_ms: null, cue: 'move' }, guided(s)) : { ...n, ...HELD }
      if (s.phase !== 'exercising' || !holds(s)) return n
      // From the camera to the clock, or back, in the middle of a repetition: that one starts again, and the change is said.
      return ev.on ? { ...n, remaining_ms: null, cue: 'move', ...HELD } : say({ ...n, remaining_ms: null, cue: 'move', ...HELD }, guided(s))
    }

    case 'CAMERA_MIRROR':
      return s.mirror === ev.on ? s : { ...s, mirror: ev.on }

    case 'PLACE': {
      if (s.seq === 0 || s.asking_pain || s.ask || s.hurting || s.offer != null || !['instructing', 'ready', 'placing', 'paused'].includes(s.phase)) return s
      // Praise for the exercise before must not be lost.
      const praise = s.line?.praise
      return say({ ...s, phase: 'placing', remaining_ms: null, resume_to: null, paused_for: null }, { kind: 'place', view: ev.view, ...(praise && { praise }) })
    }
    case 'PLACED':
      return s.phase === 'placing' ? explain(s) : s

    case 'CAMERA_CUE': {
      const { cue, step } = ev
      const aboutForm = cue === 'better' || isFormCue(cue)
      // Once in the rest, about what was never put right. A rest is not made longer for it either.
      if (ev.between) return s.phase === 'resting' && isFormCue(cue) && (s.remaining_ms === null || s.remaining_ms >= BETWEEN_MS) ? say(s, { kind: 'cue', cue }) : s
      if (aboutForm ? !mayAdvise(s) : s.phase !== 'exercising' && s.phase !== 'ready') return s
      // When the app keeps the time, the count waits until this has been said.
      const timed = s.phase === 'exercising' && s.remaining_ms !== null && !current(s).duration_seconds
      const x = say(timed ? { ...s, remaining_ms: Math.max(s.remaining_ms!, MOVE_MS) } : isFormCue(cue) ? { ...s, idle_ms: 0 } : s, { kind: 'cue', cue, ...(step && { step }) })
      if (step && (step === 'rest' || cue === 'shallow')) return { ...x, rest_offered: at, log: [...s.log, { ...log(s, 'cue', 'app').log.at(-1)!, cue: cue as FormCue }] }
      if (!isFormCue(cue)) return x
      return { ...x, log: [...s.log, { ...log(s, 'cue', 'app').log.at(-1)!, cue }] }
    }

    case 'FINISH':
      return s.phase === 'pain_stopped' || s.phase === 'completed' ? say({ ...s, phase: 'summary' }, null) : s

    case 'PAIN_ANSWER':
      if (!s.asking_pain) return s
      return ev.pain ? hurts(s, ev.via) : pause(s, { kind: 'paused' }, 'check')

    case 'ANSWER': {
      if (!s.ask || s.ask !== ev.to) return s
      const { answer: a, via } = ev, x = { ...s, ask: null }
      if (a === 'skip') return onward(log(patch(x, { outcome: 'skipped' }), 'skip', via))
      if (ev.to === 'feel') {
        // They go on gently, so everything takes a little longer from here.
        if (a === 'go_on') return resume({ ...x, pace: Math.max(x.pace, 1.5) }, via)
        return a === 'stay' ? asks(x, 'later') : painStop(x, false, via, undefined, true)
      }
      if (a === 'go_on') return x.hurting ? asks(x, 'feel') : resume(x, via)
      if (a === 'pain') return painStop(x, false, via, undefined, x.hurting)
      if (ev.to === 'later') return a === 'end' ? asks(x, 'end') : pause(x, { kind: 'paused' }, 'heard')
      if (a === 'stay') return asks(x, 'later')
      if (a === 'no') return pause(x, { kind: 'choices' }, 'heard')
      return a === 'end' ? (ev.to === 'end' ? asks(x, 'reason') : endFor(x)) : endFor(x, a)
    }
    case 'BREAK': {
      if (s.seq === 0 || s.asking_pain || s.offer != null || (!isActive(s) && s.phase !== 'paused')) return s
      const minutes = nearestBreak(ev.minutes)
      return { ...pause(log(s, 'pause', ev.via), { kind: 'break', minutes }, 'heard'), break_until: at + minutes * 60_000, reminded: 0 }
    }
    case 'END':
      return endFor(log(s, 'stop', 'touch'))

    case 'GO_TO': {
      if (s.seq === 0 || s.asking_pain || s.ask || (!isActive(s) && s.phase !== 'paused') || !s.exercises[ev.index]) return s
      if (s.hurting && ev.index === s.index) return asks(s, 'feel')
      return ev.index === s.index && s.offer == null ? instruct(s) : goTo(s, ev.index)
    }

    // Only in the rest after a set, once for each exercise, and never about one that hurt. Later, an answer such as
    // "it hurt" would be written down under the next exercise.
    case 'CHECK_IN': {
      const { id } = current(s)
      if (s.phase !== 'resting' || s.asking_pain || s.ask || s.hurting || s.offer != null || !(s.line?.kind === 'rest_timed' || s.line?.kind === 'rest_open') || !(s.remaining_ms === null || s.remaining_ms >= BETWEEN_MS)) return s
      return s.felt?.includes(id) || hurtIn(s, id) ? s : say({ ...s, felt: [...(s.felt ?? []), id] }, { kind: 'how' })
    }
    case 'FEELS':
      if (!asksHow(s)) return s
      // Slower is always allowed. The amounts stay as the sheet has them.
      return say(ev.how === 'hard' ? { ...s, pace: Math.max(s.pace, 1.5) } : s, { kind: ev.how })
    case 'ANGLE': {
      if (s.seq === 0 || s.asking_pain || s.ask || s.hurting || greeting(s) || s.phase === 'placing' || (!isActive(s) && s.phase !== 'paused')) return s
      // An explanation that this would cut short starts again. While a skipped exercise is offered, the one on the screen is over: explaining it would start it again.
      if (s.offer != null || (!ev.lost && s.phase !== 'instructing')) return say(s, { kind: 'angle', seen: ev.seen })
      const n = instruct(s, true)
      return n.line?.kind === 'instruction' ? { ...n, line: { ...n.line, seen: ev.seen } } : n
    }

    case 'UNCLEAR':
      return s.said_unclear || s.asking_pain || s.ask || s.hurting || s.offer != null || !['ready', 'resting', 'paused'].includes(s.phase) ? s : say({ ...s, said_unclear: true }, { kind: 'unclear' })

    // The model only talks. It cannot speak before the start, over the pain question or after a pain stop.
    case 'REPLY': {
      if (s.seq === 0 || s.asking_pain || s.ask || (!isActive(s) && s.phase !== 'paused')) return s
      const n = ev.refer ? log(s, 'unanswered', 'model') : s
      if (s.phase === 'ready' || s.phase === 'paused' || s.phase === 'placing') return say(n, { kind: 'reply', text: ev.text })
      return pause(n, { kind: 'reply', text: ev.text, go: true }, 'question')
    }

    case 'FIXED': {
      if (s.seq === 0 || s.asking_pain || s.ask || (!isActive(s) && s.phase !== 'paused')) return s
      const { kind } = ev
      if (kind === 'off_topic') {
        const n = { ...s, off_topic: (s.off_topic ?? 0) + 1 }
        if (n.off_topic > OFF_TOPIC_TIMES) return s
        // Not worth a pause, unless it would cut the explanation short.
        return (s.phase === 'instructing' && !greeting(s)) || s.phase === 'placing' ? pause(n, { kind, go: true }, 'question') : say(n, { kind })
      }
      // It goes in the report, so that the physio knows there was a question. Nothing goes on by itself meanwhile.
      const n = log(s, 'unanswered', 'model')
      return greeting(s) || s.phase === 'ready' || s.phase === 'paused' || (s.phase === 'resting' && s.remaining_ms === null) ? say(n, { kind }) : pause(n, { kind, go: true }, 'question')
    }

    case 'INTENT': {
      const { intent, via, phrase } = ev
      if (s.phase === 'summary' || s.seq === 0) return s

      if (intent === 'severe_symptom') return s.phase === 'pain_stopped' && s.line?.kind === 'severe' ? s : painStop(s, true, via, phrase)
      if (s.phase === 'pain_stopped') {
        // Nothing restarts guidance after a pain report.
        if (intent === 'repeat') return say(s, s.line)
        if (intent === 'question' && topicOf(phrase) === 'why' && (s.line?.kind === 'pain' || s.line?.kind === 'severe')) return say(s, { ...s.line, why: true })
        return intent === 'stop' || intent === 'completed' || intent === 'report' ? say({ ...s, phase: 'summary' }, null) : s
      }
      if (s.phase === 'completed') return intent === 'pain_or_problem' ? painStop(s, false, via, phrase) : s
      if (s.ask) {
        const answer = (a: AskAnswer) => reduce(s, { type: 'ANSWER', to: s.ask!, answer: a, via }, at)
        // The pain that made us ask can be reported once more by a slow answer from the model.
        if (intent === 'pain_or_problem' || intent === 'possible_pain') return s.ask === 'feel' ? s : intent === 'pain_or_problem' ? painStop(s, false, via, phrase) : pause(log(s, 'asked_pain', via, phrase), { kind: 'ask_pain' }, 'check', true)
        if (intent === 'stop') return answer('end')
        if (intent === 'later') return s.ask === 'later' ? s : answer('stay')
        // Taken up again after a reload: how it feels still has to be answered.
        if (intent === 'resume' && s.ask !== 'feel') return answer('go_on')
        return intent === 'pause' || intent === 'other' ? s : askAgain(s, { kind: s.ask }, via)
      }
      // In a break after pain, more pain is no news, and going on is asked about first.
      if (s.hurting && (intent === 'resume' || intent === 'repeat' || intent === 'completed' || intent === 'skip_set' || intent === 'pain_or_problem' || intent === 'possible_pain')) return asks(s, 'feel')
      if (intent === 'pain_or_problem') return hurts(s, via, phrase)
      if (intent === 'possible_pain') return pause(log(s, 'asked_pain', via, phrase), { kind: 'ask_pain' }, 'check', true)
      if (s.offer != null && !s.asking_pain) {
        if (intent === 'resume') return goTo(s, s.offer)
        if (intent === 'repeat') return say(s, { kind: 'offer', next: s.exercises[s.offer]! })
        if (intent === 'later' || intent === 'skip_set') return s
        // "No" is about this one only.
        if (intent === 'next' || intent === 'skip') return offerOr(s, 'ended')
        if (intent === 'stop' || intent === 'completed' || intent === 'report') return finish(s, 'ended')
      }
      // Nothing was being done during the offer, so ending it there must not mark the last exercise as stopped.
      if (intent === 'stop' && s.offer != null) return finish(s, 'ended')
      if (intent === 'stop') {
        // Choosing to finish, after "are you in pain?" or the choices of a pause, has been one question already.
        const n = log(s, 'stop', via, phrase)
        return asks({ ...n, asking_pain: false }, s.asking_pain || (s.phase === 'paused' && s.told_choices) ? 'reason' : 'end')
      }
      // The pain question has to be answered before anything can move on.
      if (s.asking_pain) return intent === 'other' || intent === 'pause' ? s : askAgain(s, { kind: 'ask_pain' }, via)

      switch (intent) {
        case 'pause':
          // The choices are a long sentence, so the second time it is a short one.
          return s.phase === 'paused' ? s : pause(log(s, 'pause', via, phrase), { kind: via === 'app' || s.log.some((l) => l.type === 'pause' && l.via !== 'app') ? 'paused' : 'choices' }, via === 'app' ? 'phone' : via === 'touch' ? 'button' : 'heard')
        case 'resume':
          if (s.phase === 'paused') return resume(s, via)
          if (s.phase === 'placing') return explain(s)
          // "I am good, let us start": nobody has told them yet what the first exercise is. The button does start at once.
          if (greeting(s) && via !== 'touch') return instruct(s)
          if (s.phase === 'instructing') return startNow(s)
          if (s.phase === 'ready') return beginSet(warned(s))
          return s.phase === 'resting' ? beginSet(s) : s
        case 'repeat':
          if (s.phase === 'placing' && s.line?.kind === 'place') return say(s, { kind: 'place', view: s.line.view })
          return instruct(s, true)
        case 'completed':
          if (s.phase === 'exercising' || s.phase === 'holding') return endSet(s, true)
          // Said twice, it is still about the set that has just ended. A timed rest runs on.
          return s.phase === 'resting' && (s.remaining_ms === null || via === 'touch') ? beginSet(s) : s
        // How long is asked only when they did not say.
        case 'later':
          return asks(s, 'later')
        case 'skip_set': {
          const e = current(s), some = s.progress[e.id]!.sets_done > 0
          // They chose this, so it is not offered again at the end. It counts as not finished.
          const n = log({ ...patch(s, { partial_reps: 0, ...(s.set >= (e.sets ?? 1) && { outcome: some ? 'started' as const : 'skipped' as const }) }), offered: [...(s.offered ?? []), e.id] }, 'skip', via, phrase)
          if (s.set >= (e.sets ?? 1)) return onward(n)
          return say({ ...n, phase: 'resting', set: s.set + 1, rep: 1, remaining_ms: null, resume_to: null, paused_for: null, hurting: false, break_until: null }, { kind: 'rest_open' })
        }
        case 'next':
        case 'skip':
          return onward(log(patch(s, { outcome: 'skipped' }), 'skip', via, phrase))
        case 'previous':
          return goTo(s, s.index - 1)
        // They want an exercise, but which one was not clear.
        case 'go_to':
          return pause(s, { kind: 'which' }, 'question')
        // The report comes at the end, so in the middle of an exercise only stop and say how to finish.
        case 'report':
          return pause(s, { kind: 'paused' }, 'heard')
        case 'slower':
          // The voice and the figure follow `pace` too, so it can be heard and seen in every exercise. The gap now running grows with it.
          return aside({ ...s, pace: Math.min(SLOWEST, s.pace + 0.5), ...(paced(s) && s.phase === 'exercising' && s.remaining_ms !== null && { remaining_ms: s.remaining_ms + MOVE_MS * (Math.min(SLOWEST, s.pace + 0.5) - s.pace) }) }, current(s).repetitions && current(s).hold_seconds && !current(s).duration_seconds ? 'slower' : 'own_pace')
        // iPhones do not let a web page change the volume.
        case 'louder':
        case 'quieter':
          return aside(s, 'volume')
        case 'question': {
          const line = answer(s, topicOf(phrase))
          const n = line.kind === 'cannot_answer' || line.kind === 'not_on_sheet' ? log(s, 'unanswered', via, phrase) : s
          return s.phase === 'ready' ? say(n, line) : pause(n, line, 'question')
        }
        default:
          return s
      }
    }
  }
}

export interface SummaryRow {
  name: string
  outcome: Outcome
  sets_done: number
  sets_planned: number | null
  reps_done: number | null
  reps_planned: number | null
  self_reported: boolean
  pain_at: { set: number; rep: number; severe: boolean } | null
  /** Why the session ended early here, if the user said. */
  ended_for?: EndReason
  /** What the user asked that the sheet does not say. null: something other than side or count. */
  unanswered: (Topic | null)[]
  /** What the camera counted and said, over every try. null: it was not used. */
  camera: { reps: number; cues: [FormCue, number][]; /** For exercises with a hold. `reps` are the full ones. */ holds?: { full: number; short: number; unseen: number } } | null
}

export function summarise(s: Session): SummaryRow[] {
  return s.exercises.map((e) => {
    const latest = s.progress[e.id]!
    const p = furthest(latest)
    const pain = s.log.findLast((l) => l.exercise_id === e.id && (l.type === 'pain' || l.type === 'severe'))
    const mine = s.log.filter((l) => l.exercise_id === e.id)
    const cues = new Map<FormCue, number>()
    for (const l of mine) if (l.cue) cues.set(l.cue, (cues.get(l.cue) ?? 0) + 1)
    const many = (type: LogEntry['type']) => mine.filter((l) => l.type === type).length
    const seen = many('camera_rep'), short = many('hold_short'), unseen = many('hold_unseen')
    return {
      name: e.name ?? '', outcome: latest.outcome === 'stopped_pain' ? 'stopped_pain' : p.outcome, sets_done: p.sets_done, sets_planned: e.sets,
      reps_done: e.repetitions ? p.sets_done * e.repetitions + p.partial_reps : null,
      reps_planned: e.repetitions ? e.repetitions * (e.sets ?? 1) : null,
      self_reported: p.self_reported,
      pain_at: pain ? { set: pain.set, rep: pain.rep, severe: pain.type === 'severe' } : null,
      ...(s.ended_for && latest.outcome === 'stopped_user' && { ended_for: s.ended_for }),
      unanswered: [...new Set(s.log.filter((l) => l.exercise_id === e.id && l.type === 'unanswered').map((l) => topicOf(l.phrase)).map((q) => (q === 'side' || q === 'left' ? q : null)))],
      camera: seen || short || unseen ? { reps: seen, cues: [...cues], ...(e.hold_seconds && !e.duration_seconds && { holds: { full: seen, short, unseen } }) } : null,
    }
  })
}

/** One true thing the user did. null after a pain report, or when nothing was finished. It never judges how well. */
export type Highlight = { kind: 'all'; n: number } | { kind: 'sets'; n: number; name: string } | { kind: 'one'; name: string }

export function highlight(rows: SummaryRow[]): Highlight | null {
  if (rows.some((r) => r.pain_at || r.outcome === 'stopped_pain')) return null
  const done = rows.filter((r) => r.outcome === 'completed')
  if (!done.length) return null
  if (done.length === rows.length && rows.length > 1) return { kind: 'all', n: rows.length }
  const most = done.reduce((a, b) => (b.sets_done > a.sets_done ? b : a))
  return most.sets_done > 1 ? { kind: 'sets', n: most.sets_done, name: most.name } : { kind: 'one', name: most.name }
}
