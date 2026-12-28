import { expect, it } from 'vitest'
import { FormTracker, type Point } from '../src/shared/form.ts'
import { frameOf, replay, type Frame } from '../src/shared/record.ts'
import real from './fixtures/real-moves.json' with { type: 'json' }
import { shaker } from './shaker.ts'

it('a saved recording has the points before smoothing, and plays back to the same result', () => {
  const { aspect, joints, frames } = real.squat, shake = shaker(5, 0.002, 0.7), live = new FormTracker('squat'), saved: Frame[] = []
  const seen = frames.map(([t, ...v]) => {
    const p: Point[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.95 }))
    joints.forEach((j, i) => { p[j] = { x: v[i * 3]! + shake(i * 2), y: v[i * 3 + 1]! + shake(i * 2 + 1), visibility: v[i * 3 + 2]! } })
    saved.push(frameOf({ t: t!, aspect, move: 'squat', side: null, phase: 'exercising', set: '0:1', holding: false }, p))
    expect(saved.at(-1)!.p![25]![0]).toBeCloseTo(p[25]!.x, 4)
    return live.frame(p, aspect, t!)
  })
  const again = replay(JSON.parse(JSON.stringify(saved)) as Frame[])
  const short = (x: typeof seen) => x.map((r) => `${r.rep} ${r.small} ${r.cue} ${r.view}`)
  expect(short(again)).toEqual(short(seen))
  expect(again.filter((r) => r.rep)).toHaveLength(5)
})
it('keeps the pictures in which nobody was found', () => expect(frameOf({ t: 1, aspect: 1, move: 'squat', side: null, phase: 'exercising', set: '0:1', holding: false }, null).p).toBeNull())
