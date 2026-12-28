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
    let swap = false
    const at = (bone: string, k: number) => { pose(k, k, 0, swap); scene.updateMatrixWorld(true); return person.bones[person.find(bone)]!.getWorldPosition(new Vector3()) }
    const angle = (a: string, b: string, c: string, k: number) => at(a, k).sub(at(b, k)).angleTo(at(c, k).sub(at(b, k))) * DEG
    return { at, person, scene, swap: (on: boolean) => { swap = on }, pose: (k: number) => { pose(k, k, 0, swap); scene.updateMatrixWorld(true) }, knee: (s: string, k: number) => angle(`upperleg01.${s}`, `lowerleg01.${s}`, `foot.${s}`, k) }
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
    // The lowest point of the shoe, since the ankle rises a little as the foot turns over the heel.
    const heel = (k: number) => { f.pose(k); let low = 9; const p = new Vector3(); for (const m of f.person.meshes) { const { position, skinIndex } = m.geometry.attributes; for (let v = 0; v < position!.count; v++) if (/R_Foot/.test(m.skeleton.bones[skinIndex!.getComponent(v, 0)]!.name)) low = Math.min(low, m.localToWorld(m.getVertexPosition(v, p)).y) } return low }
    for (const k of STEPS) expect(Math.abs(heel(k))).toBeLessThan(0.012)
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

  const still = (f: ReturnType<typeof look>, bones: string[], within = 0.006) => { for (const b of bones) for (const k of STEPS) expect(f.at(b, k).distanceTo(f.at(b, 0)), `${b} at ${k}`).toBeLessThan(within) }

  it('pelvic tilt: starts with a small arch and flattens it, while the chest and feet stay still', () => {
    const f = look('pelvic_tilt', 'both')
    still(f, ['foot.L', 'foot.R', 'spine01', 'spine02', 'upperarm01.L', 'upperarm01.R'], 0.012)
    // The pelvis turns backwards by 10 to 20 degrees and the hips hardly leave the floor.
    const turn = (k: number) => { const v = f.at('spine01', k).sub(f.at('upperleg01.R', k)); return Math.atan2(v.y, -v.x) * DEG }
    expect(turn(0) - turn(1)).toBeGreaterThan(10); expect(turn(0) - turn(1)).toBeLessThan(20)
    expect(Math.abs(f.at('upperleg01.R', 1).y - 0.115)).toBeLessThan(0.055)
  })

  it('bridge: hips rise until knees, hips and shoulders are in line, with shoulders and feet on the floor', () => {
    const f = look('bridge', 'both')
    still(f, ['foot.L', 'foot.R', 'upperarm01.L', 'upperarm01.R'])
    const knee = f.at('lowerleg01.R', 1), hip = f.at('upperleg01.R', 1), shoulder = f.at('upperarm01.R', 1)
    for (const v of [knee, hip, shoulder]) v.z = 0
    expect(knee.sub(hip).angleTo(shoulder.sub(hip)) * DEG).toBeGreaterThan(175)
    expect(hip.y - f.at('upperleg01.R', 0).y).toBeGreaterThan(0.12)
  })

  it('cat camel: hands under the shoulders, knees under the hips, and only the back rounds', () => {
    const f = look('cat_camel', 'both')
    still(f, ['wrist.L', 'wrist.R', 'lowerleg01.L', 'lowerleg01.R', 'foot.L', 'foot.R'], 0.01)
    for (const k of STEPS) {
      expect(Math.abs(f.at('wrist.R', k).x - f.at('upperarm01.R', k).x)).toBeLessThan(0.12)
      expect(Math.abs(f.at('lowerleg01.R', k).x - f.at('upperleg01.R', k).x)).toBeLessThan(0.02)
    }
    const rise = (k: number) => f.at('spine02', k).y - (f.at('upperleg01.R', k).y + f.at('upperarm01.R', k).y) / 2
    expect(rise(1) - rise(0)).toBeGreaterThan(0.08)
  })

  it.each(['left', 'right'] as const)('pendulum, %s: the good hand stays on the table and the other arm swings straight, below the shoulder', (side) => {
    const f = look('pendulum', side), [me, good] = side === 'left' ? ['L', 'R'] : ['R', 'L']
    still(f, [`wrist.${good}`, `upperarm01.${me}`, 'foot.L', 'foot.R'])
    expect(f.at(`wrist.${good}`, 0).y).toBeCloseTo(0.81, 1)
    const swing = (k: number) => f.at(`wrist.${me}`, k).x - f.at(`upperarm01.${me}`, k).x
    expect(swing(0)).toBeLessThan(-0.1); expect(swing(1)).toBeGreaterThan(0.1)
    for (const k of STEPS) { const s = f.at(`upperarm01.${me}`, k), w = f.at(`wrist.${me}`, k); expect(s.distanceTo(w)).toBeGreaterThan(0.44); expect(s.y - w.y).toBeGreaterThan(0.4); expect(w.y).toBeGreaterThan(0.3) }
  })

  it.each(['left', 'right'] as const)('wall walk, %s: the hand climbs the wall in a straight line and the shoulder does not lift', (side) => {
    const f = look('wall_walk', side), me = side === 'left' ? 'L' : 'R'
    still(f, [`upperarm01.${me}`, 'foot.L', 'foot.R'])
    for (const k of STEPS) expect(Math.abs(f.at(`wrist.${me}`, k).x - f.at(`wrist.${me}`, 0).x)).toBeLessThan(0.006)
    expect(f.at(`wrist.${me}`, 0).y).toBeLessThan(f.at(`upperarm01.${me}`, 0).y)
    expect(f.at(`wrist.${me}`, 1).y).toBeGreaterThan(f.at('head', 1).y + 0.1)
  })

  it('shoulder blade squeeze: the shoulders go back, not up', () => {
    const f = look('blade_squeeze', 'both')
    for (const s of ['L', 'R']) {
      expect(f.at(`upperarm01.${s}`, 0).x - f.at(`upperarm01.${s}`, 1).x).toBeGreaterThan(0.05)
      expect(f.at(`upperarm01.${s}`, 1).y).toBeLessThanOrEqual(f.at(`upperarm01.${s}`, 0).y + 0.005)
    }
  })

  const lowest = (f: ReturnType<typeof look>, k: number) => { f.pose(k); let y = 9; const p = new Vector3(); for (const m of f.person.meshes) for (let v = 0; v < m.geometry.attributes.position!.count; v += 3) y = Math.min(y, m.localToWorld(m.getVertexPosition(v, p)).y); return y }
  it.each(['sit_to_stand', 'calf_raise', 'hamstring_curl', 'knee_raise', 'hip_abduction', 'hip_extension', 'arm_raise', 'bird_dog'] as const)('%s: nothing sinks into the floor', (id) => {
    const f = look(id, id === 'hamstring_curl' ? 'right' : 'both')
    const limit = id === 'bird_dog' ? -0.04 : -0.02
    for (const k of [0, 0.1, 0.2, 0.35, 0.5, 0.75, 1]) expect(lowest(f, k), `at ${k}`).toBeGreaterThan(limit)
  }, 20000)

  it('sit to stand: leans forward over still feet, then stands upright', () => {
    const f = look('sit_to_stand', 'both')
    still(f, ['foot.L', 'foot.R'])
    expect(Math.abs(f.knee('R', 0) - 90)).toBeLessThan(18)
    // The hips do not slide on the seat before they lift.
    expect(f.at('upperleg01.R', 0.2).distanceTo(f.at('upperleg01.R', 0))).toBeLessThan(0.006)
    expect(f.knee('R', 1)).toBeGreaterThan(170)
    const back = (k: number) => { const v = f.at('neck01', k).sub(f.at('upperleg01.R', k)); return Math.atan2(v.x, v.y) * DEG }
    expect(back(0.35)).toBeGreaterThan(25); expect(back(0.35)).toBeLessThan(50); expect(Math.abs(back(1))).toBeLessThan(8)
    // Balanced as the hips leave the seat: the shoulders are over the feet.
    expect(f.at('upperarm01.R', 0.4).x).toBeGreaterThan(f.at('foot.R', 0.4).x - 0.05)
    for (let k = 0.3; k < 1; k += 0.1) expect(f.at('upperleg01.R', k + 0.1).y).toBeGreaterThanOrEqual(f.at('upperleg01.R', k).y - 0.002)
  })

  it('calf raise: toes stay down, knees stay straight, the body rises and the hands stay on the chair', () => {
    const f = look('calf_raise', 'both')
    still(f, ['toe1-1.L', 'toe1-1.R', 'wrist.L', 'wrist.R'], 0.01)
    for (const s of ['L', 'R']) { expect(f.at(`foot.${s}`, 1).y - f.at(`foot.${s}`, 0).y).toBeGreaterThan(0.36 * f.person.between(`foot.${s}`, `toe1-1.${s}`).length()); for (const k of STEPS) expect(f.knee(s, k)).toBeGreaterThan(172) }
    expect(f.at('head', 1).y - f.at('head', 0).y).toBeGreaterThan(0.36 * f.person.between('foot.R', 'toe1-1.R').length())
    expect(Math.abs(f.at('head', 1).x - f.at('head', 0).x)).toBeLessThan(0.07)
  })

  describe.each(['left', 'right'] as const)('standing, %s leg', (side) => {
    const [me, other] = side === 'left' ? ['L', 'R'] : ['R', 'L']
    const calm = (f: ReturnType<typeof look>) => still(f, [`foot.${other}`, `lowerleg01.${other}`, `wrist.${other}`, 'head', `upperarm01.${me}`])
    it('hamstring curl: the knees stay together and one heel lifts behind to a right angle', () => {
      const f = look('hamstring_curl', side); calm(f)
      still(f, [`lowerleg01.${me}`])
      expect(Math.abs(f.at('lowerleg01.L', 1).x - f.at('lowerleg01.R', 1).x)).toBeLessThan(0.02)
      expect(f.knee(me!, 1)).toBeGreaterThan(75); expect(f.knee(me!, 1)).toBeLessThan(100)
      expect(f.at(`foot.${me}`, 1).x).toBeLessThan(f.at(`lowerleg01.${me}`, 1).x - 0.3)
    })
    it('knee raise: the knee comes up in front, never above the hip', () => {
      const f = look('knee_raise', side); calm(f)
      const knee = f.at(`lowerleg01.${me}`, 1), hip = f.at(`upperleg01.${me}`, 1)
      expect(knee.y).toBeLessThanOrEqual(hip.y); expect(hip.y - knee.y).toBeLessThan(0.12); expect(knee.x - hip.x).toBeGreaterThan(0.3)
    })
    it('hip abduction: the straight leg goes out to its own side, and the body stays upright', () => {
      const f = look('hip_abduction', side); calm(f)
      const out = (k: number) => { const v = f.at(`foot.${me}`, k).sub(f.at(`upperleg01.${me}`, k)); return Math.atan2(v.z * (side === 'left' ? -1 : 1), -v.y) * DEG }
      expect(out(1)).toBeGreaterThan(20); expect(out(1)).toBeLessThan(35)
      for (const k of STEPS) expect(f.knee(me!, k)).toBeGreaterThan(172)
      expect(Math.abs(f.at(`foot.${me}`, 1).x - f.at(`foot.${me}`, 0).x)).toBeLessThan(0.05)
      // The foot points forwards.
      // Measured square to the shin, against how this foot points when it stands on the floor.
      const toes = (k: number) => { const shin = f.at(`foot.${me}`, k).sub(f.at(`lowerleg01.${me}`, k)).normalize(), v = f.at(`toe1-1.${me}`, k).sub(f.at(`foot.${me}`, k)); v.addScaledVector(shin, -v.dot(shin)); return Math.atan2(v.z, v.x) * DEG }
      expect(Math.abs(toes(1) - toes(0))).toBeLessThan(8)
    })
    it('hip extension: the straight leg goes behind and the back does not lean', () => {
      const f = look('hip_extension', side); calm(f)
      const v = f.at(`foot.${me}`, 1).sub(f.at(`upperleg01.${me}`, 1)), back = Math.atan2(-v.x, -v.y) * DEG
      expect(back).toBeGreaterThan(15); expect(back).toBeLessThan(30)
      for (const k of STEPS) expect(f.knee(me!, k)).toBeGreaterThan(172)
    })
  })

  it('quad set: a slightly bent knee straightens and the heel stays down', () => {
    const f = look('quad_set', 'right')
    expect(f.knee('R', 0)).toBeGreaterThan(150); expect(f.knee('R', 0)).toBeLessThan(170); expect(f.knee('R', 1)).toBeGreaterThan(171.5)
    for (const k of STEPS) { expect(Math.abs(f.at('foot.R', k).y - f.at('foot.R', 0).y)).toBeLessThan(0.006); expect(f.at('foot.L', k).distanceTo(f.at('foot.L', 0))).toBeLessThan(0.003) }
  })

  it.each([false, true])('bird dog, other side %s: opposite arm and leg come level with a flat back, and the other hand and knee stay down', (swapped) => {
    const f = look('bird_dog', 'both'); f.swap(swapped)
    const [arm, stay] = swapped ? ['L', 'R'] : ['R', 'L']
    still(f, [`wrist.${stay}`, `lowerleg01.${arm}`, `foot.${arm}`, 'spine01', 'spine02'], 0.01)
    const shoulder = f.at(`upperarm01.${arm}`, 1), hand = f.at(`wrist.${arm}`, 1), hip = f.at(`upperleg01.${stay}`, 1), foot = f.at(`foot.${stay}`, 1)
    expect(hand.x - shoulder.x).toBeGreaterThan(0.4); expect(Math.abs(hand.y - shoulder.y)).toBeLessThan(0.05)
    expect(hip.x - foot.x).toBeGreaterThan(0.7); expect(Math.abs(hip.y - foot.y)).toBeLessThan(0.08)
  })

  it('arm raise: the straight arm comes up in front to beside the ear', () => {
    const f = look('arm_raise', 'right')
    still(f, ['foot.L', 'foot.R', 'wrist.L', 'upperarm01.L'])
    // A real shoulder rises a little with the arm. More than this would be a shrug, which physios correct.
    const joint = STEPS.map((k) => f.at('upperarm01.R', k).sub(f.at('upperarm01.R', 0)))
    joint.forEach((d, n) => { expect(d.y).toBeGreaterThan(-0.001); if (n) expect(d.y).toBeGreaterThanOrEqual(joint[n - 1]!.y - 0.001) })
    const top = f.at('upperarm01.R', 1).sub(f.at('upperarm01.R', 0)); expect(top.y).toBeGreaterThan(0.03); expect(top.y).toBeLessThan(0.1); expect(Math.abs(top.x)).toBeLessThan(0.02); expect(Math.abs(top.z)).toBeLessThan(0.05)
    const v = (k: number) => f.at('wrist.R', k).sub(f.at('upperarm01.R', k))
    expect(v(0).y).toBeLessThan(-0.4); expect(v(0.5).x).toBeGreaterThan(0.4); expect(v(1).y).toBeGreaterThan(0.92 * v(0).length()); expect(v(1).x).toBeGreaterThan(-0.02)
    for (const k of STEPS) expect(v(k).length()).toBeGreaterThan(0.96 * f.person.between('upperarm01.R', 'lowerarm01.R').length() + 0.96 * f.person.between('lowerarm01.R', 'wrist.R').length())
  })

  it('neck rotation: only the head turns, 45 to 60 degrees, to the right and then to the left', () => {
    const f = look('neck_turn', 'both')
    still(f, ['upperarm01.L', 'upperarm01.R', 'wrist.L', 'wrist.R', 'foot.L'])
    const bone = f.person.bones[f.person.find('head')]!
    const face = (k: number) => { f.pose(k); return bone.matrixWorld.clone() }
    const turned = () => { const a = face(0), b = face(1); const d = new Vector3(1, 0, 0).transformDirection(b.multiply(a.invert())); expect(Math.abs(d.y)).toBeLessThan(0.02); return Math.atan2(d.z, d.x) * DEG }
    const right = turned(); f.swap(true); const left = turned()
    expect(right).toBeGreaterThan(45); expect(right).toBeLessThan(60); expect(left).toBeCloseTo(-right, 0)
  })
})
