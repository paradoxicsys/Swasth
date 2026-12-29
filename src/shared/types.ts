import type { Trial } from './trial.ts'

// The contract between all three lanes. Change it only with everyone's agreement.

/** Whose voice speaks: it follows the figure they chose. */
export type Sounds = 'man' | 'woman'
export type Lang = 'hi-IN' | 'en-IN' | 'kn-IN' | Trial
export type Side = 'left' | 'right' | 'both'

/** What one session needs. */
export const AMOUNT_FIELDS = ['repetitions', 'duration_seconds', 'hold_seconds', 'sets', 'rest_seconds'] as const
/** When to do it, and until when. `for_days` holds weeks too: 6 weeks is 42. */
export const SCHEDULE_FIELDS = ['times_per_day', 'days_per_week', 'for_days'] as const
export const NUMBER_FIELDS = [...AMOUNT_FIELDS, ...SCHEDULE_FIELDS] as const
export const TEXT_FIELDS = ['name', 'instruction_text', 'side', 'frequency_text', 'precautions_text'] as const
export const FIELDS = [...TEXT_FIELDS, ...NUMBER_FIELDS] as const
export type AmountField = (typeof AMOUNT_FIELDS)[number]
export type ScheduleField = (typeof SCHEDULE_FIELDS)[number]
export type NumberField = (typeof NUMBER_FIELDS)[number]
export type FieldName = (typeof FIELDS)[number]

export interface ExerciseValues {
  name: string | null
  instruction_text: string | null
  side: Side | null
  repetitions: number | null
  duration_seconds: number | null
  hold_seconds: number | null
  sets: number | null
  rest_seconds: number | null
  times_per_day: number | null
  days_per_week: number | null
  for_days: number | null
  frequency_text: string | null
  precautions_text: string | null
}

/**
 * read       found on the sheet with good confidence
 * uncertain  found, but low confidence or not traceable to the source text: the user must check it
 * missing    not on the sheet; the value is null and stays null unless the user adds it
 * confirmed  an uncertain value the user has accepted as it is
 * edited     typed by the user
 */
export type FieldStatus = 'read' | 'uncertain' | 'missing' | 'confirmed' | 'edited'

export interface FieldMeta {
  status: FieldStatus
  confidence: number | null
  source_text: string | null
  reason?: string
}

export interface Exercise extends ExerciseValues {
  id: string
  source_text: string | null
  confidence: number | null
  needs_confirmation: boolean
  fields: Record<FieldName, FieldMeta>
  /** The user chose to leave this item out of the session. */
  excluded: boolean
  /** While checking the sheet: they said that this one matches it. */
  checked?: true
  /** Instruction wording to be spoken, reviewed by the user before the session. */
  spoken: Partial<Record<Lang, string>>
}

export interface Plan {
  source: 'sample' | 'document' | 'manual'
  exercises: Exercise[]
  confirmed_at: number | null
}

export type Intent =
  /** `later`: a longer break first. `skip_set`: only this set, not the exercise. */
  | 'later' | 'skip_set'
  | 'pause' | 'resume' | 'repeat' | 'next' | 'previous' | 'skip' | 'stop' | 'completed'
  | 'slower' | 'louder' | 'quieter'
  | 'pain_or_problem' | 'severe_symptom'
  /** Pain may have been mentioned: guidance pauses first, then we ask. */
  | 'possible_pain'
  | 'question' | 'other'
  /** One particular exercise, by its name, its number, or because it was left out. */
  | 'go_to'
  | 'report'

export interface Classification {
  intent: Intent
  /** Raw model output, kept for debugging. */
  probabilities: { pain: number; severe: number; unclear: number; intent: number; halt?: number; to_app?: number }
  thresholds: Record<string, number>
  /** Meant for the app, so the voice may answer if conversation is on. */
  talk: boolean
  /** Only their physio or doctor can really answer it. */
  refer: boolean
  /** They ask if they may do the exercise, or if it is right for them. */
  allowed?: boolean
  /** Nothing to do with their exercises, themselves or this app. */
  elsewhere?: boolean
  /** With 'go_to': the place in the list of the exercise they mean. null: they did not say which one clearly. */
  target: number | null
  /** With 'question': what they asked, when the sheet can answer it. */
  topic?: 'side' | 'left' | 'upcoming' | null
  /** While paused: how long a break they want, if they said. */
  minutes?: number | null
  /** Clearly said to somebody else. */
  aside?: boolean
}

export type ExtractStatus =
  | { state: 'processing' }
  | { state: 'done'; plan: Plan; path: 'extract' | 'parse'; took_ms: number }
  | { state: 'failed'; message: string; retryable: boolean }

/** Messages the server sends down the /api/stt socket. */
export type SttMessage =
  | { type: 'ready' }
  | { type: 'speech_start'; utterance: number }
  | { type: 'partial' | 'final'; text: string; utterance: number }
  | { type: 'error'; message: string; fatal: boolean }

/** What can be asked for by voice on the report. */
export type Wish = 'read' | 'pdf' | 'print' | 'send' | 'note' | 'quiet' | 'other'
