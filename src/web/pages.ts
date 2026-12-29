import { useCallback, useEffect, useRef, useState } from 'react'
import type { Session } from '../shared/engine.ts'
import { cameraMove } from '../shared/form.ts'
import { withAllFields, type Mine } from '../shared/saved.ts'
import type { Exercise, Plan } from '../shared/types.ts'

export type At = 'setup' | 'reading' | 'confirm' | 'amounts' | 'ready' | 'session' | 'summary' | 'account' | 'add' | 'pick'
/** One step in the browser's own history, so its Back button and a reload work. It holds no health details. */
export interface Page { at: At; index: number; depth: number; key: string; y: number }
/** What the user is working on. Kept in this tab only, so a reload does not lose it. Closing the tab does. */
export interface Now {
  plan?: Plan
  /** `plan` is a sheet that has just been read, and the user has not opened it yet. Any later change to the work ends this. */
  unopened?: boolean
  /** Pictures the user has said yes to, and the plan they said it about. */
  approved?: { plan: Plan; figures: string[] }
  start?: { mic: boolean; camera: boolean; /** The camera was offered before the session. */ asked?: boolean; figures: string[] }
  session?: Session
  notes?: string
  /** The days chosen for this plan. */
  span?: Mine['span']
  /** Asked for the camera on the first page, or before the session. */
  camera?: boolean
  /** The camera question before the session was answered for this plan, yes or no. */
  asked?: boolean
}

/** The session asks for the camera itself, unless it was answered before. A question nobody saw is not an answer. */
export const cameraOffered = (exercises: Exercise[], answered: boolean) => answered && exercises.some((e) => !e.excluded && cameraMove(e))

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const KEY = 'swasth-now', PICKS = 'swasth-picks'
const store = (): Store | null => { try { return sessionStorage } catch { return null } }
const read = <T,>(key: string, from: Store | null): T | null => { try { return JSON.parse(from?.getItem(key) ?? 'null') as T | null } catch { return null } }
const write = (key: string, v: unknown, to: Store | null) => { try { if (v === null) to?.removeItem(key); else to?.setItem(key, JSON.stringify(v)) } catch { /* a full or private tab only loses the reload */ } }

const filled = <T extends { exercises: Exercise[] }>(x?: T): T | undefined => (Array.isArray(x?.exercises) ? { ...x, exercises: x.exercises.map(withAllFields) } : x)
export function loadNow(from = store()): Now {
  const n = read<Now>(KEY, from) ?? {}
  return { ...n, ...(n.plan && { plan: filled(n.plan) }), ...(n.approved && { approved: { ...n.approved, plan: filled(n.approved.plan)! } }), ...(n.session && { session: filled(n.session) }) }
}
export const keepNow = (n: Now | null, to = store()) => write(KEY, n, to)
export const loadPicks = (from = store()): string[] => { const p = read<unknown>(PICKS, from); return Array.isArray(p) ? p.filter((x) => typeof x === 'string') : [] }
export const keepPicks = (p: string[], to = store()) => write(PICKS, p.length ? p : null, to)

const ENDED = new Set<Session['phase']>(['pain_stopped', 'completed', 'summary'])
export const underWay = (s?: Session) => !!s && s.seq > 0 && !ENDED.has(s.phase)
export const ended = (s?: Session) => !!s && s.seq > 0 && ENDED.has(s.phase)

const PAGES: At[] = ['setup', 'reading', 'confirm', 'amounts', 'ready', 'session', 'summary', 'account', 'add', 'pick']
/** A step whose work is gone, or that we cannot read, leads home and never to a broken page. */
export function readPage(raw: unknown, now: Now): Page {
  const p = (raw as { swasth?: Partial<Page> } | null)?.swasth
  const home: Page = { at: 'setup', index: 0, depth: typeof p?.depth === 'number' ? p.depth : 0, key: 'home', y: 0 }
  if (!p || !PAGES.includes(p.at!) || typeof p.index !== 'number' || typeof p.key !== 'string') return home
  const page = { ...home, ...p, y: p.y ?? 0 } as Page
  // The sheet was read before the page was reloaded, so there is nothing left to wait for.
  if (page.at === 'reading' && now.unopened && now.plan) page.at = 'confirm'
  const needs = page.at === 'summary' ? ended(now.session) : page.at === 'session' ? !!now.session && !!now.start && !!now.plan : page.at === 'setup' || page.at === 'reading' || page.at === 'account' || page.at === 'add' || page.at === 'pick' || !!now.plan?.exercises?.length
  return needs ? page : home
}

const fresh = () => Math.random().toString(36).slice(2, 9)

/** `leaving` runs before Back takes effect. If it returns true, the user stays on the page. */
export function usePages(now: { current: Now }, leaving: (from: Page, live: boolean) => boolean) {
  const [page, setPage] = useState<Page>(() => readPage(history.state, now.current))
  /** False after a reload: sound, microphone and camera may only start from a tap. */
  const [live, setLive] = useState(false)
  const here = useRef(page)
  const playing = useRef(false)
  const show = useCallback((p: Page, plays = false) => { here.current = p; playing.current = plays; setPage(p); setLive(plays) }, [])
  const put = (p: Page, how: 'pushState' | 'replaceState') => { try { history[how]({ swasth: p }, '') } catch { /* some browsers limit how often this may be called */ } }

  const go = useCallback((at: At, index = 0, playing = false) => {
    put({ ...here.current, y: window.scrollY }, 'replaceState')
    const p: Page = { at, index, depth: here.current.depth + 1, key: fresh(), y: 0 }
    put(p, 'pushState')
    show(p, playing)
  }, [show])
  /** Takes the place of this page, so Back does not return to something that is over. */
  const swap = useCallback((at: At, index = 0, playing = false) => {
    const p: Page = { ...here.current, at, index, key: fresh(), y: 0 }
    put(p, 'replaceState')
    show(p, playing)
  }, [show])
  const home = useCallback(() => {
    const { depth } = here.current
    if (depth === 0) return swap('setup')
    // Shown at once: the work may already be deleted, so the old page must not be drawn again.
    show({ at: 'setup', index: 0, depth: 0, key: fresh(), y: 0 })
    history.go(-depth)
  }, [show, swap])

  const asked = useRef(leaving)
  asked.current = leaving
  useEffect(() => {
    history.scrollRestoration = 'manual'
    put(here.current, 'replaceState')
    const pop = (ev: PopStateEvent) => {
      const from = here.current
      if (asked.current(from, playing.current)) { put(from, 'pushState'); return show({ ...from, key: fresh() }) }
      show(readPage(ev.state, now.current))
    }
    window.addEventListener('popstate', pop)
    return () => window.removeEventListener('popstate', pop)
  }, [now, show])

  return { page, live, go, swap, home, back: () => (here.current.depth > 0 ? history.back() : swap('setup')) }
}
