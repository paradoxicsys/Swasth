import type { Exercise } from '../shared/types.ts'
import { dayOf } from './done.ts'
import type { Past } from './history.ts'

// The calendar is worked out from the past sessions the user chose to keep. It adds nothing: no score and no streak,
// because nobody should exercise through pain to keep a row of days going.

/** `hurt` wins over the others, so a day with pain never looks like a good one. */
export type DayState = 'done' | 'part' | 'hurt'

/** The names finished in one session. The left and the right side share a name, and both have to be done. */
const finished = (p: Past) => { const open = new Set(p.rows.filter((r) => r.outcome !== 'completed').map((r) => r.name)); return new Set(p.rows.map((r) => r.name).filter((n) => !open.has(n))) }
export const whole = (p: Past) => p.rows.length > 0 && p.rows.every((r) => r.outcome === 'completed')
export const hurtIn = (p: Past) => p.rows.filter((r) => r.outcome === 'stopped_pain').map((r) => r.name)

/** The sessions of each day on the user's own clock, oldest first. */
export function byDay(past: Past[]): Map<string, Past[]> {
  const days = new Map<string, Past[]>()
  for (const p of [...past].sort((a, b) => a.at - b.at)) days.set(dayOf(p.at), [...(days.get(dayOf(p.at)) ?? []), p])
  return days
}
/** Null when there was nothing but a sample: that is nobody's treatment. */
export function stateOf(sessions: Past[] = []): DayState | null {
  const own = sessions.filter((p) => !p.sample)
  if (!own.length) return null
  if (own.some((p) => hurtIn(p).length)) return 'hurt'
  // What was left in the morning may be finished in the evening.
  const did = new Set(own.flatMap((p) => [...finished(p)]))
  return own.every((p) => p.rows.length > 0 && p.rows.every((r) => did.has(r.name))) ? 'done' : 'part'
}

/** How much of a day was finished, from 0 to 1. Only for the ring around a day that is partly done. */
export function shareOf(sessions: Past[] = []): number {
  const own = sessions.filter((p) => !p.sample), all = new Set(own.flatMap((p) => p.rows.map((r) => r.name)))
  return all.size ? new Set(own.flatMap((p) => [...finished(p)])).size / all.size : 0
}

/** Noon, so that a change of the clocks never moves it to another day. */
const noon = (y: number, m: number, d: number) => new Date(y, m, d, 12)
const fromMonday = (d: Date) => (d.getDay() + 6) % 7
export function weekOf(at: number): Date[] {
  const d = new Date(at)
  return Array.from({ length: 7 }, (_, i) => noon(d.getFullYear(), d.getMonth(), d.getDate() - fromMonday(d) + i))
}
/** The days of a month, with nulls so that the first one stands under its weekday. */
export function monthOf(year: number, month: number): (Date | null)[] {
  const last = new Date(year, month + 1, 0).getDate()
  return [...Array<null>(fromMonday(noon(year, month, 1))).fill(null), ...Array.from({ length: last }, (_, i) => noon(year, month, i + 1))]
}

/** A number of the sheet, only when every exercise has the same one. Otherwise there is no single goal to show. */
export function shared(exercises: Exercise[], field: 'days_per_week' | 'times_per_day' | 'for_days'): number | null {
  const all = new Set(exercises.filter((e) => !e.excluded).map((e) => e[field]))
  return all.size === 1 ? [...all][0]! : null
}
