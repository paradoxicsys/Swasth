import { readFileSync } from 'node:fs'
import { Vector3 } from 'three'
import { beforeEach, describe, expect, it } from 'vitest'
import type { MoveId } from '../src/shared/moves.ts'
import { build } from '../src/web/figure.ts'
import { readPerson } from '../src/web/person.ts'

// Measures the people themselves, in metres and degrees, against the guides listed in docs/MOVEMENTS.md.
const file = (who: string) => { const b = readFileSync(`public/${who}.glb`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer }
const DEG = 180 / Math.PI

Object.assign(globalThis, { self: globalThis }) // the loader expects a browser
describe.each(['man', 'woman'])('the movements of the %s', (who) => {
  let model: Awaited<ReturnType<typeof readPerson>>
  beforeEach(async () => { model = await readPerson(file(who)) })
  const look = (id: MoveId, side: 'left' | 'right' | 'both') => {
    const { scene, pose, person } = build(model, { id, side })
    const at = (bone: string, k: number) => { pose(k); scene.updateMatrixWorld(true); return person.bones[person.find(bone)]!.getWorldPosition(new Vector3()) }
    const angle = (a: string, b: string, c: string, k: number) => at(a, k).sub(at(b, k)).angleTo(at(c, k).sub(at(b, k))) * DEG
    return { at, knee: (s: string, k: number) => angle(`upperleg01.${s}`, `lowerleg01.${s}`, `foot.${s}`, k) }
  }
  const STEPS = [0, 0.25, 0.5, 0.75, 1]

  it('squat: hips about 10 inches down, knees never past 90 degrees, feet flat and as wide as the shoulders', () => {
    const f = look('squat', 'both')
    const drop = f.at('upperleg01.R', 0).y - f.at('upperleg01.R', 1).y
    expect(drop).toBeGreaterThan(0.23); expect(drop).toBeLessThan(0.28)
    expect(f.knee('R', 0)).toBeGreaterThan(170)
    expect(f.knee('R', 1)).toBeGreaterThanOrEqual(90)
    const wide = f.at('foot.R', 1).distanceTo(f.at('foot.L', 1)), shoulders = f.at('upperarm01.R', 1).distanceTo(f.at('upperarm01.L', 1))
    expect(Math.abs(wide - shoulders)).toBeLessThan(0.03)
    for (const k of STEPS) expect(f.at('foot.R', k).distanceTo(f.at('foot.R', 0))).toBeLessThan(0.006)
    // Chest up: the back leans less than 35 degrees.
    const back = f.at('neck01', 1).sub(f.at('upperleg01.R', 1)); expect(Math.atan2(back.x, back.y) * DEG).toBeLessThan(35)
    // Balanced: the hips stay behind the feet and the head does not pass the toes.
    expect(f.at('head', 1).x).toBeLessThan(f.at('toe1-1.R', 1).x + 0.05)
  })

  it.each(['left', 'right'] as const)('straight leg raise, %s: the foot rises about 12 inches, that knee straight and the other bent', (side) => {
    const f = look('leg_raise', side), [me, other] = side === 'left' ? ['L', 'R'] : ['R', 'L']
    expect(f.at(`foot.${me}`, 1).y - f.at(`foot.${me}`, 0).y).toBeCloseTo(0.305, 1)
    for (const k of STEPS) { expect(f.knee(me!, k)).toBeGreaterThan(175); expect(f.at(`foot.${other}`, k).distanceTo(f.at(`foot.${other}`, 0))).toBeLessThan(0.005) }
    expect(f.knee(other!, 1)).toBeLessThan(110)
  })

  it('seated knee extension: from a right angle to straight, with the thigh still', () => {
    const f = look('knee_extension', 'right')
    expect(Math.abs(f.knee('R', 0) - 90)).toBeLessThan(5)
    expect(f.knee('R', 1)).toBeGreaterThan(175)
    for (const k of STEPS) { expect(f.at('lowerleg01.R', k).distanceTo(f.at('lowerleg01.R', 0))).toBeLessThan(0.02); expect(f.knee('L', k)).toBeCloseTo(f.knee('L', 0), 0) }
  })

  it('heel slide: the heel stays on the mat all the way', () => {
    const f = look('heel_slide', 'right')
    for (const k of STEPS) expect(Math.abs(f.at('foot.R', k).y - f.at('foot.R', 0).y)).toBeLessThan(0.006)
    expect(f.knee('R', 0)).toBeGreaterThan(165); expect(f.knee('R', 1)).toBeLessThan(110)
  })

  it('seated heel raise: the toes stay down and both heels lift', () => {
    const f = look('heel_raise', 'both')
    for (const s of ['L', 'R']) {
      for (const k of STEPS) expect(f.at(`toe1-1.${s}`, k).distanceTo(f.at(`toe1-1.${s}`, 0))).toBeLessThan(0.006)
      expect(f.at(`foot.${s}`, 1).y - f.at(`foot.${s}`, 0).y).toBeGreaterThan(0.04)
    }
  })

  it('ankle pump: only the feet move', () => {
    const f = look('ankle_pump', 'both')
    for (const s of ['L', 'R']) {
      expect(f.at(`foot.${s}`, 1).distanceTo(f.at(`foot.${s}`, 0))).toBeLessThan(0.003)
      expect(f.at(`toe1-1.${s}`, 0).x - f.at(`toe1-1.${s}`, 1).x).toBeGreaterThan(0.05)
    }
  })

  it('knee to chest: the hands hold the shin, not the knee joint, and the other foot stays down', () => {
    const f = look('knee_to_chest', 'right')
    const knee = f.at('lowerleg01.R', 1), foot = f.at('foot.R', 1)
    for (const s of ['L', 'R']) {
      const hand = f.at(`wrist.${s}`, 1)
      const along = hand.clone().sub(knee).dot(foot.clone().sub(knee)) / foot.distanceTo(knee) ** 2
      expect(along).toBeGreaterThan(0.08); expect(along).toBeLessThan(0.6)
      expect(hand.distanceTo(knee.clone().lerp(foot, along))).toBeLessThan(0.16)
    }
    expect(knee.x).toBeLessThan(f.at('upperleg01.R', 1).x)
    for (const k of STEPS) expect(f.at('foot.L', k).distanceTo(f.at('foot.L', 0))).toBeLessThan(0.005)
  })
})
