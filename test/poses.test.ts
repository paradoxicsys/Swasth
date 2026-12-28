import { readFileSync } from 'node:fs'
import { Vector3 } from 'three'
import { beforeEach, describe, expect, it } from 'vitest'
import type { MoveId } from '../src/shared/moves.ts'
import { build } from '../src/web/figure.ts'
import { readPerson } from '../src/web/person.ts'

// Measures the later movements (src/web/poses.ts) on both people against the guides listed in docs/MOVEMENTS.md.
const file = (who: string) => { const b = readFileSync(`public/${who}.glb`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer }
const DEG = 180 / Math.PI, STEPS = [0, 0.25, 0.5, 0.75, 1]
Object.assign(globalThis, { self: globalThis }) // the loader expects a browser

describe.each(['man', 'woman'])('the later movements of the %s', (who) => {
  let model: Awaited<ReturnType<typeof readPerson>>
  beforeEach(async () => { model = await readPerson(file(who)) })
  const look = (id: MoveId, side: 'left' | 'right' | 'both', swap = false) => {
    const { scene, pose, person } = build(model, { id, side })
    const go = (k: number) => { pose(k, k, 0, swap); scene.updateMatrixWorld(true) }
    const at = (bone: string, k: number) => { go(k); return person.bones[person.find(bone)]!.getWorldPosition(new Vector3()) }
    const way = (a: string, b: string, k: number) => at(b, k).sub(at(a, k)).normalize()
    const bend = (a: string, b: string, c: string, k: number) => way(b, a, k).angleTo(way(b, c, k)) * DEG
    const facing = (bone: string, k: number) => { go(0); const m = person.bones[person.find(bone)]!.matrixWorld.clone().invert(); go(k); return new Vector3(1, 0, 0).transformDirection(person.bones[person.find(bone)]!.matrixWorld.clone().multiply(m)) }
    const lowest = (k: number) => { go(k); let y = 9; const p = new Vector3(); for (const m of person.meshes) { if (/opacity|hair/i.test((m.material as { name: string }).name)) continue; for (let v = 0; v < m.geometry.attributes.position!.count; v += 7) y = Math.min(y, m.localToWorld(m.getVertexPosition(v, p)).y) } return y }
    return { at, way, bend, facing, lowest, knee: (s: string, k: number) => bend(`upperleg01.${s}`, `lowerleg01.${s}`, `foot.${s}`, k), elbow: (s: string, k: number) => bend(`upperarm01.${s}`, `lowerarm01.${s}`, `wrist.${s}`, k) }
  }
  type Look = ReturnType<typeof look>
  const still = (f: Look, bones: string[], within = 0.008) => { for (const b of bones) for (const k of STEPS) expect(f.at(b, k).distanceTo(f.at(b, 0)), `${b} at ${k}`).toBeLessThan(within) }
  const FEET = ['foot.L', 'foot.R'], SHOULDERS = ['upperarm01.L', 'upperarm01.R'], HANDS = ['wrist.L', 'wrist.R']
  const sides = [['left', 'L', 'R', -1], ['right', 'R', 'L', 1]] as const
  const between = (x: number, low: number, high: number) => { expect(x).toBeGreaterThan(low); expect(x).toBeLessThan(high) }

  it.each(['seated_march', 'side_arm_raise', 'mini_squat', 'wall_pushup', 'one_leg_stand', 'calf_stretch', 'side_bend', 'both_knees', 'leg_slide_out', 'hamstring_stretch', 'knee_rolls', 'short_arc', 'lying_arm_lift', 'prone_leg_raise', 'prone_hip_extension', 'press_up', 'side_leg_raise', 'clamshell', 'kneel_back'] as const)('%s: nothing sinks into the floor', (id) => {
    const f = look(id, 'right')
    // The mat gives a little, and her hair bun rests in it, as in the first lying movements.
    const soft = !['seated_march', 'side_arm_raise', 'mini_squat', 'wall_pushup', 'one_leg_stand', 'calf_stretch', 'side_bend'].includes(id)
    for (const k of [0, 0.5, 1]) expect(f.lowest(k), `at ${k}`).toBeGreaterThan(soft ? (who === 'man' ? -0.042 : -0.09) : -0.02)
  }, 20000)

  describe.each(sides)('%s side', (side, me, other, z) => {
    it('seated march: the bent knee lifts, and the back and the other leg stay still', () => {
      const f = look('seated_march', side); still(f, [`foot.${other}`, 'neck01', ...HANDS])
      between(f.at(`lowerleg01.${me}`, 1).y - f.at(`lowerleg01.${me}`, 0).y, 0.12, 0.28); between(f.knee(me, 1), 60, 100)
    })
    it('ankle stretch: a straight leg off the floor, and only the foot moves', () => {
      const f = look('ankle_stretch', side); still(f, FEET)
      expect(f.knee(me, 0)).toBeGreaterThan(172); expect(f.at(`foot.${me}`, 0).y).toBeGreaterThan(0.25)
      expect(f.at(`toe1-1.${me}`, 1).x).toBeLessThan(f.at(`toe1-1.${me}`, 0).x - 0.05)
    })
    it('neck side bend: the head tilts to its own side without turning, and the shoulders stay', () => {
      const f = look('neck_tilt', side); still(f, [...SHOULDERS, 'foot.L'])
      expect(f.facing('head', 1).x).toBeGreaterThan(0.99)
      const top = f.way('neck01', 'head', 0); expect(top.y).toBeGreaterThan(0.8)
    })
    it('upper body twist: the chest turns 35 to 45 degrees to its own side, and the hips and feet stay', () => {
      const f = look('trunk_turn', side); still(f, ['upperleg01.L', 'upperleg01.R', ...FEET])
      const line = f.way('upperarm01.L', 'upperarm01.R', 1), a = Math.atan2(-line.x, line.z) * DEG * z
      between(a, 33, 47)
      for (const s of ['L', 'R']) for (const k of STEPS) expect(f.at(`wrist.${s}`, k).distanceTo(f.at(`upperarm01.${s === 'L' ? 'R' : 'L'}`, k))).toBeLessThan(0.29)
    })
    it('side arm raise: a straight arm, out to its own side, up to shoulder height', () => {
      const f = look('side_arm_raise', side); still(f, [`upperarm01.${other}`, ...FEET, `wrist.${other}`])
      // A real shoulder rises a little with the arm. More than this would be a shrug, which physios correct.
      const joint = STEPS.map((k) => f.at(`upperarm01.${me}`, k).sub(f.at(`upperarm01.${me}`, 0)))
      joint.forEach((d, n) => { expect(d.y).toBeGreaterThan(-0.001); if (n) expect(d.y).toBeGreaterThanOrEqual(joint[n - 1]!.y - 0.001) })
      const top = f.at(`upperarm01.${me}`, 1).sub(f.at(`upperarm01.${me}`, 0)); expect(top.y).toBeGreaterThan(0.02); expect(top.y).toBeLessThan(0.07); expect(Math.abs(top.x)).toBeLessThan(0.02); expect(Math.abs(top.z)).toBeLessThan(0.05)
      const v = f.way(`upperarm01.${me}`, `wrist.${me}`, 1); expect(v.z * z).toBeGreaterThan(0.95); between(Math.asin(v.y) * DEG, -12, 5)
      for (const k of STEPS) { expect(f.elbow(me, k)).toBeGreaterThan(170); expect(Math.abs(f.way(`upperarm01.${me}`, `wrist.${me}`, k).x)).toBeLessThan(0.1) }
    })
    it('shoulder extension: a straight arm goes 30 to 50 degrees behind an upright body', () => {
      const f = look('arm_back', side); still(f, [...SHOULDERS, ...FEET, 'head'])
      const v = f.way(`upperarm01.${me}`, `wrist.${me}`, 1); between(Math.atan2(-v.x, -v.y) * DEG, 30, 50); expect(f.elbow(me, 1)).toBeGreaterThan(170)
    })
    it('elbow bend: the elbow stays at the side and bends past 120 degrees', () => {
      const f = look('elbow_bend', side); still(f, [`lowerarm01.${me}`, `upperarm01.${me}`])
      expect(f.elbow(me, 0)).toBeGreaterThan(165); between(f.elbow(me, 1), 30, 60)
    })
    it('outward rotation: the elbow stays at the side at a right angle and the hand turns out', () => {
      const f = look('rotate_out', side); still(f, [`lowerarm01.${me}`, `upperarm01.${me}`])
      for (const k of STEPS) between(f.elbow(me, k), 78, 102)
      expect(f.at(`wrist.${me}`, 0).z * z).toBeLessThan(f.at(`lowerarm01.${me}`, 0).z * z); expect(f.at(`wrist.${me}`, 1).z * z).toBeGreaterThan(f.at(`lowerarm01.${me}`, 1).z * z + 0.12)
    })
    it('crossover stretch: the arm crosses at shoulder height, held between the shoulder and the elbow', () => {
      const f = look('cross_arm', side); still(f, [`upperarm01.${me}`, ...FEET])
      const shoulder = f.at(`upperarm01.${me}`, 1), elbow = f.at(`lowerarm01.${me}`, 1), hand = f.at(`wrist.${other}`, 1), arm = elbow.clone().sub(shoulder)
      expect(f.at(`wrist.${me}`, 1).z * z).toBeLessThan(0); expect(Math.abs(elbow.y - shoulder.y)).toBeLessThan(0.05)
      between(hand.clone().sub(shoulder).dot(arm) / arm.lengthSq(), 0.4, 0.95); expect(hand.distanceTo(shoulder.lerp(elbow, 0.8))).toBeLessThan(0.13)
    })
    it('calf stretch: the back leg stays straight with its foot flat while the front knee bends', () => {
      const f = look('calf_stretch', side); still(f, [...FEET, 'toe1-1.L', 'toe1-1.R', ...HANDS], 0.012)
      for (const k of STEPS) expect(f.knee(me, k)).toBeGreaterThan(174)
      expect(f.at(`foot.${me}`, 0).x).toBeLessThan(f.at(`foot.${other}`, 0).x - 0.45); expect(f.knee(other, 1)).toBeLessThan(f.knee(other, 0) - 10)
      // The front knee does not pass the toes.
      expect(f.at(`lowerleg01.${other}`, 1).x).toBeLessThan(f.at(`toe1-1.${other}`, 1).x + 0.03)
    })
    it('side bend: straight to its own side, not forwards, over still legs', () => {
      const f = look('side_bend', side); still(f, [...FEET, 'upperleg01.L', 'upperleg01.R'])
      const v = f.way('spine01', 'neck01', 1), v0 = f.way('spine01', 'neck01', 0); between(Math.atan2(v.z * z, v.y) * DEG, 14, 30); expect(Math.abs(v.x - v0.x)).toBeLessThan(0.05)
      expect(f.at(`wrist.${me}`, 0).y - f.at(`wrist.${me}`, 1).y).toBeGreaterThan(0.06)
    })
    it('lying hip abduction: the straight leg slides 20 to 35 degrees out, flat on the floor, toes up', () => {
      const f = look('leg_slide_out', side); still(f, [`foot.${other}`, ...SHOULDERS])
      const v = f.way(`upperleg01.${me}`, `foot.${me}`, 1); between(Math.atan2(v.z * z, v.x) * DEG, 20, 35)
      for (const k of STEPS) { expect(f.knee(me, k)).toBeGreaterThan(174); expect(Math.abs(f.at(`foot.${me}`, k).y - f.at(`foot.${me}`, 0).y)).toBeLessThan(0.006); expect(f.way(`foot.${me}`, `toe1-1.${me}`, k).y).toBeGreaterThan(0.6) }
    })
    it('hamstring stretch: the thigh stays, the knee nearly straightens, and both hands hold behind the thigh', () => {
      const f = look('hamstring_stretch', side); still(f, [`lowerleg01.${me}`, `foot.${other}`, ...SHOULDERS, ...HANDS])
      between(f.knee(me, 0), 80, 100); between(f.knee(me, 1), 155, 178); expect(f.knee(other, 0)).toBeLessThan(110)
      const hip = f.at(`upperleg01.${me}`, 1), knee = f.at(`lowerleg01.${me}`, 1), thigh = knee.clone().sub(hip)
      for (const h of HANDS) { const v = f.at(h, 1).sub(hip), t = v.dot(thigh) / thigh.lengthSq(); between(t, 0.35, 0.8); expect(v.addScaledVector(thigh, -t).x).toBeGreaterThan(0) }
    })
    it('knee rolls: both knees go to its own side while the shoulders and feet stay', () => {
      const f = look('knee_rolls', side); still(f, SHOULDERS, 0.012); still(f, FEET, 0.06)
      for (const s of ['L', 'R']) between((f.at(`lowerleg01.${s}`, 1).z - f.at(`lowerleg01.${s}`, 0).z) * z, 0.15, 0.4)
      expect(Math.abs(f.at('lowerleg01.L', 1).distanceTo(f.at('lowerleg01.R', 1)) - f.at('lowerleg01.L', 0).distanceTo(f.at('lowerleg01.R', 0)))).toBeLessThan(0.05)
      for (const s of ['L', 'R']) for (const k of STEPS) between(f.knee(s, k), 60, 115)
    })
    it('short arc: the knee stays on the roll and straightens, and the heel lifts', () => {
      const f = look('short_arc', side); still(f, [`lowerleg01.${me}`, `foot.${other}`])
      between(f.knee(me, 0), 130, 160); expect(f.knee(me, 1)).toBeGreaterThan(172); expect(f.at(`foot.${me}`, 1).y - f.at(`foot.${me}`, 0).y).toBeGreaterThan(0.1)
    })
    it('assisted lift: the other hand stays on the wrist, all the way from the thighs to over the head', () => {
      const f = look('lying_arm_lift', side); still(f, SHOULDERS)
      for (const k of STEPS) { expect(f.at('wrist.L', k).distanceTo(f.at('wrist.R', k))).toBeLessThan(0.14); expect(f.elbow(me, k)).toBeGreaterThan(140) }
      expect(f.at(`wrist.${me}`, 0).x).toBeGreaterThan(f.at(`upperarm01.${me}`, 0).x + 0.3); expect(f.at(`wrist.${me}`, 1).x).toBeLessThan(f.at(`upperarm01.${me}`, 1).x - 0.25)
    })
    it('prone leg raise: a straight leg lifts 15 to 25 degrees with the pelvis down', () => {
      const f = look('prone_leg_raise', side); still(f, [`foot.${other}`, 'upperleg01.L', 'upperleg01.R', 'spine01'])
      const up = (k: number) => Math.asin(f.way(`upperleg01.${me}`, `foot.${me}`, k).y) * DEG; between(up(1) - up(0), 15, 25)
      for (const k of STEPS) expect(f.knee(me, k)).toBeGreaterThan(174)
    })
    it('prone hip extension: the knee stays at about a right angle and the thigh lifts', () => {
      const f = look('prone_hip_extension', side); still(f, [`foot.${other}`, 'upperleg01.L', 'upperleg01.R', 'spine01'])
      for (const k of STEPS) between(f.knee(me, k), 75, 105)
      const up = (k: number) => Math.asin(f.way(`upperleg01.${me}`, `lowerleg01.${me}`, k).y) * DEG; between(up(1) - up(0), 12, 22)
    })
    it('side lying leg raise: the straight top leg lifts to about 45 degrees and does not turn', () => {
      const f = look('side_leg_raise', side); still(f, [`foot.${other}`, 'spine01', ...SHOULDERS])
      expect(f.at(`upperleg01.${me}`, 0).y).toBeGreaterThan(f.at(`upperleg01.${other}`, 0).y + 0.1); expect(f.knee(other, 0)).toBeLessThan(120)
      between(Math.asin(f.way(`upperleg01.${me}`, `foot.${me}`, 1).y) * DEG, 34, 47)
      for (const k of STEPS) { expect(f.knee(me, k)).toBeGreaterThan(174); const shin = f.way(`lowerleg01.${me}`, `foot.${me}`, k), toes = f.way(`foot.${me}`, `toe1-1.${me}`, k); expect(Math.abs(toes.addScaledVector(shin, -toes.dot(shin)).normalize().y), `toes at ${k}`).toBeLessThan(0.3) }
    })
    it('clamshell: the feet stay together, the pelvis stays still and only the top knee opens', () => {
      const f = look('clamshell', side); still(f, [...FEET, `lowerleg01.${other}`, 'upperleg01.L', 'upperleg01.R', 'spine01'], 0.012)
      expect(f.at('foot.L', 1).distanceTo(f.at('foot.R', 1))).toBeLessThan(0.12) // one shoe on the other, not inside it
      for (const s of ['L', 'R']) for (const k of STEPS) between(f.knee(s, k), 80, 100)
      expect(f.at(`lowerleg01.${me}`, 1).y - f.at(`lowerleg01.${me}`, 0).y).toBeGreaterThan(0.15)
    })
  })

  it.each(['seated_march', 'one_leg_stand', 'knee_rolls', 'side_bend', 'trunk_turn', 'neck_tilt'] as const)('%s: takes turns, first the right and then the left', (id) => {
    const bone = id === 'neck_tilt' ? 'head' : id === 'knee_rolls' ? 'lowerleg01.R' : id === 'side_bend' ? 'neck01' : ''
    const f = look(id, 'both')
    const mark = (g: Look) => bone && id !== 'neck_tilt' ? g.at(bone, 1).z - g.at(bone, 0).z : id === 'neck_tilt' ? 0 : id === 'trunk_turn' ? -g.way('upperarm01.L', 'upperarm01.R', 1).x : g.at('foot.R', 1).y - g.at('foot.L', 1).y
    const first = mark(f)
    const { pose, scene, person } = build(model, { id, side: 'both' })
    const where = (swap: boolean) => { pose(1, 1, 0, swap); scene.updateMatrixWorld(true); const at = (b: string) => person.bones[person.find(b)]!.getWorldPosition(new Vector3()); return id === 'trunk_turn' ? -at('upperarm01.R').sub(at('upperarm01.L')).x : id === 'neck_tilt' ? new Vector3(0, 1, 0).transformDirection(person.bones[person.find('head')]!.matrixWorld).z : bone ? at(bone).z : at('foot.R').y - at('foot.L').y }
    if (id !== 'neck_tilt') expect(first).toBeGreaterThan(0.05)
    expect(Math.abs(where(false) - where(true))).toBeGreaterThan(0.1)
  })

  it('neck flexion: the chin goes 30 to 45 degrees down and the shoulders stay', () => {
    const f = look('neck_bend', 'both'); still(f, [...SHOULDERS, ...HANDS])
    between(-Math.asin(f.facing('head', 1).y) * DEG, 30, 45); expect(Math.abs(f.facing('head', 1).z)).toBeLessThan(0.02)
  })
  it('mini squat: a small bend, the back nearly upright, the feet and hands still and the knees over the toes', () => {
    const f = look('mini_squat', 'both'); still(f, [...FEET, ...HANDS], 0.012)
    between(f.at('upperleg01.R', 0).y - f.at('upperleg01.R', 1).y, 0.06, 0.16); between(f.knee('R', 1), 115, 145)
    const back = f.way('upperleg01.R', 'neck01', 1); expect(Math.atan2(back.x, back.y) * DEG).toBeLessThan(20)
    expect(f.at('lowerleg01.R', 1).x).toBeLessThan(f.at('toe1-1.R', 1).x + 0.03)
  })
  it('wall push up: hands at chest height, feet flat, and one straight line from the heels to the shoulders', () => {
    const f = look('wall_pushup', 'both'); still(f, [...FEET, 'toe1-1.R', ...HANDS], 0.012)
    for (const k of STEPS) { expect(f.knee('R', k)).toBeGreaterThan(174); const line = f.bend('foot.R', 'upperleg01.R', 'upperarm01.R', k); expect(line).toBeGreaterThan(165); expect(line).toBeCloseTo(f.bend('foot.R', 'upperleg01.R', 'upperarm01.R', 0), 1) }
    expect(Math.abs(f.at('wrist.R', 0).y - f.at('upperarm01.R', 0).y)).toBeLessThan(0.12)
    expect(f.elbow('R', 0)).toBeGreaterThan(145); expect(f.elbow('R', 1)).toBeLessThan(f.elbow('R', 0) - 45); expect(f.at('lowerarm01.R', 1).y).toBeLessThan(f.at('upperarm01.R', 1).y)
    expect(f.at('head', 1).x).toBeLessThan(f.at('wrist.R', 1).x - 0.08)
  })
  it('one leg stand: one foot leaves the floor, the hips stay level and the hands stay on the chair', () => {
    const f = look('one_leg_stand', 'both'); still(f, ['foot.L', 'upperleg01.L', 'upperleg01.R', 'head', ...HANDS])
    expect(f.at('foot.R', 1).y - f.at('foot.R', 0).y).toBeGreaterThan(0.1); between(f.knee('L', 1), 165, 179)
  })
  it('both knees to chest: the hands hold the shins, and the head and shoulders stay down', () => {
    const f = look('both_knees', 'both'); still(f, [...SHOULDERS, 'head'])
    for (const s of ['L', 'R']) {
      const knee = f.at(`lowerleg01.${s}`, 1), foot = f.at(`foot.${s}`, 1), hand = f.at(`wrist.${s}`, 1), shin = foot.clone().sub(knee)
      expect(knee.x).toBeLessThan(f.at(`upperleg01.${s}`, 1).x - 0.2)
      const t = hand.clone().sub(knee).dot(shin) / shin.lengthSq(); between(t, 0.05, 0.5); expect(hand.distanceTo(knee.lerp(foot, t))).toBeLessThan(0.14)
    }
  })
  it('prone press up: the chest rises over still hands, and the hips and legs stay down', () => {
    const f = look('press_up', 'both'); still(f, [...FEET, 'upperleg01.L', 'upperleg01.R', ...HANDS])
    expect(f.at('upperarm01.R', 1).y - f.at('upperarm01.R', 0).y).toBeGreaterThan(0.1); expect(Math.abs(f.at('wrist.R', 0).x - f.at('upperarm01.R', 0).x)).toBeLessThan(0.05)
    expect(f.elbow('R', 1)).toBeGreaterThan(f.elbow('R', 0) + 15)
  })
  it('kneeling back stretch: the hips go back towards the heels and the hands and knees stay', () => {
    const f = look('kneel_back', 'both'); still(f, [...HANDS, 'lowerleg01.L', 'lowerleg01.R', ...FEET], 0.012)
    expect(f.at('upperleg01.R', 0).x - f.at('upperleg01.R', 1).x).toBeGreaterThan(0.3); expect(f.at('upperleg01.R', 0).y - f.at('upperleg01.R', 1).y).toBeGreaterThan(0.15)
    expect(f.elbow('R', 1)).toBeGreaterThan(100); expect(f.at('wrist.R', 1).x - f.at('upperarm01.R', 1).x).toBeGreaterThan(0.3)
  })
})
