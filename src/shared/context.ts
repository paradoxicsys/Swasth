import { current, nextUp, summarise, type Outcome, type Phase, type Session } from './engine.ts'
import { render } from './lines.ts'
import type { Lang, Side } from './types.ts'

// What the models are told about the session, so that "is this one okay?" means something to them.
// It holds the confirmed plan and the count so far. Nothing here is stored.

export type Feeling = 'good' | 'tired' | 'sore'
/** Typed by the user before a session, if they want to. Kept in memory only. */
export interface Profile { name: string; goal: string; feeling: Feeling | null }
export const NO_PROFILE: Profile = { name: '', goal: '', feeling: null }
export interface Turn { who: 'user' | 'app'; text: string }
export const TURNS = 6

export interface TalkContext {
  phase: Phase
  exercise: {
    name: string | null; instruction: string | null; side: Side | null; warning: string | null; frequency: string | null
    repetitions: number | null; duration_seconds: number | null; hold_seconds: number | null; sets: number | null; rest_seconds: number | null
  }
  set: number
  /** Known only when the app itself counts. */
  reps_left: number | null
  seconds_left: number | null
  next: string | null
  all: { name: string; outcome: Outcome }[]
  app_said: string | null
}

const cut = (s: string | null, n: number) => s?.trim().slice(0, n) || null

export function contextOf(s: Session, lang: Lang): TalkContext {
  const e = current(s)
  const doing = s.phase === 'paused' ? s.resume_to : s.phase
  const working = doing === 'exercising' || doing === 'holding'
  return {
    phase: s.phase,
    exercise: {
      name: cut(e.name, 200), instruction: cut(e.spoken[lang] ?? e.instruction_text, 600), side: e.side, warning: cut(e.precautions_text, 400), frequency: cut(e.frequency_text, 200),
      repetitions: e.repetitions, duration_seconds: e.duration_seconds, hold_seconds: e.hold_seconds, sets: e.sets, rest_seconds: e.rest_seconds,
    },
    set: s.set,
    reps_left: working && e.repetitions && e.hold_seconds && !e.duration_seconds ? e.repetitions - s.rep + 1 : null,
    seconds_left: s.remaining_ms !== null && (e.duration_seconds || doing === 'resting') ? Math.ceil(s.remaining_ms / 1000) : null,
    next: cut(s.exercises[nextUp(s) ?? -1]?.name ?? null, 200),
    all: summarise(s).slice(0, 40).map(({ name, outcome }) => ({ name: name.slice(0, 200), outcome })),
    app_said: s.line ? cut(render(s.line, e, lang, s.teach), 600) : null,
  }
}
