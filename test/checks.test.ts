import { describe, expect, it } from 'vitest'
import { PROPOSED, ProposedChecks } from '../src/shared/checks.ts'
import { FormTracker, type Body, type Both, type Move, type Point, type Rest } from '../src/shared/form.ts'
import drawn from './fixtures/figure-moves.json' with { type: 'json' }
import { shaker } from './shaker.ts'

// Our own figures, moving correctly and with a mistake we made up. It shows that the sums hold, not that the limits suit people.
type Name = 'man sit_to_stand both' | 'woman sit_to_stand both' | 'man bridge both' | 'woman bridge both'
const names = ['man sit_to_stand both', 'woman sit_to_stand both', 'man bridge both', 'woman bridge both'] as Name[]
const moveOf = (n: Name) => n.split(' ')[1] as 'sit_to_stand' | 'bridge'
const all = Object.values(PROPOSED).flat()

/** Changes the points of one picture. x is in picture heights here, as in form.ts. */
type Mistake = (ps: Point[], side: 0 | 1) => void
interface Run { size?: number; from?: number; seed?: number; step?: number; mistake?: Mistake; share?: number }
/** What a tracker knows about a picture, and keeps to itself until it is connected. */
interface Inside { sides(ps: Point[], aspect: number): Both; pick(both: Both): Body; rest: Rest }
/** Every check that is raised at any time during three repetitions. */
function raised(name: Name, { size = 0, from = 0, seed = 1, step = 77, mistake, share = 1 }: Run = {}) {
  const frames = drawn.moves[name], first = frames[0]!, tr = new FormTracker(moveOf(name), 'both'), shake = shaker(seed, size, from), rep = 5600
  const inside = tr as unknown as Inside, watcher = new ProposedChecks(moveOf(name)), out = new Set<string>()
  for (let t = 0; t < 2500 + 3 * rep + 1200; t += step) {
    const u = t < 2500 || t >= 2500 + 3 * rep ? 0 : (((t - 2500) % rep) / rep) * frames.length, i = Math.floor(u), a = frames[i]!, b = frames[(i + 1) % frames.length]!
    const ps: Point[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0 }))
    const v = a.map((x, c) => { const y = x + (b[c]! - x) * (u - i); return c % 3 === 2 ? y : first[c]! + (y - first[c]!) * share })
    drawn.joints.forEach((j, k) => { ps[j] = { x: v[k * 3]! * drawn.aspect, y: v[k * 3 + 1]!, visibility: v[k * 3 + 2]! } })
    if (mistake) { mistake(ps, 0); mistake(ps, 1) }
    drawn.joints.forEach((j, k) => { const p = ps[j]!; ps[j] = { ...p, x: p.x / drawn.aspect + (size ? shake(k * 3) : 0), y: p.y + (size ? shake(k * 3 + 1) : 0) } })
    if (tr.frame(ps, drawn.aspect, t).view !== 'ok') continue
    const both = inside.sides(ps, drawn.aspect)
    for (const c of watcher.frame(inside.pick(both), both, inside.rest, t)) out.add(c.id)
  }
  return [...out]
}

const long = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
/** Straightens the knee by this many degrees: the shin and foot turn about it, away from the hips. */
const footOut = (by: number): Mistake => (ps, s) => {
  const knee = ps[25 + s]!, a = (-Math.sign(knee.x - ps[23 + s]!.x) * by * Math.PI) / 180
  for (const j of [27, 29, 31]) { const p = ps[j + s]!, x = p.x - knee.x, y = p.y - knee.y; ps[j + s] = { ...p, x: knee.x + x * Math.cos(a) - y * Math.sin(a), y: knee.y + x * Math.sin(a) + y * Math.cos(a) } }
}
const seated = (m: Mistake): Mistake => (ps, s) => { if (Math.abs(ps[23 + s]!.x - ps[25 + s]!.x) > 1.2 * (ps[25 + s]!.y - ps[23 + s]!.y)) m(ps, s) }
/** Bends the trunk forward by this many degrees, but only when the hips are well above the knees. */
const stoop = (by: number): Mistake => (ps, s) => {
  const hip = ps[23 + s]!, knee = ps[25 + s]!, way = Math.sign(ps[31 + s]!.x - ps[29 + s]!.x)
  if (knee.y - hip.y < 0.9 * long(hip, knee)) return
  const a = (way * by * Math.PI) / 180
  for (const j of [7, 11]) { const p = ps[j + s]!, x = p.x - hip.x, y = p.y - hip.y; ps[j + s] = { ...p, x: hip.x + x * Math.cos(a) - y * Math.sin(a), y: hip.y + x * Math.sin(a) + y * Math.cos(a) } }
}
/** Pushes the hips above the line, but only when they are already nearly there. */
const pushUp = (by: number): Mistake => (ps, s) => {
  const a = ps[11 + s]!, hip = ps[23 + s]!, b = ps[25 + s]!, line = a.y + ((hip.x - a.x) / (b.x - a.x)) * (b.y - a.y)
  if ((hip.y - line) / long(a, b) < 0.06) ps[23 + s] = { ...hip, y: hip.y - by * long(a, b) }
}
const MISTAKES: Record<string, Mistake> = { feet_far_out: seated(footOut(45)), not_upright: stoop(45), hips_too_high: pushUp(0.2), feet_far_away: footOut(70) }

describe('proposed checks', () => {
  it('are few, only for these two exercises, and explain themselves', () => {
    expect(Object.keys(PROPOSED)).toEqual(['sit_to_stand', 'bridge'] satisfies Move[])
    for (const list of Object.values(PROPOSED)) { expect(list.length).toBeGreaterThanOrEqual(2); expect(list.length).toBeLessThanOrEqual(4) }
    expect(new Set(all.map((c) => c.id)).size).toBe(all.length)
    for (const c of all) { expect(c.why).toMatch(/Limit/); expect(c.why).toMatch(/our guess/); expect(c.why).toMatch(/Wrong (?:when|for)/) }
  })
  it.each(names)('%s done correctly triggers none, whole or part of the way', (n) => {
    for (const share of [1, 0.7, 0.4]) expect(raised(n, { share }), String(share)).toEqual([])
  })
  it.each([0.003, 0.005, 0.008])('and none with shaking of %s', (size) => {
    for (const n of names) for (const from of [0, 0.7, 0.9]) for (const step of [77, 167]) for (const seed of [1, 2, 3]) {
      expect(raised(n, { size, from, seed, step }), `${n} ${from} ${step} ${seed}`).toEqual([])
    }
  }, 30_000)
  it.each(names)('%s: each made-up mistake triggers its own check and no other', (n) => {
    for (const { id } of PROPOSED[moveOf(n)]!) for (const run of [{}, { size: 0.005, from: 0.7 }, { step: 167 }]) expect(raised(n, { ...run, mistake: MISTAKES[id]! }), id).toEqual([id])
  })
  it('stays silent when a joint it needs is hidden', () => {
    const far = MISTAKES.feet_far_away!
    const hide: Mistake = (ps, s) => { far(ps, s); ps[27 + s] = { ...ps[27 + s]!, visibility: 0.3 } }
    expect(raised('man bridge both', { mistake: hide })).toEqual([])
  })
  it('one bad picture, or two on either side of a gap, is not a mistake', () => {
    const p = (x: number, y: number): Point => ({ x, y, visibility: 1 }), far = { ear: p(0, 0), shoulder: p(0, 0.5), elbow: p(0, 0), wrist: p(0, 0), hip: p(0.3, 0.5), knee: p(0.45, 0.35), ankle: p(0.7, 0.4), heel: p(0, 0), toe: p(0, 0) }
    const w = new ProposedChecks('bridge'), at = (t: number) => w.frame(far, { l: far, r: far, nose: p(0, 0) }, { flat: null, wide: null }, t).map((c) => c.id)
    expect([at(0), at(100), at(900), at(1200), at(1300)]).toEqual([[], [], [], [], ['feet_far_away']])
  })
  it('other exercises have none', () => { expect(PROPOSED.squat).toBeUndefined() })
})
