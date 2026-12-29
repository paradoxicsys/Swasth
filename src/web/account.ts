import { join, merge, mustAsk, nothing, readAccount, seenIn, type Kept } from '../shared/account.ts'
import { keepAll, keepGone, loadGone, loadHistory, startKeeping, turnOff, undecided } from './history.ts'
import { keepNow, keepPicks } from './pages.ts'
import { keepMine, keepPrefs, loadMine, loadPrefs, removeMine } from './saved.ts'

// The login itself is in a cookie that this code cannot read. Only the name and one date are kept here.
const KEY = 'swasth-account'
const store = (): Storage | null => { try { return localStorage } catch { return null } }
/** `id` says whose exercises these are, so that they never end up in the account of the next person. */
interface Me { id: string; name: string; removedAt?: number; /** The exercises when the phone and the account were last the same. */ seen?: string[] }
const me = (): Me | null => { try { const m = JSON.parse(store()?.getItem(KEY) ?? 'null') as Me | null; return typeof m?.name === 'string' && typeof m.id === 'string' ? m : null } catch { return null } }
const TAB = 'swasth-tab', OUT = 'swasth-out'
const tab = (): Storage | null => { try { return sessionStorage } catch { return null } }
/** Whose data this tab has read. The copy in the tab's own storage is for a reload. */
let owner: string | null = null
const setMe = (m: Me | null) => { owner = m?.id ?? ''; try { tab()?.setItem(TAB, m?.id ?? '') } catch { /* then this tab forgets on the next visit */ } try { if (m) store()?.setItem(KEY, JSON.stringify(m)); else store()?.removeItem(KEY) } catch { /* then the next visit asks for the login */ } }
export const hasAccount = (): string | null => me()?.name ?? null

/** True when another tab has logged someone in or out, so what this tab still shows may not be theirs. */
export const changedHands = () => owner !== null && owner !== (me()?.id ?? '')
/** Before anything is read: the unfinished work of one person must not open for the next. */
export function startTab() {
  owner = me()?.id ?? ''
  try {
    const before = tab()?.getItem(TAB)
    // Work done without an account belongs to whoever is here.
    if (before && before !== owner) { keepNow(null); keepPicks([]) }
    tab()?.setItem(TAB, owner)
  } catch { /* nothing is kept in this tab */ }
}

export type Synced = 'waiting' | 'ok' | 'failed' | 'expired'
export class Refused extends Error { constructor(readonly status: number, message: string) { super(message) } }
const DOWN = 'Accounts are not reachable now. Your exercises are still on this phone.'

/** `id`: whose account this is about. The server refuses it if someone else is logged in by now. */
async function ask<T>(method: string, path = '', body?: unknown, id = me()?.id): Promise<T> {
  const res = await fetch(`/api/account${path}`, { method, signal: AbortSignal.timeout(20_000), headers: { ...(id && { 'x-swasth-id': id }), ...(body !== undefined && { 'content-type': 'application/json' }) }, ...(body !== undefined && { body: JSON.stringify(body) }) }).catch(() => { throw new Refused(0, DOWN) })
  const out = (await res.json().catch(() => null)) as (T & { message?: string }) | null
  if (!res.ok || !out) throw new Refused(res.status, out?.message ?? DOWN)
  return out
}

function onPhone(): Kept {
  const mine = loadMine(), m = me(), p = loadPrefs()
  if (m && mine && m.removedAt) { const { removedAt: _, ...rest } = m; setMe(rest) }
  return { mine, mineAt: mine?.at ?? me()?.removedAt ?? 0, past: loadHistory().past, gone: loadGone(), ...(p.lang && { lang: p.lang }), ...((p.who === 'man' || p.who === 'woman') && { who: p.who }) }
}
/** The user pressed Remove. Exercises that are only missing or unreadable here are never taken for removed. */
export const noteRemoved = () => { const m = me(); if (m) setMe({ ...m, removedAt: Date.now() }) }
/** False when the phone would not keep the exercises. */
function toPhone(k: Kept): boolean {
  const kept = k.mine ? keepMine({ ...k.mine, at: k.mineAt }) : removeMine()
  keepAll(k.past); keepGone(k.gone)
  keepPrefs({ ...(k.lang && { lang: k.lang }), ...(k.who && { who: k.who }) })
  return kept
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
      if (changedHands() || me()?.id !== id) return { state: 'expired', changed: false }
      const account = readAccount(data)
      if (!account) return { state: 'failed', changed: false }
      const phone = onPhone(), all = merge(phone, account, me()?.seen)
      const changed = !same(all, phone)
      const kept = !changed || toPhone(all)
      if (!same(all, account)) await ask('PUT', '', all, id)
      if (changedHands() || me()?.id !== id) return { state: 'expired', changed: false }
      setMe({ id, name, ...(!all.mine && all.mineAt > 0 && { removedAt: all.mineAt }), seen: seenIn(all.mine) })
      return { state: kept ? 'ok' : 'failed', changed }
    } catch (e) { return { state: e instanceof Refused && e.status === 401 ? 'expired' : 'failed', changed: false } }
  }
  running = (async () => {
    let r = await once()
    while (again) { again = false; const next = await once(); r = { state: next.state, changed: r.changed || next.changed } }
    return r
  })().finally(() => { running = null })
  return running
}

/** `others`: this phone still holds what belongs to another account, so none of it is in `phone`. `own`: it belongs to this one. */
export interface Opened { id: string; name: string; account: Kept; phone: Kept; others: boolean; own: boolean }
/** Nothing on the phone or in the account changes until `settle`. */
export async function enter(how: 'signup' | 'login', body: { name?: string; phone: string; password: string }): Promise<Opened> {
  // Without storage the app would forget whose login this is, and could save nothing.
  try { store()!.setItem('swasth-try', '1'); store()!.removeItem('swasth-try') } catch { throw new Refused(0, 'This browser does not let the app keep a login. A private window can cause that.') }
  // An earlier logout that never reached the server is finished first, so a wrong password cannot leave that login open.
  await finishLeaving()
  const { id, name, data } = await ask<Answer>('POST', `/${how}`, body)
  const account = readAccount(data)
  if (!account) throw new Refused(500, 'Your account could not be read. Nothing in it was changed.')
  const before = me(), others = !!before && before.id !== id
  return { id, name, account, phone: others ? nothing() : onPhone(), others, own: before?.id === id }
}
/** Exercises with no owner are on this phone, and the user has not yet said whose they are. */
export const unclaimed = (o: Opened) => !o.others && !o.own && mustAsk(o.phone, o.account)
export async function settle(o: Opened, pick?: 'phone' | 'account'): Promise<void> {
  const { id, name, account, phone, own } = o
  if (!pick && unclaimed(o)) throw new Error('not asked')
  const all = own ? merge(phone, account) : join(phone, account, Date.now(), pick)
  await ask('PUT', '', all, id)
  // Whether to keep sessions is one person's own choice. It never passes to the next one on a shared phone.
  const chosen = (own || pick === 'phone') && !undecided() ? loadHistory().on : null
  clearPhone()
  toPhone(all)
  if (chosen !== null) (chosen ? startKeeping : turnOff)()
  setMe({ id, name, ...(!all.mine && all.mineAt > 0 && { removedAt: all.mineAt }), seen: seenIn(all.mine) })
  try { store()?.removeItem(OUT) } catch { /* it no longer matches this login */ }
}
const clearPhone = () => { removeMine(); keepAll([]); try { store()?.removeItem('swasth-history') } catch { /* nothing to clear */ } keepGone([]); setMe(null); try { store()?.removeItem('swasth-choices') } catch { /* only a language */ } }
/** True when logged out. False when the latest changes are not in the account yet, unless the user insists. */
export async function leave(anyway = false): Promise<boolean> {
  if (!anyway && (await sync()).state !== 'ok') return false
  const id = me()?.id
  // Cleared first: with no internet the phone may still be handed to somebody else.
  clearPhone()
  try { store()?.setItem(OUT, id || '1') } catch { /* the login then ends by itself */ }
  await finishLeaving()
  return true
}
/** Ends a login that could not be ended earlier, for want of internet. */
export async function finishLeaving(): Promise<void> {
  try {
    const id = store()?.getItem(OUT)
    if (!id || me()) return
    await ask('POST', '/logout', undefined, id)
    store()?.removeItem(OUT)
  } catch (e) {
    // Refused: that login is over, or another person's has replaced it. Otherwise it is tried again at the next visit.
    if (e instanceof Refused && e.status === 401) try { store()?.removeItem(OUT) } catch { /* nothing kept */ }
  }
}
/** The login that has just been made is given up again. What is on the phone stays. */
export const giveUp = (o: { id: string }) => ask('POST', '/logout', undefined, o.id)
/** Also off this phone, or the next person's new account would take it in. */
export async function deleteAccount(): Promise<void> { await ask('DELETE'); clearPhone() }
