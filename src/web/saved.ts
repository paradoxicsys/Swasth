import { readMine, type Mine } from '../shared/saved.ts'
import { DONE } from './done.ts'

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
export interface Prefs { lang?: string; who?: string }
const MINE = 'swasth-exercises', PREFS = 'swasth-choices'
const store = (): Store | null => { try { return localStorage } catch { return null } }
const read = (key: string, from: Store | null): unknown => { try { return JSON.parse(from?.getItem(key) ?? 'null') } catch { return null } }
/** False when the phone would not keep it, for example in a private window. */
const write = (key: string, v: unknown, to: Store | null) => { try { to!.setItem(key, JSON.stringify(v)); return true } catch { return false } }

export const loadMine = (from = store()): Mine | null => readMine(read(MINE, from))
export const keepMine = (m: Mine, to = store()): boolean => readMine(m) !== null && write(MINE, m, to)
export const removeMine = (to = store()): boolean => { try { to?.removeItem(MINE); to?.removeItem(DONE); return true } catch { return false } }

export function loadPrefs(from = store()): Prefs {
  const p = read(PREFS, from) as Prefs | null
  return { ...(typeof p?.lang === 'string' && { lang: p.lang }), ...(typeof p?.who === 'string' && { who: p.who }) }
}
export const keepPrefs = (p: Prefs, to = store()): boolean => write(PREFS, { ...loadPrefs(to), ...p }, to)
