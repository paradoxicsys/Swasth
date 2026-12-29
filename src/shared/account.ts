import { z } from 'zod'
import { readMine, type Mine } from './saved.ts'

/** A past session, as in web/history.ts: when, which exercises, and how each ended. */
const past = z.object({
  at: z.number(), sample: z.boolean(),
  rows: z.array(z.object({ name: z.string().max(200), outcome: z.enum(['not_started', 'started', 'completed', 'skipped', 'stopped_pain', 'stopped_user']), hurt: z.boolean().optional(), times: z.number().int().min(1).max(100).optional().catch(undefined) })).max(40),
})
export type PastRow = z.infer<typeof past>

/** Everything an account holds, besides the name. Never a photo, sound, video or note. */
export interface Kept {
  mine: Mine | null
  /** When the exercises were last started, changed or removed. The newer side wins. */
  mineAt: number
  past: PastRow[]
  /** Sessions the user deleted, so another phone does not bring them back. */
  gone: number[]
  lang?: string
  who?: string
}
/** Two months of twice a day. */
export const MOST_PAST = 120
/** The database takes 200 KB for everything, and a long Hindi sheet needs its share. */
const PAST_BYTES = 80_000
/** The newest sessions that fit. */
export const fitting = (past: PastRow[]) => { let room = PAST_BYTES; return past.slice(0, MOST_PAST).filter((p) => (room -= new TextEncoder().encode(JSON.stringify(p)).length) >= 0) }
const MOST_GONE = 200
export const nothing = (): Kept => ({ mine: null, mineAt: 0, past: [], gone: [] })

const kept = z.object({ mine: z.unknown(), mineAt: z.number().min(0), past: z.array(past).max(MOST_PAST), gone: z.array(z.number()).max(MOST_GONE), lang: z.string().max(10).optional(), who: z.enum(['man', 'woman']).optional() })
/** Checked on the way in and on the way out. Damaged exercises count as none, and the rest is kept. */
export function readKept(raw: unknown): Kept | null {
  const r = kept.safeParse(raw)
  return r.success ? { ...r.data, mine: r.data.mine ? readMine(r.data.mine) : null } as Kept : null
}

/** Every field repeats the sheet's words for its exercise. Stored once, a long Hindi sheet takes a tenth of the room. */
export function pack(k: Kept): unknown {
  if (!k.mine) return k
  const exercises = k.mine.plan.exercises.map((e) => ({
    ...e, fields: Object.fromEntries(Object.entries(e.fields).map(([f, m]) => { const { source_text: s, ...rest } = m; return [f, s === e.source_text ? rest : m] })),
  }))
  return { ...k, mine: { ...k.mine, plan: { ...k.mine.plan, exercises } } }
}
/** Undoes `pack`. Whatever does not look right is left for `readKept` to refuse. */
export function unpack(raw: unknown): unknown {
  const k = raw as { mine?: { plan?: { exercises?: unknown } } } | null
  const list = k?.mine?.plan?.exercises
  if (!Array.isArray(list)) return raw
  const exercises = list.map((e: { source_text?: unknown; fields?: object } | null) => (e?.fields && typeof e.fields === 'object'
    ? { ...e, fields: Object.fromEntries(Object.entries(e.fields).map(([f, m]) => [f, m && typeof m === 'object' && !('source_text' in m) ? { ...m, source_text: e.source_text } : m])) }
    : e))
  return { ...k, mine: { ...k!.mine, plan: { ...k!.mine!.plan, exercises } } }
}

/** Names an exercise well enough to tell whether both sides already knew it. */
const known = (e: Mine['plan']['exercises'][number]) => `${e.id} ${e.name}`
export const seenIn = (m: Mine | null) => m?.plan.exercises.map(known) ?? []
/** The newer exercises, plus any that were added to the older ones since both were last the same (`seen`). */
function both(newer: Kept, older: Kept, seen: string[]): Pick<Kept, 'mine' | 'mineAt'> {
  const have = newer.mine?.plan.exercises ?? [], names = new Set(have.map((e) => `${e.name} ${e.side}`))
  const added = (older.mine?.plan.exercises ?? []).filter((e) => !seen.includes(known(e)) && !names.has(`${e.name} ${e.side}`)).slice(0, 40 - have.length)
  if (!older.mine || !added.length) return { mine: newer.mine, mineAt: newer.mineAt }
  const ids = new Set(have.map((e) => e.id)), at = newer.mineAt + 1
  const fresh = added.map((e) => { let id = e.id; while (ids.has(id)) id = `${id}b`; ids.add(id); return { from: e.id, e: { ...e, id } } })
  const base = newer.mine ?? older.mine
  return { mineAt: at, mine: {
    ...base, at, plan: { ...base.plan, exercises: [...have, ...fresh.map((f) => f.e)] },
    figures: [...(newer.mine?.figures ?? []), ...fresh.filter((f) => older.mine!.figures.includes(f.from)).map((f) => f.e.id)],
  } }
}

/** This phone and the account, put together. Nothing is lost unless it was changed later or deleted. */
export function merge(phone: Kept, account: Kept, seen?: string[]): Kept {
  const gone = [...new Set([...phone.gone, ...account.gone])].sort((a, b) => b - a).slice(0, MOST_GONE)
  const all = new Map([...account.past, ...phone.past].map((p) => [p.at, p]))
  const newer = phone.mineAt >= account.mineAt ? phone : account
  const older = newer === phone ? account : phone
  return { ...account, ...phone, ...(seen ? both(newer, older, seen) : { mine: newer.mine, mineAt: newer.mineAt }), gone, past: fitting([...all.values()].filter((p) => !gone.includes(p.at)).sort((a, b) => b.at - a.at)) }
}
/** What an account sent. Null if any of it cannot be read: then nothing may be written over it. */
export function readAccount(raw: unknown): Kept | null {
  const k = readKept(raw)
  return k && (!(raw as { mine?: unknown }).mine || k.mine) ? k : null
}
/** A login on a phone whose exercises have no owner. Only a clear 'phone' puts any of them in the account. */
export function join(phone: Kept, account: Kept, now: number, pick?: 'phone' | 'account'): Kept {
  const lang = account.lang ?? phone.lang, who = account.who ?? phone.who
  const k = pick === 'phone' ? merge({ ...phone, mineAt: phone.mine ? now : -1 }, account) : account
  return { ...k, ...(lang && { lang }), ...(who && { who }) }
}
const shape = (m: Mine | null) => JSON.stringify(m?.plan.exercises.map(({ id: _id, ...e }) => e) ?? null)
/** Then the user chooses which exercises stay. */
export const mustChoose = (phone: Kept, account: Kept) => !!phone.mine && !!account.mine && shape(phone.mine) !== shape(account.mine)
/** Anything on the phone that the account does not have may be somebody else's, so the user is asked first. */
export const mustAsk = (phone: Kept, account: Kept) => (!!phone.mine && shape(phone.mine) !== shape(account.mine)) || phone.past.some((p) => !account.past.some((q) => q.at === p.at))

/** An Indian mobile number, or any number typed with its country code. Null if it cannot be one. */
export function phoneNumber(typed: string): string | null {
  // Hindi digits, and the unseen marks that come along when a number is copied.
  const t = typed.replace(/[०-९]/g, (d) => String('०१२३४५६७८९'.indexOf(d))).replace(/[\s().-]|\p{Cf}/gu, '').replace(/^\+910+/, '+91')
  if (/^\+?\d+$/.test(t) === false) return null
  if (t.startsWith('+')) return /^\+[1-9]\d{7,14}$/.test(t) && (!t.startsWith('+91') || /^\+91[6-9]\d{9}$/.test(t)) ? t : null
  const d = t.replace(/^0+/, '').replace(/^91(?=[6-9]\d{9}$)/, '')
  return /^[6-9]\d{9}$/.test(d) ? `+91${d}` : null
}
export const MIN_PASSWORD = 8
