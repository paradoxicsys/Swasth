import { join, merge, nothing, readKept, type Kept } from '../shared/account.ts'
import { keepAll, keepGone, loadGone, loadHistory } from './history.ts'
import { keepMine, keepPrefs, loadMine, loadPrefs, removeMine } from './saved.ts'

// The login itself is in a cookie that this code cannot read. Only the name and one date are kept here.
const KEY = 'swasth-account'
const store = (): Storage | null => { try { return localStorage } catch { return null } }
interface Me { name: string; removedAt?: number }
const me = (): Me | null => { try { const m = JSON.parse(store()?.getItem(KEY) ?? 'null') as Me | null; return typeof m?.name === 'string' ? m : null } catch { return null } }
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
  if (m && mine && m.removedAt) setMe({ name: m.name })
  return { mine, mineAt: mine?.at ?? me()?.removedAt ?? 0, past: loadHistory().past, gone: loadGone(), ...(p.lang && { lang: p.lang }), ...((p.who === 'man' || p.who === 'woman') && { who: p.who }) }
}
function toPhone(k: Kept) {
  if (k.mine) keepMine({ ...k.mine, at: k.mineAt }); else removeMine()
  keepAll(k.past); keepGone(k.gone)
  keepPrefs({ ...(k.lang && { lang: k.lang }), ...(k.who && { who: k.who }) })
}
const same = (a: Kept, b: Kept) => { const flat = (k: Kept) => JSON.stringify([k.mine && { ...k.mine, at: 0 }, k.mineAt, k.past, k.gone, k.lang, k.who]); return flat(a) === flat(b) }

let running: Promise<{ state: Synced; changed: boolean }> | null = null, again = false
/** Brings the phone and the account together. One at a time, and once more if something changed meanwhile. */
export function sync(): Promise<{ state: Synced; changed: boolean }> {
  if (running) { again = true; return running }
  const once = async (): Promise<{ state: Synced; changed: boolean }> => {
    try {
      const { name, data } = await ask<{ name: string; data: unknown }>('GET')
      const account = readKept(data) ?? nothing(), phone = onPhone(), all = merge(phone, account)
      const changed = !same(all, phone)
      if (changed) { toPhone(all); setMe({ name, ...(!all.mine && { removedAt: all.mineAt }) }) }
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

export interface Opened { name: string; account: Kept; phone: Kept }
/** Nothing on the phone or in the account changes until `settle`. */
export async function enter(how: 'signup' | 'login', body: { name?: string; phone: string; password: string }): Promise<Opened> {
  const { name, data } = await ask<{ name: string; data: unknown }>('POST', `/${how}`, body)
  return { name, account: readKept(data) ?? nothing(), phone: onPhone() }
}
export async function settle({ name, account, phone }: Opened, pick?: 'phone' | 'account'): Promise<void> {
  const all = join(phone, account, Date.now(), pick)
  await ask('PUT', '', all)
  toPhone(all)
  setMe({ name, ...(!all.mine && { removedAt: all.mineAt }) })
}
const clearPhone = () => { removeMine(); keepAll([]); try { store()?.removeItem('swasth-history') } catch { /* nothing to clear */ } keepGone([]); setMe(null) }
/** True when logged out. False when the latest changes are not in the account yet, unless the user insists. */
export async function leave(anyway = false): Promise<boolean> {
  if (!anyway && (await sync()).state !== 'ok') return false
  await ask('POST', '/logout')
  clearPhone()
  return true
}
export async function deleteAccount(): Promise<void> { await ask('DELETE'); setMe(null); keepGone([]) }
