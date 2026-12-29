import { summarise, type Session } from '../shared/engine.ts'
import type { Exercise } from '../shared/types.ts'

// What was finished today, on this phone only. It is gone the next day, and it never leaves the phone.
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
export const DONE = 'swasth-done'
const store = (): Store | null => { try { return localStorage } catch { return null } }
/** The day on the user's own clock. */
export const dayOf = (at: number) => { const d = new Date(at); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` }
/** The left and the right side are two exercises. */
export const keyOf = (e: Pick<Exercise, 'name' | 'side'>) => `${e.name ?? ''}|${e.side ?? ''}`

export function loadDone(at = Date.now(), from = store()): string[] {
  try {
    const v = JSON.parse(from?.getItem(DONE) ?? 'null') as { day?: unknown; done?: unknown } | null
    return v?.day === dayOf(at) && Array.isArray(v.done) ? v.done.filter((x) => typeof x === 'string') : []
  } catch { return [] }
}
/** Only what was done in full. One that hurt or was left out is still open. */
export function keepDone(s: Session, at = Date.now(), to = store()): string[] {
  const rows = summarise(s), all = [...new Set([...loadDone(at, to), ...s.exercises.filter((_, i) => rows[i]!.outcome === 'completed').map(keyOf)])]
  try { to?.setItem(DONE, JSON.stringify({ day: dayOf(at), done: all })) } catch { /* then nothing is ticked */ }
  return all
}
/** What is left for today. When all of it is done, all of it can be done again. */
export function leftToday<E extends Pick<Exercise, 'name' | 'side' | 'excluded'>>(exercises: E[], done: string[]): E[] {
  const left = exercises.map((e) => (done.includes(keyOf(e)) ? { ...e, excluded: true } : e))
  return left.some((e) => !e.excluded) ? left : exercises
}
