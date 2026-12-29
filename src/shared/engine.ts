import { nearestBreak, type Ask, type AskAnswer, type EndReason } from './asks.ts'
import { isFormCue, type Cue, type FormCue, type View } from './form.ts'
import { topicOf, type Question, type Topic } from './safety.ts'
import { POINTS } from './teach.ts'
import type { Exercise, Intent, Plan } from './types.ts'

// The session is a state machine. Models may label what was said; only this file
// decides what happens next. No I/O, no clock: time arrives as TICK events.

export type Phase =
  | 'setup' | 'confirming_plan' | 'placing' | 'instructing' | 'ready' | 'exercising' | 'holding'
  | 'resting' | 'paused' | 'pain_stopped' | 'completed' | 'summary'

/** Why the session is paused, for when the user asks. */
export type Reason = 'idle' | 'heard' | 'button' | 'phone' | 'check' | 'question'

/** `praise`: a set has just been finished, and that is said first. */
export type Line = { praise?: true } & (
  /** `more`: how to do it, or the sheet's warning, comes next, so it is not yet time to start. */
  | { kind: 'instruction'; more?: true; full?: true }
  /** Where to put the phone, before an exercise that the camera follows. */
  | { kind: 'place'; view: View }
  /** The camera is on, and nobody is moving yet. */
  | { kind: 'waiting' }
  /** Nobody can be seen, so the app keeps the time and says so. */
  | { kind: 'guided' }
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
  | { kind: 'do_reps'; watched?: true; /** How many of them are still to be done. */ left?: number }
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
  | { kind: 'cue'; cue: Cue }
  /** `why`: the user asked why we stopped. */
  | { kind: 'pain' | 'severe'; why?: true }
  /** Which exercise do you mean? */
  | { kind: 'which' }
  /** The last exercise is over, but this one was left out. */
  | { kind: 'offer'; next: Exercise }
  | { kind: 'finished' }
  | { kind: 'ended' }
)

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
  type: 'start' | 'exercise' | 'set_done' | 'pause' | 'resume' | 'skip' | 'asked_pain' | 'pain' | 'severe' | 'stop' | 'done' | 'unanswered' | 'camera_rep' | 'cue'
  exercise_id: string | null
  set: number
  rep: number
  via: Via
  /** The matched keyword only. Full transcripts are not kept. */
  phrase?: string
  cue?: FormCue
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
  /** Repetitions the camera has counted since this set was started. */
  seen: number
  /** The camera is on and can follow this exercise. Then only what the user does is counted, and time counts nothing. */
  watching: boolean
  /** How long nothing has been seen to happen in a set that the camera follows. */
  idle_ms: number
  /** The user has already come back from this hold. */
  returned: boolean
  progress: Record<string, Progress>
  log: LogEntry[]
  /** seq changes whenever there is something new to say; line null means silence. */
  seq: number
  line: Line | null
}

export type SessionEvent =
  | { type: 'START' }
  /** `unseen`: the camera does not see enough, so standing still means nothing. */
  | { type: 'TICK'; ms: number; unseen?: boolean }
  | { type: 'SPEECH_DONE'; seq: number }
  | { type: 'INTENT'; intent: Intent; via: Via; phrase?: string }
  | { type: 'PAIN_ANSWER'; pain: boolean; via: Via }
  | { type: 'ANSWER'; to: Ask; answer: AskAnswer; via: Via }
  | { type: 'BREAK'; minutes: number; via: Via }
  /** Ends without asking, from a page where that has just been asked. */
  | { type: 'END' }
  | { type: 'GO_TO'; index: number; via: Via }
  /** `refer`: only the physio can answer, so it goes in the summary. */
  | { type: 'REPLY'; text: string; refer: boolean }
  /** `quiet`: a sentence is being spoken. It is counted, and the number is only shown. */
  | { type: 'CAMERA_REP'; quiet?: boolean }
  /** The user has reached the position to hold. */
  | { type: 'CAMERA_REACHED' }
  | { type: 'CAMERA_FOLLOWS'; on: boolean }
  /** The camera needs another place for this exercise. PLACED: it sees enough, or the user does not want to wait. */
  | { type: 'PLACE'; view: View }
  | { type: 'PLACED' }
  | { type: 'CAMERA_CUE'; cue: Cue }
  | { type: 'FINISH' }

/** The app's own gap for moving into and out of a held position. Not from the sheet, and shown as such. */
export const MOVE_MS = 3000
/** When somebody whom the camera follows does not move: say that there is no hurry, twice, and then pause. */
export const NUDGES_MS = [8000, 25_000]
export const GIVE_UP_MS = 60_000
/** If the voice never finishes a sentence, the exercise must still go on. */
const VOICE_MS = 9000
/** Nobody answers. Someone who hurts may need help, so say what to do. Someone who has already said yes to finishing is let go. */
export const NO_ANSWER_MS = { feel: 60_000, reason: 25_000 }
/** After a break they are reminded once more. */
const REMIND = { again_ms: 60_000, times: 2 }
const SLOWEST = 2.5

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
    asking_pain: false, paused_for: null, warned: [], teach, pace: 1, seen: 0, watching: false, idle_ms: 0, returned: false, progress: Object.fromEntries(exercises.map((e) => [e.id, freshProgress()])),
    log: [], seq: 0, line: null,
  }
}

/** A session that was cut off, by a reload for example, is taken up again as a pause. */
export const suspend = (s: Session): Session => (ACTIVE.has(s.phase) ? { ...s, phase: 'paused', resume_to: s.phase, paused_for: 'button', line: null } : s)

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

const hurtIn = (s: Session, id: string): boolean => s.log.some((l) => l.type === 'pain' && l.exercise_id === id)
/** It hurt in this exercise, and they have not said since then that they can go on with it. */
const unsettled = (s: Session): boolean => {
  const last = (type: LogEntry['type']) => s.log.findLastIndex((l) => l.type === type && l.exercise_id === current(s).id)
  return last('pain') > last('resume')
}

const say = (s: Session, line: Line | null): Session => ({ ...s, line, seq: s.seq + 1 })
const patch = (s: Session, p: Partial<Progress>): Session => {
  const id = current(s).id
  return { ...s, progress: { ...s.progress, [id]: { ...s.progress[id]!, ...p } } }
}

export function reduce(s: Session, ev: SessionEvent, at: number): Session {
  const log = (x: Session, type: LogEntry['type'], via: Via, phrase?: string): Session => ({
    ...x,
    log: [...x.log, { at, type, exercise_id: x.exercises[x.index]?.id ?? null, set: x.set, rep: x.rep, via, ...(phrase && { phrase }) }],
  })

  const toWarn = (x: Session): boolean => !!current(x).precautions_text?.trim() && !x.warned.includes(current(x).id)
  const warned = (x: Session): Session => (toWarn(x) ? { ...x, warned: [...x.warned, current(x).id] } : x)

  const teaches = (x: Session): boolean => x.teach.includes(current(x).id)
  const instruct = (x: Session, full = false): Session =>
    say({ ...patch(x, { outcome: 'started', partial_reps: 0 }), hurting: false, break_until: null, phase: 'instructing', rep: 1, seen: 0, cue: 'move', remaining_ms: null, resume_to: null, asking_pain: false, ask: null, offer: null }, { kind: 'instruction', ...((toWarn(x) || teaches(x)) && { more: true as const }), ...(full && teaches(x) && { full: true as const }) })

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
    const base: Session = { ...x, phase: 'exercising', rep: 1, seen: 0, idle_ms: 0, returned: false, cue: 'move', remaining_ms: null, resume_to: null }
    if (e.duration_seconds) return say({ ...base, remaining_ms: e.duration_seconds * 1000 }, { kind: 'timed_start' })
    // Said once for each exercise, and before anything is timed.
    if (e.repetitions && e.hold_seconds) return x.watching || x.set > 1 ? beginRep(base, 1) : say(base, { kind: 'guided' })
    if (e.repetitions) return say(base, { kind: 'do_reps', ...(x.watching && { watched: true as const }) })
    if (e.hold_seconds && x.watching) return say(base, { kind: 'timed_start' })
    if (e.hold_seconds) return say({ ...base, phase: 'holding', remaining_ms: e.hold_seconds * 1000 }, { kind: 'hold' })
    return say(base, { kind: 'open_start' })
  }
  const beginRep = (x: Session, rep: number): Session =>
    say({ ...x, phase: 'exercising', rep, cue: 'move', returned: false, idle_ms: 0, remaining_ms: x.watching ? null : MOVE_MS * x.pace }, { kind: 'count', n: rep })

  const endSet = (x: Session, selfReported: boolean): Session => {
    const e = current(x)
    const p = x.progress[e.id]!
    let n = patch(x, { sets_done: p.sets_done + 1, partial_reps: 0, self_reported: p.self_reported || selfReported })
    n = log(n, 'set_done', selfReported ? 'voice' : 'app')
    // Not after hardly any of it, when somebody just wants to move on.
    const praise = !(selfReported && x.watching && e.repetitions && Math.max(x.seen, x.rep - 1) < e.repetitions / 2)
    if (x.set >= (e.sets ?? 1)) return onward(patch(n, { outcome: p.sets_done + 1 >= (e.sets ?? 1) ? 'completed' : 'started' }), praise)
    n = { ...n, phase: 'resting', set: x.set + 1, rep: 1, remaining_ms: e.rest_seconds ? e.rest_seconds * 1000 : null }
    return say(n, { kind: e.rest_seconds ? 'rest_timed' : 'rest_open', ...(praise && { praise: true as const }) })
  }

  const timeUp = (x: Session): Session => {
    const e = current(x)
    if (x.phase === 'resting') return beginSet(x)
    if (x.phase === 'holding') {
      if (!e.repetitions) return endSet(x, false)
      return say({ ...x, phase: 'exercising', cue: 'return', idle_ms: 0, remaining_ms: x.watching && !x.returned ? null : MOVE_MS * x.pace }, { kind: 'release' })
    }
    if (e.duration_seconds) return endSet(x, false)
    return x.cue === 'move' ? holdNow(x) : repDone(x)
  }
  const holdNow = (x: Session): Session => say({ ...x, phase: 'holding', remaining_ms: current(x).hold_seconds! * 1000 }, { kind: 'hold' })
  const repDone = (x: Session): Session => {
    const n = patch(x, { partial_reps: x.rep })
    return x.rep >= current(x).repetitions! ? endSet(n, false) : beginRep(n, x.rep + 1)
  }

  const pause = (x: Session, line: Line, reason: Reason, asking = false): Session =>
    say({ ...x, phase: 'paused', paused_for: asking || x.phase !== 'paused' ? reason : x.paused_for, resume_to: x.phase === 'paused' ? x.resume_to : x.phase, asking_pain: asking, ask: null, break_until: null, told_choices: false }, line)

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
        return beginSet(n)
      }
      default:
        return instruct(n)
    }
  }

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
      return s.seq === 0 ? goTo(log(s, 'start', 'touch'), 0) : s

    case 'TICK': {
      if (s.phase === 'paused' && s.break_until && at >= s.break_until) {
        if (s.hurting) return asks(s, 'feel')
        const reminded = (s.reminded ?? 0) + 1
        return say({ ...s, reminded, break_until: reminded < REMIND.times ? at + REMIND.again_ms : null }, { kind: 'break_over' })
      }
      if (s.ask === 'feel' || s.ask === 'reason') {
        const idle = s.idle_ms + ev.ms
        if (idle < NO_ANSWER_MS[s.ask]) return { ...s, idle_ms: idle }
        return s.ask === 'feel' ? painStop(s, false, 'app', undefined, true) : endFor(s)
      }
      if (s.phase === 'exercising' && s.remaining_ms === null) {
        if (s.line?.kind === 'guided') return s.idle_ms + ev.ms >= VOICE_MS ? beginRep(s, s.rep) : { ...s, idle_ms: s.idle_ms + ev.ms }
        if (!s.watching || ev.unseen) return s
        // Time alone never counts anything here.
        const idle = s.idle_ms + ev.ms, n = { ...s, idle_ms: idle }
        if (NUDGES_MS.some((at) => s.idle_ms < at && idle >= at)) return say(n, { kind: 'waiting' })
        // At their own speed they may be moving in a way the camera does not count, so only a hold is given up.
        return idle >= GIVE_UP_MS && holds(s) ? pause(n, { kind: 'paused' }, 'idle') : n
      }
      if (s.remaining_ms === null || !['exercising', 'holding', 'resting'].includes(s.phase)) return s
      const left = s.remaining_ms - ev.ms
      return left > 0 ? { ...s, remaining_ms: left } : timeUp({ ...s, remaining_ms: 0 })
    }

    case 'SPEECH_DONE':
      if (ev.seq !== s.seq) return s
      if (s.phase === 'instructing') {
        if (s.line?.kind === 'warning') return s.line.go ? beginSet(warned(s)) : { ...warned(s), phase: 'ready' }
        const { line } = s
        if (line?.kind === 'instruction' && teaches(s) && !line.full) return say(s, { kind: 'brief', ...(toWarn(s) && { more: true as const }) })
        const n = line?.kind === 'form' ? line.n + 1 : line?.kind === 'instruction' && line.full ? 0 : POINTS
        if (teaches(s) && n < POINTS) return say(s, { kind: 'form', n, ...((n < POINTS - 1 || toWarn(s)) && { more: true as const }) })
        return toWarn(s) ? say(s, { kind: 'warning' }) : { ...s, phase: 'ready' }
      }
      if (s.phase === 'completed') return { ...s, phase: 'summary' }
      if (s.line?.kind === 'choices') return { ...s, told_choices: true }
      // A correction that has been said in full makes room for the next number.
      if (s.phase === 'exercising' && s.line?.kind === 'guided') return beginRep(s, s.rep)
      return s.line?.kind === 'cue' || s.line?.kind === 'waiting' ? { ...s, line: null } : s

    // The camera may count and comment while the user is exercising, and nothing else.
    // It cannot speak over a pause, the pain question or a pain stop.
    case 'CAMERA_REP': {
      const e = current(s)
      if (paced(s)) {
        // Back before the time was up. The hold is not made longer, and the next one starts as usual.
        if (s.phase === 'holding') return { ...s, returned: true }
        if (s.phase !== 'exercising' || s.cue !== 'return' || s.returned) return s
        return repDone(log({ ...s, seen: s.seen + 1 }, 'camera_rep', 'app'))
      }
      if (s.phase !== 'exercising') return s
      const n = log({ ...s, seen: s.seen + 1, idle_ms: 0 }, 'camera_rep', 'app')
      if (e.duration_seconds) return n
      if (!e.repetitions) return ev.quiet || s.line?.kind === 'cue' ? n : say(n, { kind: 'tally', n: n.seen })
      const x = patch(n, { partial_reps: n.seen })
      if (n.seen >= e.repetitions) return endSet(x, false)
      return ev.quiet || s.line?.kind === 'cue' ? x : say(x, { kind: 'tally', n: n.seen })
    }

    case 'CAMERA_REACHED':
      return s.phase === 'exercising' && s.cue === 'move' && s.watching && holds(s) ? holdNow(s) : s

    case 'CAMERA_FOLLOWS': {
      if (s.watching === ev.on) return s
      const n = { ...s, watching: ev.on, idle_ms: 0 }
      // They were told that the camera counts. Now they have to say when they are done.
      const e = current(s)
      if (s.phase === 'exercising' && !ev.on && e.repetitions && !e.hold_seconds && !e.duration_seconds) return say(n, { kind: 'do_reps', ...(s.seen && { left: Math.max(1, e.repetitions - s.seen) }) })
      if (s.phase !== 'exercising' || !paced(s)) return n
      // From the camera to the clock, or back, in the middle of a repetition: that one starts again, and the change is said.
      return ev.on ? { ...n, remaining_ms: null, cue: 'move', returned: false } : say({ ...n, remaining_ms: null, cue: 'move', returned: false }, { kind: 'guided' })
    }

    case 'PLACE': {
      if (s.seq === 0 || s.asking_pain || s.ask || s.hurting || s.offer != null || !['instructing', 'ready', 'placing', 'paused'].includes(s.phase)) return s
      // Praise for the exercise before must not be lost.
      const praise = s.line?.praise
      return say({ ...s, phase: 'placing', remaining_ms: null, resume_to: null, paused_for: null }, { kind: 'place', view: ev.view, ...(praise && { praise }) })
    }
    case 'PLACED':
      return s.phase === 'placing' ? instruct(s) : s

    case 'CAMERA_CUE': {
      const { cue } = ev
      const aboutForm = cue === 'better' || isFormCue(cue)
      if (s.phase !== 'exercising' && s.phase !== (aboutForm ? 'holding' : 'ready')) return s
      // A hold is never made longer, so near its end there is no time left to speak.
      if (s.phase === 'holding' && (s.remaining_ms ?? 0) < MOVE_MS) return s
      // When the app keeps the time, the count waits until this has been said.
      const timed = s.phase === 'exercising' && s.remaining_ms !== null && !current(s).duration_seconds
      const x = say(timed ? { ...s, remaining_ms: Math.max(s.remaining_ms!, MOVE_MS) } : isFormCue(cue) ? { ...s, idle_ms: 0 } : s, { kind: 'cue', cue })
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

    // The model only talks. It cannot speak before the start, over the pain question or after a pain stop.
    case 'REPLY': {
      if (s.seq === 0 || s.asking_pain || s.ask || (!isActive(s) && s.phase !== 'paused')) return s
      const n = ev.refer ? log(s, 'unanswered', 'model') : s
      if (s.phase === 'ready' || s.phase === 'paused' || s.phase === 'placing') return say(n, { kind: 'reply', text: ev.text })
      return pause(n, { kind: 'reply', text: ev.text, go: true }, 'question')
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
        return intent === 'pause' || intent === 'other' ? s : say(s, { kind: s.ask })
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
      if (s.asking_pain) return intent === 'other' || intent === 'pause' ? s : say(s, { kind: 'ask_pain' })

      switch (intent) {
        case 'pause':
          return s.phase === 'paused' ? s : pause(log(s, 'pause', via, phrase), { kind: via === 'app' ? 'paused' : 'choices' }, via === 'app' ? 'phone' : via === 'touch' ? 'button' : 'heard')
        case 'resume':
          if (s.phase === 'paused') return resume(s, via)
          if (s.phase === 'placing') return instruct(s)
          // Starting early must not skip the warning. Saying it again, while the warning is being read, does.
          if (s.phase === 'instructing' && s.line?.kind !== 'warning' && toWarn(s)) return say(s, { kind: 'warning', go: true })
          if (s.phase === 'ready' || s.phase === 'instructing') return beginSet(warned(s))
          return s.phase === 'resting' ? beginSet(s) : s
        case 'repeat':
          if (s.phase === 'placing' && s.line?.kind === 'place') return say(s, { kind: 'place', view: s.line.view })
          return instruct(s, true)
        case 'completed':
          if (s.phase === 'exercising' || s.phase === 'holding') return endSet(s, true)
          return s.phase === 'resting' ? beginSet(s) : s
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
  camera: { reps: number; cues: [FormCue, number][] } | null
}

export function summarise(s: Session): SummaryRow[] {
  return s.exercises.map((e) => {
    const latest = s.progress[e.id]!
    const p = furthest(latest)
    const pain = s.log.findLast((l) => l.exercise_id === e.id && (l.type === 'pain' || l.type === 'severe'))
    const mine = s.log.filter((l) => l.exercise_id === e.id)
    const cues = new Map<FormCue, number>()
    for (const l of mine) if (l.cue) cues.set(l.cue, (cues.get(l.cue) ?? 0) + 1)
    const seen = mine.filter((l) => l.type === 'camera_rep').length
    return {
      name: e.name ?? '', outcome: latest.outcome === 'stopped_pain' ? 'stopped_pain' : p.outcome, sets_done: p.sets_done, sets_planned: e.sets,
      reps_done: e.repetitions ? p.sets_done * e.repetitions + p.partial_reps : null,
      reps_planned: e.repetitions ? e.repetitions * (e.sets ?? 1) : null,
      self_reported: p.self_reported,
      pain_at: pain ? { set: pain.set, rep: pain.rep, severe: pain.type === 'severe' } : null,
      ...(s.ended_for && latest.outcome === 'stopped_user' && { ended_for: s.ended_for }),
      unanswered: [...new Set(s.log.filter((l) => l.exercise_id === e.id && l.type === 'unanswered').map((l) => topicOf(l.phrase)).map((q) => (q === 'side' || q === 'left' ? q : null)))],
      camera: seen ? { reps: seen, cues: [...cues] } : null,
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
