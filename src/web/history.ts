import { MOST_PAST } from '../shared/account.ts'
import type { Outcome, SummaryRow } from '../shared/engine.ts'

/** A past session: when, which exercises, and how each one ended. Never the sheet, the user's notes, words, sound or picture. */
export interface Past { at: number; sample: boolean; rows: { name: string; outcome: Outcome; /** Pain was reported, also when the exercise was finished after it. */ hurt?: boolean; /** How often a day the sheet asked for it then, so that a new sheet does not change the past. */ times?: number }[] }
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const KEY = 'swasth-history'
const OUTCOMES: Outcome[] = ['not_started', 'started', 'completed', 'skipped', 'stopped_pain', 'stopped_user']
const store = (): Store | null => { try { return localStorage } catch { return null } }

const valid = (p: Past) => typeof p?.at === 'number' && Array.isArray(p.rows) && p.rows.every((r) => typeof r?.name === 'string' && OUTCOMES.includes(r.outcome))

/** Off until the user turns it on. Anything we cannot read counts as nothing kept. */
export function loadHistory(from = store()): { on: boolean; past: Past[] } {
  try {
    const v = JSON.parse(from?.getItem(KEY) ?? 'null') as { on?: unknown; past?: unknown } | null
    return { on: v?.on === true, past: Array.isArray(v?.past) ? (v.past as Past[]).filter(valid) : [] }
  } catch { return { on: false, past: [] } }
}
const GONE = 'swasth-gone'
/** Sessions deleted here, so that an account does not bring them back. */
export const loadGone = (from = store()): number[] => { try { const g = JSON.parse(from?.getItem(GONE) ?? '[]') as unknown; return Array.isArray(g) ? g.filter((x) => typeof x === 'number') : [] } catch { return [] } }
export const keepGone = (g: number[], to = store()) => { try { if (g.length) to?.setItem(GONE, JSON.stringify([...new Set(g)].slice(-200))); else to?.removeItem(GONE) } catch { /* only matters with an account */ } }
/** With nothing to keep and nothing decided, it stays undecided. */
export const keepAll = (past: Past[], to = store()) => (!past.length && undecided(to)) || write(loadHistory(to).on || past.length > 0, past, to)
/** False when the phone would not keep it, for example in a private window. */
function write(on: boolean, past: Past[], to: Store | null): boolean {
  if (!to) return false
  try { to.setItem(KEY, JSON.stringify({ on, past })); return true } catch { return false }
}
/** `rows` with the names on the sheet, so that a day in another language is still the same exercise. */
export function keepSession(at: number, rows: (SummaryRow & { times?: number | null })[], sample: boolean, to = store()): boolean {
  const one: Past = { at, sample, rows: rows.map(({ name, outcome, pain_at, times }) => ({ name, outcome, ...(pain_at && { hurt: true }), ...(times && { times }) })) }
  return write(true, [one, ...loadHistory(to).past.filter((p) => p.at !== at)].slice(0, MOST_PAST), to)
}
/** Nobody has turned it on or off yet. A choice once made is never changed for the user. */
export const undecided = (from = store()) => { try { return !!from && from.getItem(KEY) === null } catch { return false } }
/** Turned on before there is anything to keep. */
export const startKeeping = (to = store()) => write(true, loadHistory(to).past, to)
/** A "no", with the older sessions left as they are. */
export const turnOff = (to = store()) => write(false, loadHistory(to).past, to)
/** Turns it off and takes this session back out. Older ones stay until the user deletes them. */
export function stopKeeping(at: number, to = store()): boolean {
  return write(false, loadHistory(to).past.filter((p) => p.at !== at), to)
}
export function deleteHistory(to = store()): boolean {
  try { to?.removeItem(KEY); return true } catch { return false }
}
