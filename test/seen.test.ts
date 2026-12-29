import { expect, it, describe } from 'vitest'
import { counts, FormTracker, type Move, type Point } from '../src/shared/form.ts'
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
})
