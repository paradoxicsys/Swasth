import { expect, it, describe } from 'vitest'
import { counts, FormTracker, ViewCheck, type Move, type Point } from '../src/shared/form.ts'
import type { MoveId } from '../src/shared/moves.ts'
import drawn from './fixtures/figure-moves.json' with { type: 'json' }

// A phone that is a little too close cuts off the head and shoulders. The legs can still be followed.
const SHOULDERS = [0, 7, 8, 11, 12], ELBOWS = [13, 14]
const names = (Object.keys(drawn.moves) as (keyof typeof drawn.moves)[]).filter((n) => counts(n.split(' ')[1] as MoveId))
const NEEDS_SHOULDER = new Set(['arm_raise', 'wall_walk', 'pendulum', 'bridge', 'knee_to_chest', 'bird_dog'])
function play(name: keyof typeof drawn.moves, hidden: number[], { n = 3, still = 0, sure = 0.9 } = {}) {
  const [, move, side] = name.split(' ') as [string, Move, 'right' | 'both'], frames = drawn.moves[name] as number[][], tr = new FormTracker(move, side), rep = 5600, seen = { ok: 0, all: 0 }, cues = new Set<string>()
  let reps = 0
  for (let t = 0; t < (still || 2500 + n * rep + 2500); t += 77) {
    const u = still || t < 2500 || t >= 2500 + n * rep ? 0 : (((t - 2500) % rep) / rep) * frames.length, i = Math.floor(u), a = frames[i]!, b = frames[(i + 1) % frames.length]!
    const v = a.map((x, c) => x + (b[c]! - x) * (u - i)), ps: Point[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0 }))
    drawn.joints.forEach((j, k) => { ps[j] = { x: v[k * 3]!, y: v[k * 3 + 1]!, visibility: hidden.includes(j) ? 0.1 : Math.min(v[k * 3 + 2]!, sure) } })
    const r = tr.frame(ps, drawn.aspect, t)
    if (r.rep) reps++
    if (r.cue) cues.add(r.cue)
    seen.all++
    if (r.view === 'ok') seen.ok++
  }
  return { reps, seen: seen.ok / seen.all, cues: [...cues] }
}

describe('somebody who is partly out of the picture', () => {
  it('leg exercises are counted without the shoulders, and nobody is told that they cannot be seen', () => {
    const legs = names.filter((n) => !NEEDS_SHOULDER.has(n.split(' ')[1]!))
    expect(legs.length).toBeGreaterThan(12)
    for (const name of legs) {
      const r = play(name, SHOULDERS)
      expect(r.reps, name).toBe(3)
      expect(r.seen, name).toBeGreaterThan(0.95)
      for (const cue of ['not_seen', 'sideways', 'face_me', 'upright', 'lean', 'other_side']) expect(r.cues, name).not.toContain(cue)
      expect(play(name, SHOULDERS, { still: 60_000 }).reps, name).toBe(0)
    }
  })
  it('arm exercises are counted without the elbow', () => {
    for (const name of names.filter((n) => /arm_raise|wall_walk|pendulum/.test(n))) {
      const r = play(name, ELBOWS)
      expect(r.reps, name).toBe(3)
      expect(r.cues, name).not.toContain('elbow')
    }
  })
  it('whoever has lines drawn over them is seen: half sure is enough for both', () => {
    for (const name of names) expect(play(name, [], { sure: 0.55 }).reps, name).toBe(3)
  })
  it('without the knee or the ankle there is nothing to count', () => {
    for (const name of names.filter((n) => /squat|knee_extension/.test(n))) {
      const r = play(name, [25, 26, 27, 28])
      expect(r.reps, name).toBe(0)
      expect(r.cues, name).toContain('not_seen')
    }
  })
  // From Ratnesh's review: these counted nothing.
  const SIDE_ON = names.filter((n) => /\b(squat|knee_extension|knee_raise|hip_extension)\b/.test(n))
  /** Plays it with the points changed first. */
  const changed = (name: keyof typeof drawn.moves, change: (ps: Point[], t: number, near: 0 | 1) => void, faults: (r: ReturnType<FormTracker['frame']>) => void = () => {}) => {
    const [, move, side] = name.split(' ') as [string, Move, 'right' | 'both'], frames = drawn.moves[name] as number[][], tr = new FormTracker(move, side), rep = 5600, lead = 6000
    let reps = 0
    for (let t = 0; t < lead + 3 * rep + 2500; t += 77) {
      const u = t < lead || t >= lead + 3 * rep ? 0 : (((t - lead) % rep) / rep) * frames.length, i = Math.floor(u), a = frames[i]!, b = frames[(i + 1) % frames.length]!
      const v = a.map((x, c) => x + (b[c]! - x) * (u - i)), ps: Point[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0 }))
      drawn.joints.forEach((j, k) => { ps[j] = { x: v[k * 3]!, y: v[k * 3 + 1]!, visibility: v[k * 3 + 2]! } })
      change(ps, t, side === 'both' ? (ps[25]!.visibility >= ps[26]!.visibility ? 0 : 1) : 1)
      const r = tr.frame(ps, drawn.aspect, t)
      if (r.rep) reps++
      faults(r)
    }
    return reps
  }
  it('somebody who faced the phone and then turned as asked is counted, also when the far shoulder is hidden', () => {
    expect(SIDE_ON.length).toBeGreaterThan(3)
    for (const name of SIDE_ON) expect(changed(name, (ps, t, near) => {
      const l = ps[11]!, r = ps[12]!, mid = (l.x + r.x) / 2
      if (t < 3000) { ps[11] = { ...l, x: mid - 0.12, visibility: 0.95 }; ps[12] = { ...r, x: mid + 0.12, visibility: 0.95 } } else ps[near ? 11 : 12] = { ...ps[near ? 11 : 12]!, visibility: 0.3 }
    }), name).toBe(3)
  })
  it('a guess that puts the hidden shoulders beside the hip does not stop the counting', () => {
    for (const name of SIDE_ON) expect(changed(name, (ps) => { for (const [s, h] of [[11, 23], [12, 24]] as const) ps[s] = { x: ps[h]!.x + 0.2, y: ps[h]!.y, visibility: 0.1 } }), name).toBe(3)
  })
  it('leaning that is only no longer seen gets no praise', () => {
    const name = names.find((n) => /knee_raise/.test(n))!, cues: string[] = []
    changed(name, (ps, t) => { for (const s of [11, 12]) ps[s] = t < 14_000 ? { ...ps[s]!, x: ps[s]!.x + 0.13 } : { ...ps[s]!, visibility: 0.1 } }, (r) => { if (r.cue) cues.push(r.cue) })
    expect(cues).toContain('upright')
    expect(cues).not.toContain('better')
  })
  it('knows an angle that can be counted from facing the phone', () => {
    const at = (wide: number) => { const v = new ViewCheck('squat'), frame = (drawn.moves[SIDE_ON.find((n) => /squat/.test(n))!] as number[][])[0]!, ps: Point[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0 })); drawn.joints.forEach((j, k) => { ps[j] = { x: frame[k * 3]!, y: frame[k * 3 + 1]!, visibility: 0.95 } })
      const tall = Math.hypot((ps[11]!.x - ps[23]!.x) * drawn.aspect, ps[11]!.y - ps[23]!.y), mid = (ps[11]!.x + ps[12]!.x) / 2, w = (wide * tall) / drawn.aspect / 2
      ps[11] = { ...ps[11]!, x: mid - w }; ps[12] = { ...ps[12]!, x: mid + w }
      let view = null; for (let t = 0; t < 1500; t += 77) view = v.frame(ps, drawn.aspect, t); return [view, v.countable] }
    expect(at(0.5)).toEqual(['sideways', true])
    expect(at(0.95)).toEqual(['sideways', false])
    expect(at(0.1)).toEqual(['ok', true])
  })
  // From the second review: the app has to ask them to move, and not stay silent or count a guess.
  const ABDUCTION = names.filter((n) => /\bhip_abduction\b/.test(n)), said = (cues: Set<string>) => (r: ReturnType<FormTracker['frame']>) => { if (r.cue) cues.add(r.cue) }
  it('somebody side-on, in an exercise that is seen from the front, is asked to face the phone', () => {
    expect(ABDUCTION).toHaveLength(2)
    for (const name of ABDUCTION) {
      const cues = new Set<string>()
      expect(changed(name, (ps) => {
        for (const [a, b] of [[11, 12], [23, 24]] as const) { const mid = (ps[a]!.x + ps[b]!.x) / 2; for (const j of [a, b]) ps[j] = { ...ps[j]!, x: mid + (ps[j]!.x - mid) * 0.15 } }
        ps[11] = { ...ps[11]!, visibility: 0.3 }
      }, said(cues)), name).toBe(0)
      expect([...cues], name).toEqual(['face_me'])
    }
  })
  it('somebody who does face the phone is counted, also with one shoulder unsure or hidden', () => {
    for (const name of ABDUCTION) for (const often of [5, 1]) {
      const cues = new Set<string>()
      expect(changed(name, (ps, t) => { if (Math.round(t / 77) % often === 0) ps[11] = { ...ps[11]!, visibility: 0.3 } }, said(cues)), name).toBe(3)
      expect([...cues], name).not.toContain('face_me')
    }
  })
  it('somebody who faces the phone with the shoulders out of the picture is asked to turn', () => {
    for (const name of names.filter((n) => /\b(squat|knee_extension)\b/.test(n))) {
      const cues = new Set<string>()
      expect(changed(name, (ps) => {
        const mid = (ps[23]!.x + ps[24]!.x) / 2
        for (const j of [11, 12]) ps[j] = { ...ps[j]!, visibility: 0.1 }
        for (const [l, r] of [[23, 24], [25, 26], [27, 28]] as const) { ps[l] = { ...ps[l]!, x: mid + 0.09, visibility: 0.9 }; ps[r] = { ...ps[r]!, x: mid - 0.09, visibility: 0.9 } }
      }, said(cues)), name).toBe(0)
      expect([...cues], name).toEqual(['sideways'])
    }
  })
  it('side-on without shoulders, a hip that jumps now and then stops nothing', () => {
    for (const name of names.filter((n) => /\b(squat|knee_extension)\b/.test(n))) expect(changed(name, (ps, t) => {
      for (const j of [11, 12]) ps[j] = { ...ps[j]!, visibility: 0.1 }
      ps[23] = { ...ps[23]!, x: ps[23]!.x + (Math.round(t / 77) % 7 ? 0.02 : 0.08) }
    }), name).toBe(3)
  })
  it('with the other side to the phone, the far leg is not counted from a guess', () => {
    for (const name of names.filter((n) => /\bknee_extension\b/.test(n))) {
      const cues = new Set<string>()
      expect(changed(name, (ps) => { for (const j of [11, 13, 15, 23, 25, 27, 29, 31]) { ps[j] = { ...ps[j + 1]!, visibility: 0.95 }; ps[j + 1] = { ...ps[j + 1]!, visibility: j === 11 ? 0.3 : 0.55 } } }, said(cues)), name).toBe(0)
      expect([...cues], name).toEqual(['other_side'])
    }
  })
})
