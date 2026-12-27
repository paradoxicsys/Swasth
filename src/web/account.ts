import { join, merge, nothing, readKept, type Kept } from '../shared/account.ts'
import { keepAll, keepGone, loadGone, loadHistory } from './history.ts'
import { keepMine, keepPrefs, loadMine, loadPrefs, removeMine } from './saved.ts'

// The login itself is in a cookie that this code cannot read. Only the name and one date are kept here.
const KEY = 'swasth-account'
const store = (): Storage | null => { try { return localStorage } catch { return null } }
/** `id` says whose exercises these are, so that they never end up in the account of the next person. */
interface Me { id: string; name: string; removedAt?: number }
const me = (): Me | null => { try { const m = JSON.parse(store()?.getItem(KEY) ?? 'null') as Me | null; return typeof m?.name === 'string' && typeof m.id === 'string' ? m : null } catch { return null } }
const setMe = (m: Me | null) => { try { if (m) store()?.setItem(KEY, JSON.stringify(m)); else store()?.removeItem(KEY) } catch { /* then the next visit asks for the login */ } }
export const hasAccount = (): string | null => me()?.name ?? null

export type Synced = 'waiting' | 'ok' | 'failed' | 'expired'
export class Refused extends Error { constructor(readonly status: number, message: string) { super(message) } }
const DOWN = 'Accounts are not reachable now. Your exercises are still on this phone.'

async function ask<T>(method: string, path = '', body?: unknown): Promise<T> {
  const res = await fetch(`/api/account${path}`, { method, signal: AbortSignal.timeout(20_000), ...(body !== undefined && { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) }).catch(() => { throw new Refused(0, DOWN) })
  const out = (await res.json().catch(() => null)) as (T & { message?: string }) | null
  if (!res.ok || !out) throw new Refused(res.status, out?.message ?? DOWN)
  return out
}

function onPhone(): Kept {
  const mine = loadMine(), m = me(), p = loadPrefs()
  // The moment of a removal is noted the first time it is seen, so a later change elsewhere still wins.
  if (m && !mine && !m.removedAt) setMe({ ...m, removedAt: Date.now() })
  if (m && mine && m.removedAt) setMe({ id: m.id, name: m.name })
  return { mine, mineAt: mine?.at ?? me()?.removedAt ?? 0, past: loadHistory().past, gone: loadGone(), ...(p.lang && { lang: p.lang }), ...((p.who === 'man' || p.who === 'woman') && { who: p.who }) }
}
function toPhone(k: Kept) {
  if (k.mine) keepMine({ ...k.mine, at: k.mineAt }); else removeMine()
  keepAll(k.past); keepGone(k.gone)
  keepPrefs({ ...(k.lang && { lang: k.lang }), ...(k.who && { who: k.who }) })
}
const same = (a: Kept, b: Kept) => { const flat = (k: Kept) => JSON.stringify([k.mine && { ...k.mine, at: 0 }, k.mineAt, k.past, k.gone, k.lang, k.who]); return flat(a) === flat(b) }

interface Answer { id: string; name: string; data: unknown }
let running: Promise<{ state: Synced; changed: boolean }> | null = null, again = false
/** Brings the phone and the account together. One at a time, and once more if something changed meanwhile. */
export function sync(): Promise<{ state: Synced; changed: boolean }> {
  if (running) { again = true; return running }
  const once = async (): Promise<{ state: Synced; changed: boolean }> => {
    try {
      const { id, name, data } = await ask<Answer>('GET')
      // Somebody else has logged in here meanwhile. Nothing may pass between the two.
      if (me()?.id !== id) return { state: 'expired', changed: false }
      const account = readKept(data) ?? nothing(), phone = onPhone(), all = merge(phone, account)
      const changed = !same(all, phone)
      if (changed) { toPhone(all); setMe({ id, name, ...(!all.mine && { removedAt: all.mineAt }) }) }
      if (!same(all, account)) await ask('PUT', '', all)
      return { state: 'ok', changed }
    } catch (e) { return { state: e instanceof Refused && e.status === 401 ? 'expired' : 'failed', changed: false } }
  }
  running = (async () => {
    let r = await once()
    while (again) { again = false; const next = await once(); r = { state: next.state, changed: r.changed || next.changed } }
    return r
  })().finally(() => { running = null })
  return running
}

/** `others`: this phone still holds what belongs to another account, so none of it is in `phone`. */
export interface Opened { id: string; name: string; account: Kept; phone: Kept; others: boolean }
/** Nothing on the phone or in the account changes until `settle`. */
export async function enter(how: 'signup' | 'login', body: { name?: string; phone: string; password: string }): Promise<Opened> {
  const { id, name, data } = await ask<Answer>('POST', `/${how}`, body)
  const before = me(), others = !!before && before.id !== id
  return { id, name, account: readKept(data) ?? nothing(), phone: others ? nothing() : onPhone(), others }
}
export async function settle({ id, name, account, phone, others }: Opened, pick?: 'phone' | 'account'): Promise<void> {
  const all = join(phone, account, Date.now(), pick)
  await ask('PUT', '', all)
  if (others) clearPhone()
  toPhone(all)
  setMe({ id, name, ...(!all.mine && { removedAt: all.mineAt }) })
}
const clearPhone = () => { removeMine(); keepAll([]); try { store()?.removeItem('swasth-history') } catch { /* nothing to clear */ } keepGone([]); setMe(null) }
/** True when logged out. False when the latest changes are not in the account yet, unless the user insists. */
export async function leave(anyway = false): Promise<boolean> {
  if (!anyway && (await sync()).state !== 'ok') return false
  await ask('POST', '/logout')
  clearPhone()
  return true
}
/** The login that has just been made is given up again. What is on the phone stays. */
export const giveUp = () => ask('POST', '/logout')
export async function deleteAccount(): Promise<void> { await ask('DELETE'); setMe(null); keepGone([]) }
