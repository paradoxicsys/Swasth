import type { Mine } from '../shared/saved.ts'
import type { Exercise, Plan } from '../shared/types.ts'
import { dayOf } from './done.ts'
import type { Past } from './history.ts'

// The calendar is worked out from the past sessions the user chose to keep. It adds nothing: no score and no streak,
// because nobody should exercise through pain to keep a row of days going.

/** `hurt` wins over the others, so a day with pain never looks like a good one. */
export type DayState = 'done' | 'part' | 'hurt'

/** The names finished in one session. The left and the right side share a name, and both have to be done. */
const finished = (p: Past) => { const open = new Set(p.rows.filter((r) => r.outcome !== 'completed').map((r) => r.name)); return new Set(p.rows.map((r) => r.name).filter((n) => !open.has(n))) }
export const whole = (p: Past) => p.rows.length > 0 && p.rows.every((r) => r.outcome === 'completed')
/** Also when the user went on and finished: the physio must still see it. */
export const hurtIn = (p: Past) => p.rows.filter((r) => r.hurt || r.outcome === 'stopped_pain').map((r) => r.name)

/** How many times a day the sheet asks for an exercise. Once, when it does not say. */
export type Times = (name: string) => number
const once: Times = () => 1
export const timesOf = (exercises: Exercise[]): Times => (name) => Math.max(1, ...exercises.filter((e) => !e.excluded && e.name === name).map((e) => e.times_per_day ?? 1))
/** Some sessions were kept as "own name (name on the sheet)". */
export const bySheet = (past: Past[], exercises: Exercise[]): Past[] => past.map((p) => ({ ...p, rows: p.rows.map((r) => ({ ...r, name: exercises.find((e) => e.name && r.name.endsWith(` (${e.name})`))?.name ?? r.name })) }))

/** The sessions of each day on the user's own clock, oldest first. */
export function byDay(past: Past[]): Map<string, Past[]> {
  const days = new Map<string, Past[]>()
  for (const p of [...past].sort((a, b) => a.at - b.at)) days.set(dayOf(p.at), [...(days.get(dayOf(p.at)) ?? []), p])
  return days
}
/** Null when there was nothing but a sample: that is nobody's treatment. */
/** For each exercise of the day: how often it was finished, and how often the sheet asks for it. */
const counted = (own: Past[], times: Times) => [...new Set(own.flatMap((p) => p.rows.map((r) => r.name)))].map((name) => ({ did: own.filter((p) => finished(p).has(name)).length, of: times(name) }))
export function stateOf(sessions: Past[] = [], times = once): DayState | null {
  const own = sessions.filter((p) => !p.sample)
  if (!own.length) return null
  if (own.some((p) => hurtIn(p).length)) return 'hurt'
  // What was left in the morning may be finished in the evening.
  return own.every((p) => p.rows.length > 0) && counted(own, times).every((x) => x.did >= x.of) ? 'done' : 'part'
}

/** How much of a day was finished, from 0 to 1. Only for the ring around a day that is partly done. */
export function shareOf(sessions: Past[] = [], times = once): number {
  const all = counted(sessions.filter((p) => !p.sample), times), of = all.reduce((n, x) => n + x.of, 0)
  return of ? all.reduce((n, x) => n + Math.min(x.did, x.of), 0) / of : 0
}

/** How each exercise went over many sessions, in the order they first came up. A session counts once, whatever its sides. */
export function tally(sessions: Past[]): { name: string; done: number; of: number; hurt: number }[] {
  const all = new Map<string, { name: string; done: number; of: number; hurt: number }>()
  for (const p of sessions) {
    const full = finished(p), hurt = new Set(hurtIn(p))
    for (const name of new Set(p.rows.map((r) => r.name))) { const t = all.get(name) ?? { name, done: 0, of: 0, hurt: 0 }; all.set(name, { name, done: t.done + +full.has(name), of: t.of + 1, hurt: t.hurt + +hurt.has(name) }) }
  }
  return [...all.values()]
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

/** The first day, and how many days there are. Null when neither the user nor the sheet has said. */
export interface Span { from: number; days: number | null }
/** The longest one on the sheet, and only when every exercise has one: otherwise some of them have no known end. */
const longest = (plan: Plan) => { const all = plan.exercises.filter((e) => !e.excluded).map((e) => e.for_days); return all.length && all.every((n) => n !== null) ? Math.max(...all as number[]) : null }
/** What the user chose comes first, then the sheet. */
export const spanOf = (m: Pick<Mine, 'plan' | 'span'>, now = Date.now()): Span => ({ from: m.span?.from ?? m.plan.confirmed_at ?? now, days: m.span?.days ?? longest(m.plan) })
const plus = (at: number, days: number) => { const d = new Date(at); return noon(d.getFullYear(), d.getMonth(), d.getDate() + days) }
export const lastDay = ({ from, days }: Span) => (days ? plus(from, days - 1) : null)
/** Where a new number of days is counted from: the first day, or today when there were no days yet or they are over. */
export const beginning = (span: Span, now = Date.now()) => { const last = lastDay(span); return last && dayOf(+last) !== dayOf(now) && +last < now || !last ? now : span.from }
/** The exercises of one day. One that the sheet ends sooner than the rest stops on its own last day. Which days of the week to rest is not known, so it is never made up. */
export function plannedOn(m: Pick<Mine, 'plan' | 'span'> | null, day: Date): Exercise[] {
  if (!m) return []
  const span = spanOf(m), last = lastDay(span), at = plus(+day, 0), active = m.plan.exercises.filter((e) => !e.excluded)
  if (!last || at < plus(span.from, 0) || at > last) return []
  const most = Math.max(...active.map((e) => e.for_days ?? Infinity))
  return active.filter((e) => e.for_days === null || e.for_days === most || at <= plus(span.from, e.for_days - 1))
}

/** A number of the sheet, only when every exercise has the same one. Otherwise there is no single goal to show. */
export function shared(exercises: Exercise[], field: 'days_per_week' | 'times_per_day' | 'for_days'): number | null {
  const all = new Set(exercises.filter((e) => !e.excluded).map((e) => e[field]))
  return all.size === 1 ? [...all][0]! : null
}
