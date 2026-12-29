import {
  ACESFilmicToneMapping, BoxGeometry, CapsuleGeometry, CircleGeometry, CylinderGeometry, DirectionalLight, ExtrudeGeometry, Group, HemisphereLight, Matrix4, type Material, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, type Object3D, PCFShadowMap, PerspectiveCamera, PlaneGeometry, RingGeometry, Scene, ShadowMaterial, Shape, Vector3,
  WebGLRenderer,
} from 'three'
import { CLOSE_UP, ease, inTurn, ON_BACK, ON_FRONT, ON_SIDE, type Move, type MoveId } from '../shared/moves.ts'
import { loadPerson, makePerson, type Who } from './person.ts'
import { OTHER_ANGLE, type Angle } from '../shared/angles.ts'
import { floorKolam } from '../landing/floor.ts'
import { morePoses, onRoll, PILLOW, ROLL, wallAt } from './poses.ts'

const at = <T extends Object3D>(o: T, x: number, y: number, z: number) => { o.position.set(x, y, z); return o }

const STANDING: ReadonlySet<MoveId> = new Set(['squat', 'pendulum', 'wall_walk', 'blade_squeeze', 'calf_raise', 'hamstring_curl', 'knee_raise', 'hip_abduction', 'hip_extension', 'arm_raise',
  'side_arm_raise', 'arm_back', 'elbow_bend', 'cross_arm', 'mini_squat', 'wall_pushup', 'one_leg_stand', 'calf_stretch', 'side_bend'])
const ARM: ReadonlySet<MoveId> = new Set(['pendulum', 'wall_walk', 'arm_raise', 'side_arm_raise', 'arm_back', 'elbow_bend', 'rotate_out', 'cross_arm', 'wall_pushup', 'lying_arm_lift'])
/** Where the work is not in one arm or leg. */
const COLOURED: Partial<Record<MoveId, string[]>> = {
  pelvic_tilt: ['Pelvis', 'Spine'], bridge: ['Pelvis', 'L_Thigh', 'R_Thigh'], cat_camel: ['Spine', 'Spine1', 'Spine2'], blade_squeeze: ['Spine2', 'L_Clavicle', 'R_Clavicle'],
  bird_dog: ['Pelvis', 'Spine', 'Spine1'], neck_turn: ['Neck'], neck_tilt: ['Neck'], neck_bend: ['Neck'],
  trunk_turn: ['Spine', 'Spine1'], side_bend: ['Spine', 'Spine1'], knee_rolls: ['Pelvis', 'Spine'], press_up: ['Spine', 'Spine1', 'Spine2'], kneel_back: ['Spine', 'Spine1', 'Spine2'],
  both_knees: ['Pelvis', 'L_Thigh', 'R_Thigh', 'L_Calf', 'R_Calf'],
}

/** Which of the standing ones need a chair to hold. */
const FLAT: ReadonlySet<MoveId> = new Set(['cat_camel', 'bird_dog', 'bridge', 'wall_pushup', 'calf_stretch'])
const HOLDS: ReadonlySet<MoveId> = new Set(['calf_raise', 'hamstring_curl', 'knee_raise', 'hip_abduction', 'hip_extension', 'mini_squat', 'one_leg_stand'])
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)

export function build(model: Group, { id, side }: Move) {
  const scene = new Scene()
  const paint = (color: string, roughness: number) => new MeshStandardMaterial({ color, roughness })
  const near = side === 'left' ? -1 : 1 // the working leg is always the one nearest the camera
  const lying = ON_BACK.has(id), kneeling = id === 'cat_camel' || id === 'bird_dog' || id === 'kneel_back', standing = STANDING.has(id)
  const onMat = lying || kneeling || ON_FRONT.has(id) || ON_SIDE.has(id)
  // A person lying on one side faces away from the usual place of the camera, so there it moves to the front.
  const front = ON_SIDE.has(id) ? -near : near
  const S = side === 'left' ? 'L' : 'R'
  const person = makePerson(model, COLOURED[id] ?? (side === 'both' ? ['L', 'R'] : [S]).flatMap((s) => (ARM.has(id) ? [`${s}_UpperArm`, `${s}_Forearm`] : [`${s}_Thigh`, `${s}_Calf`])))
  const { aim, level, bend, between } = person
  // Barely a smile. More than this looks forced from the side and with the head tilted.
  for (const s of ['Left', 'Right']) person.face('MouthSmile' + s, 0.3)

  const flat = (a: string, b: string) => { const v = person.between(a, b); return Math.hypot(v.x, v.y, v.z) }
  const THIGH = flat('upperleg01.R', 'lowerleg01.R'), SHANK = flat('lowerleg01.R', 'foot.R')
  const ANKLE = person.at('foot.R').y - person.ground
  const hipAt = person.at('upperleg01.R')
  const SIT = SHANK + ANKLE
  const LIE = Math.max(0.115, person.depth(['Pelvis', 'Spine', 'Spine1'], 'upperleg01.R', V(-1)) - 0.014) // from the floor to the hip joint, on the back

  // Standing exercises are done holding the back of a firm chair: in front, or beside the body where a knee comes up.
  const RAIL = 0.95
  const CHAIR = id === 'knee_raise' ? V(0.2, 0, -near * 0.42) : id === 'sit_to_stand' ? V(-0.07) : standing ? V(0.51) : V()

  // Lying down, the head comes forward until it rests on the mat as high as the back does.
  if (lying) person.shift('head', Math.max(0, person.depth(['Head'], 'upperleg01.R', V(-1)) - LIE - 0.012), 0, 0)

  // The whole body turns and moves about the hips.
  const body = at(new Group(), 0, lying ? LIE : SIT, 0)
  body.rotation.z = lying ? Math.PI / 2 : 0
  person.root.position.set(-hipAt.x, -hipAt.y, 0)
  body.add(person.root)
  scene.add(body)

  for (const [s, z] of [['L', -1], ['R', 1]] as const) {
    if (lying) {
      aim(`upperarm01.${s}`, `lowerarm01.${s}`, -0.1, -1, z * 0.32)
      aim(`lowerarm01.${s}`, `wrist.${s}`, 0.02, -1, z * 0.14, z * -1.2)
    }
  }

  const legs = (['L', 'R'] as const).map((s) => {
    const works = side === 'both' || (s === 'R') === (near === 1)
    // Angles in the side view, where 0 points forwards and -90 degrees points down.
    const set = (thigh: number, shank: number, foot: number, apart = 0) => {
      const tilt = body.rotation.z // from the room's directions to the body's own
      aim(`upperleg01.${s}`, `lowerleg01.${s}`, Math.cos(thigh - tilt), Math.sin(thigh - tilt), (s === 'L' ? -1 : 1) * apart)
      aim(`lowerleg01.${s}`, `foot.${s}`, Math.cos(shank - tilt), Math.sin(shank - tilt), (s === 'L' ? -1 : 1) * apart)
      level(`foot.${s}`, foot - tilt)
    }
    /** Puts the ankle at (x, y) from the hip with the knee bent forwards, and the sole at `pitch` to the floor. */
    const reach = (x: number, y: number, pitch: number) => {
      const d = Math.min(Math.hypot(x, y), THIGH + SHANK - 0.002)
      const thigh = Math.atan2(y, x) + Math.acos((THIGH ** 2 + d ** 2 - SHANK ** 2) / (2 * THIGH * d))
      const shank = Math.atan2(y - THIGH * Math.sin(thigh), x - THIGH * Math.cos(thigh))
      set(thigh, shank, pitch)
      return { thigh, shank }
    }
    return { s, works, set, reach }
  })

  if (onMat) {
    const L = 1.06, D = 0.37, R = 0.1
    const outline = new Shape().moveTo(-L + R, -D).lineTo(L - R, -D).quadraticCurveTo(L, -D, L, -D + R).lineTo(L, D - R).quadraticCurveTo(L, D, L - R, D)
      .lineTo(-L + R, D).quadraticCurveTo(-L, D, -L, D - R).lineTo(-L, -D + R).quadraticCurveTo(-L, -D, -L + R, -D)
    const mat = at(new Mesh(new ExtrudeGeometry(outline, { depth: 0.02, bevelSize: 0.008, bevelThickness: 0.006, bevelSegments: 3 }), paint('#8f3817', 1)), kneeling ? 0.2 : 0, -0.026, 0)
    mat.rotation.x = -Math.PI / 2
    mat.receiveShadow = true
    scene.add(mat)
  } else if (!standing || HOLDS.has(id)) {
    const wood = paint('#8a6a4f', 0.7)
    const SEAT = SIT - 0.1, BACK = standing ? RAIL - SEAT : 0.51
    const box = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      const m = at(new Mesh(new BoxGeometry(w, h, d), wood), x + CHAIR.x, y, z + CHAIR.z)
      m.castShadow = m.receiveShadow = true
      scene.add(m)
    }
    box(0.46, 0.035, 0.46, 0.03, SEAT - 0.018, 0)
    for (const x of [-0.18, 0.24]) for (const z of [-0.2, 0.2]) box(0.028, SEAT - 0.03, 0.028, x, (SEAT - 0.03) / 2, z)
    for (const z of [-0.2, 0.2]) box(0.028, BACK + 0.01, 0.028, -0.18, SEAT + BACK / 2 - 0.005, z)
    box(0.024, 0.16, 0.42, -0.18, SEAT + BACK - 0.09, 0)
  }

  // A warm main light, and two cool ones from behind that draw a bright edge around the person.
  scene.add(new HemisphereLight('#fffaf0', '#9fb3a6', 1.7))
  scene.add(at(new DirectionalLight('#d9fff0', 3.4), -2.4, 2.2, -2.6 * front), at(new DirectionalLight('#fff3d6', 2.2), 2.8, 1.4, -2.2 * front))
  const sun = at(new DirectionalLight('#fff4e3', 2.7), 1.4, 3, 2.2 * front)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.radius = 5
  sun.shadow.normalBias = 0.02 // without this a rounded surface shades itself in stripes
  Object.assign(sun.shadow.camera, { left: -1.5, right: 1.5, top: 1.6, bottom: -1.2 })
  scene.add(sun)
  const floor = at(new Mesh(new PlaneGeometry(8, 8), new ShadowMaterial({ opacity: 0.16 })), 0, onMat ? -0.03 : 0, 0)
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  scene.add(floor)

  const ball = person.between('foot.R', 'toe1-1.R')
  // The amounts below follow the AAOS home exercise guides (sources in docs/MOVEMENTS.md). test/figure.test.ts measures them.
  const SHOULDER = Math.abs(person.at('upperarm01.R').z)
  const APART = Math.max(0, (SHOULDER - Math.abs(hipAt.z)) / (THIGH + SHANK)) // feet as wide as the shoulders
  const upright = Math.sqrt(1 - APART ** 2 / (1 + APART ** 2))
  const hipHeight = (thigh: number, shin: number) => ANKLE + upright * (SHANK * Math.cos(shin) + THIGH * Math.cos(thigh))
  /** The feet stay flat on one spot. The hips go down and back, the chest stays lifted and the arms reach forwards. */
  /** The most the shin may lean, so that the knee stays over this person's own toes whatever the length of the legs. */
  const kneeOver = (most: number, past: number) => Math.min(most, Math.asin((person.between('foot.R', 'toe1-1.R').x + past) / SHANK))
  const squat = (k: number, late: number) => {
    const thigh = 0.05 + 1.05 * k, shin = 0.04 + (kneeOver(0.46, 0.046) - 0.04) * k, lean = 0.5 * k
    body.rotation.z = -lean
    body.position.set(upright * (SHANK * Math.sin(shin) - THIGH * Math.sin(thigh)), hipHeight(thigh, shin), 0)
    for (const leg of legs) leg.set(-Math.PI / 2 + thigh, -Math.PI / 2 - shin, 0, APART)
    const arm = -Math.PI / 2 + 0.08 + 1.4 * late + lean, fore = arm + 0.14 + 0.35 * (k - late)
    for (const [s, z] of [['L', -1], ['R', 1]] as const) {
      aim(`upperarm01.${s}`, `lowerarm01.${s}`, Math.cos(arm), Math.sin(arm), z * (0.22 - 0.08 * k))
      aim(`lowerarm01.${s}`, `wrist.${s}`, Math.cos(fore), Math.sin(fore), z * (0.14 - 0.12 * k), z * -1.2)
    }
    bend('neck01', lean * 0.7)
  }

  const UPPER = flat('upperarm01.R', 'lowerarm01.R'), FORE = flat('lowerarm01.R', 'wrist.R')

  // From here on, directions and places are the room's own, whatever way the body is turned.
  const up = (v: Vector3) => v.clone().applyQuaternion(body.quaternion.clone().invert())
  const point = (bone: string, next: string, v: Vector3, twist = 0) => { const d = up(v); aim(bone, next, d.x, d.y, d.z, twist) }
  const palm = (s: 'L' | 'R', fingers: Vector3, facing: Vector3) => person.palm(s, up(fingers), up(facing))
  const where = (bone: string) => { body.updateMatrixWorld(true); return person.bones[person.find(bone)]!.getWorldPosition(new Vector3()) }
  /** Puts the wrist at `to`, with the elbow bent towards `out`. */
  const grip = (s: 'L' | 'R', to: Vector3, out: Vector3) => {
    const line = to.clone().sub(where(`upperarm01.${s}`)), d = Math.min(line.length(), UPPER + FORE - 0.002)
    line.normalize()
    const along = (UPPER ** 2 + d ** 2 - FORE ** 2) / (2 * d)
    const bent = out.clone().addScaledVector(line, -out.dot(line)).normalize()
    const elbow = line.clone().multiplyScalar(along).addScaledVector(bent, Math.sqrt(Math.max(0, UPPER ** 2 - along ** 2)))
    point(`upperarm01.${s}`, `lowerarm01.${s}`, elbow)
    point(`lowerarm01.${s}`, `wrist.${s}`, line.multiplyScalar(d).sub(elbow), (s === 'L' ? -1 : 1) * -1.2)
  }
  const hang = (s: 'L' | 'R') => {
    const z = s === 'L' ? -1 : 1
    point(`upperarm01.${s}`, `lowerarm01.${s}`, V(-0.02, -1, z * (0.2 + person.room / 2)))
    point(`lowerarm01.${s}`, `wrist.${s}`, V(0.14, -1, z * (0.13 + person.room / 2)), z * -1.2)
  }
  /** Both arms lie on the floor beside the body, palms down. */
  const sides = () => {
    for (const [s, z] of [['L', -1], ['R', 1]] as const) {
      const slope = (0.055 - where(`upperarm01.${s}`).y) / (UPPER + FORE)
      point(`upperarm01.${s}`, `lowerarm01.${s}`, V(1, slope, z * 0.32))
      point(`lowerarm01.${s}`, `wrist.${s}`, V(1, slope, z * 0.14))
      palm(s, V(1, -0.03, 0), V(0, -1, 0))
    }
  }
  const other = S === 'L' ? 'R' : 'L'
  const fromHip = (bone: string) => person.at(bone).clone().sub(hipAt).setZ(0)
  const turnZ = (v: Vector3, a: number) => v.clone().applyAxisAngle(new Vector3(0, 0, 1), a)
  /** Lies on the back with `bone` staying on the floor while the hips turn by `more`. */
  const anchored = (bone: string, more: number) => {
    const v = fromHip(bone)
    body.rotation.z = Math.PI / 2 + more
    body.position.copy(V(0, LIE)).add(turnZ(v, Math.PI / 2)).sub(turnZ(v, body.rotation.z))
  }
  const FRONT = new Vector3(1, 0, 0)
  const LAP = 0.52, lap = person.girth('upperleg01.R', 'lowerleg01.R', LAP, FRONT)
  /** The hands lie on top of the thighs, and go up and down with them. */
  const onLap = (s: 'L' | 'R', thigh: number) => {
    const z = s === 'L' ? -1 : 1, along = V(Math.cos(thigh), Math.sin(thigh)), top = V(-along.y, along.x)
    grip(s, V(0, SIT, z * (Math.abs(hipAt.z) + 0.03)).addScaledVector(along, LAP * THIGH).addScaledVector(top, lap + 0.042 + person.room * 0.07), V(-1, 0, z * 0.9))
    palm(s, along.clone().addScaledVector(top, -0.12), top.negate())
  }
  const shinTop = Math.max(...[0.15, 0.35].map((t) => person.girth('lowerleg01.R', 'foot.R', t, FRONT))), shinSide = Math.max(...[0.1, 0.3].map((t) => person.girth('lowerleg01.R', 'foot.R', t, new Vector3(0, 0, 1))))
  /** The hands leave the floor, go round the knee on both sides and close over the front of the shin, one below the other. */
  const clasp = (thigh: number, shank: number, t: number) => {
    const there = ease(Math.max(0, (t - 0.3) / 0.7)), shut = ease(Math.max(0, (t - 0.75) / 0.25)), open = 1 - shut
    const down = V(Math.cos(shank), Math.sin(shank)), front = V(-down.y, down.x)
    const knee = body.position.clone().add(V(THIGH * Math.cos(thigh), THIGH * Math.sin(thigh), near * Math.abs(hipAt.z)))
    sides()
    for (const [s, z] of [['L', -1], ['R', 1]] as const) {
      const from = where(`wrist.${s}`), low = s === S ? 0.15 : 0.06
      const to = knee.clone().addScaledVector(down, low).addScaledVector(front, shinTop + (person.room ? 0.043 : 0.055) + 0.1 * open).add(V(0, 0, z * (shinSide + 0.02 + 0.1 * open)))
      const way = Math.sin(Math.PI * there)
      grip(s, from.lerp(to, there).add(V(-0.05 * way, 0.05 * way, z * 0.1 * way)), V(-0.4, -0.6, z))
      // The fingers point along the shin while the hands come, and turn across it at the end.
      palm(s, V(1 - there, 0, 0).addScaledVector(down, there * open).addScaledVector(front, there * ((person.room ? 0.12 : 0.4) + (person.room ? 0.5 : 0.15) * open)).add(V(0, 0, -z * shut)), V(0, there - 1, 0).addScaledVector(front, -there).add(V(0, 0, -z * there * (0.2 + 0.8 * open))))
      person.curl(s, (person.room ? 0.34 : 0.08) * shut)
    }
  }
  const FEET = 0.43 // how far the planted feet are from the hips
  const plant = () => legs.map((leg) => leg.reach(FEET - body.position.x, ANKLE - body.position.y, 0).thigh)[0]!
  /** Stands with the ankles at x = 0. The angles are how far the thighs and shins lean from upright. */
  const stand = (thigh: number, shin: number) => {
    body.position.set(SHANK * Math.sin(shin) - THIGH * Math.sin(thigh), ANKLE + SHANK * Math.cos(shin) + THIGH * Math.cos(thigh), 0)
    for (const leg of legs) leg.set(-Math.PI / 2 + thigh, -Math.PI / 2 - shin, 0, 0.03)
  }

  // The bridge stops when the knees, hips and shoulders are in one line.
  let TOP = 0
  if (id === 'bridge') {
    let low = 0, high = 1
    for (let i = 0; i < 24; i++) {
      TOP = (low + high) / 2
      anchored('upperarm01.R', TOP)
      const line = turnZ(fromHip('upperarm01.R'), body.rotation.z)
      if (plant() > Math.atan2(-line.y, -line.x)) low = TOP; else high = TOP
    }
  }

  const KNEE = Math.max(0.06, person.girth('lowerleg01.R', 'foot.R', 0.25, FRONT) - 0.006), WRIST = 0.055 // how high these joints are when they rest on the floor
  const spineA = fromHip('spine01'), spineB = person.at('spine02').clone().sub(person.at('spine01')).setZ(0), spineC = person.at('upperarm01.R').clone().sub(person.at('spine02')).setZ(0)
  /** On hands and knees. Rounds the back by `a` and `b` while the shoulders stay at the same height over the hands. */
  const arch = (a: number, b: number) => {
    const shoulder = (t: number) => turnZ(spineA, t).add(turnZ(spineB, t + a)).add(turnZ(spineC, t + a + b))
    const want = UPPER + FORE - 0.02 + WRIST - (THIGH + KNEE)
    let low = -Math.PI / 2 - 0.5, high = -0.3
    for (let i = 0; i < 24; i++) { const mid = (low + high) / 2; if (shoulder(mid).y < want) low = mid; else high = mid }
    return { turn: low, x: shoulder(low).x }
  }
  const HANDS = (arch(0.06, 0.06).x + arch(-0.64, -0.54).x) / 2

  const more: Partial<Record<MoveId, (k: number, late: number, breath: number, swap: boolean) => void>> = {
    /** The low back presses into the floor. The chest and feet do not move. */
    pelvic_tilt(k) {
      const t = -0.13 + 0.26 * k
      anchored('spine01', t)
      bend('spine01', -t)
      plant()
      sides()
    },
    /** The shoulders, arms and feet stay on the floor. */
    bridge(k) {
      anchored('upperarm01.R', TOP * k)
      plant()
      bend('neck01', -TOP * 1.12 * k)
      sides()
    },
    cat_camel(k, late) {
      const a = 0.06 - 0.7 * k, b = 0.06 - 0.6 * k
      body.rotation.z = arch(a, b).turn
      body.position.set(0, THIGH + KNEE, 0)
      bend('spine01', a)
      bend('spine02', b)
      bend('neck01', 0.12 - 0.45 * late)
      for (const leg of legs) leg.set(-Math.PI / 2, Math.PI + 0.02, -Math.PI + 0.12)
      for (const [s, z] of [['L', -1], ['R', 1]] as const) {
        grip(s, V(HANDS, WRIST, z * SHOULDER), V(-1, 0, z * 0.3))
        palm(s, V(1, -0.06, 0), V(0, -1, 0))
      }
    },
    /** Leans on a table with the good arm. The other arm hangs and swings. */
    pendulum(k, late) {
      body.rotation.z = -1.1
      stand(0.42, 0.06)
      bend('neck01', 0.12)
      grip(other, V(0.54, TABLE + 0.05 + person.room / 3, -near * (SHOULDER + 0.06)), V(-0.4, 0.1, -near))
      palm(other, V(1, 0, 0), V(0, -1, 0))
      const swing = (x: number) => -0.32 + 0.64 * x
      point(`upperarm01.${S}`, `lowerarm01.${S}`, V(Math.sin(swing(k)), -Math.cos(swing(k)), near * 0.1))
      point(`lowerarm01.${S}`, `wrist.${S}`, V(Math.sin(swing(late) + 0.05), -Math.cos(swing(late) + 0.05), near * 0.1), near * -1.2)
    },
    /** Faces the wall. The fingers climb and the shoulder stays down. */
    wall_walk(k, late) {
      body.rotation.z = 0
      stand(0.03, 0.02)
      bend('neck01', 0.05 + 0.16 * late)
      hang(other)
      const shoulder = where(`upperarm01.${S}`)
      grip(S, V(WALL - PALM, shoulder.y - 0.12 + (0.12 + Math.sqrt((0.985 * (UPPER + FORE)) ** 2 - (WALL - PALM - shoulder.x) ** 2)) * k, shoulder.z), V(-0.2, -1, near * 0.35))
      palm(S, V(-0.06, 1, 0), V(1, 0, 0))
    },
    /** Arms by the sides. The blades come together and the shoulders do not rise. */
    blade_squeeze(k, late) {
      body.rotation.z = 0
      stand(0.03, 0.02)
      bend('spine02', 0.05 * late)
      for (const [s, z] of [['L', -1], ['R', 1]] as const) {
        const rest = between(`clavicle.${s}`, `upperarm01.${s}`), a = z * (0.16 - 0.66 * k)
        const v = rest.applyAxisAngle(new Vector3(0, -1, 0), -a)
        aim(`clavicle.${s}`, `upperarm01.${s}`, v.x, v.y - 0.01 * k, v.z)
        hang(s)
      }
    },
  }
  const OUT = V(1), UP = V(0, 1), hold = (s: 'L' | 'R', x: number, z: number) => {
    grip(s, V(x - 0.055, RAIL + 0.045, z), V(-0.6, -1, s === 'L' ? -0.5 : 0.5))
    palm(s, V(1, -0.25), V(0.25, -1))
    person.curl(s, 0.35)
  }
  /** Stands tall with both hands on the chair, or with only the far hand when the chair is beside. */
  const holding = () => {
    body.rotation.z = 0
    stand(0.03, 0.02)
    if (id === 'knee_raise') { hang(S); hold(other, CHAIR.x - 0.18, CHAIR.z + near * 0.1) }
    else for (const [s, z] of [['L', -1], ['R', 1]] as const) hold(s, CHAIR.x - 0.18, z * 0.15)
  }
  const HEEL = person.sole(1.25) - 0.004 - LIE // the ankle's height from the hip when the leg rests on the floor
  const mine = legs.find((l) => l.s === S)!
  Object.assign(more, {
    /** Leans forward over the feet first, then rises. The feet do not move. */
    sit_to_stand(k) {
      const rise = ease(Math.max(0, (k - 0.28) / 0.72)), tip = Math.sin(Math.PI * Math.min(1, k / 0.9) ** 0.75)
      const shin = 0.28 + (0.02 - 0.28) * rise + 0.12 * tip * Math.min(1, 4 * rise), low = Math.acos(Math.min(1, (SIT - ANKLE - SHANK * Math.cos(0.28)) / THIGH))
      const thigh = low + (0.03 - low) * rise
      // Until the hips lift, the seat holds them where they are.
      const seated = SHANK * Math.sin(0.28) - THIGH * Math.sin(low), lean = 0.06 + 0.7 * tip - 0.06 * rise
      const x = SHANK * Math.sin(shin) - THIGH * Math.sin(thigh), y = ANKLE + SHANK * Math.cos(shin) + THIGH * Math.cos(thigh)
      body.rotation.z = -lean
      body.position.set(x - seated, y, 0)
      for (const leg of legs) leg.reach(-seated - body.position.x, ANKLE - y, 0)
      bend('neck01', lean * 0.75)
      const off = ease(Math.min(1, k / 0.35)), down = ease(Math.max(0, (k - 0.6) / 0.4))
      for (const [s, z] of [['L', -1], ['R', 1]] as const) {
        const a = Math.atan2(ANKLE + SHANK * Math.cos(shin) - y, SHANK * Math.sin(shin) - x), along = V(Math.cos(a), Math.sin(a)), top = V(-along.y, along.x)
        const shoulder = where(`upperarm01.${s}`)
        const rest = body.position.clone().setZ(z * (Math.abs(hipAt.z) + 0.03)).addScaledVector(along, LAP * THIGH).addScaledVector(top, lap + 0.03)
        const fore = shoulder.clone().add(V(0.44, -0.12, -z * 0.03)), side = shoulder.clone().add(V(0.05, -(UPPER + FORE) * 0.985, z * 0.07))
        grip(s, rest.lerp(fore, off).lerp(side, down), V(-1, -0.4, z * 0.6))
        palm(s, along.clone().lerp(V(1, -0.1), off).lerp(V(0.12, -1), down), top.clone().negate().lerp(V(0, -1), off).lerp(V(0, 0, -z), down))
      }
    },
    /** The toes of both feet stay flat and the whole body rises over them. */
    calf_raise(k) {
      holding()
      const a = -0.52 * k, c = Math.cos(a), n = Math.sin(a)
      body.position.add(V(ball.x - (ball.x * c - ball.y * n), ball.y - (ball.x * n + ball.y * c)))
      for (const leg of legs) { leg.set(-Math.PI / 2 + 0.03, -Math.PI / 2 - 0.02, a, 0.03); level(`toe1-1.${leg.s}`, 0) }
      for (const [s, z] of [['L', -1], ['R', 1]] as const) hold(s, CHAIR.x - 0.18, z * 0.15)
    },
    /** The knees stay side by side and only the shin lifts behind. */
    hamstring_curl(k) {
      holding()
      const a = 0.02 + 1.62 * k
      mine.set(-Math.PI / 2 + 0.03, -Math.PI / 2 - a, -a * k ** 1.4, 0.03)
    },
    /** From a slightly bent knee to a straight one. The heel stays down. */
    quad_set(k) {
      sides()
      for (const leg of legs) leg.reach(THIGH + SHANK - 0.002 - (leg.works ? 0.012 * (1 - k) : 0), HEEL, 1.25 + (leg.works ? 0.18 * k : 0))
    },
    /** The knee comes up to the front and stays below the hip. */
    knee_raise(k, late) {
      holding()
      mine.set(-Math.PI / 2 + 0.03 + 1.4 * k, -Math.PI / 2 - 0.02 - 0.06 * k, -0.12 * (k - late) - 0.05 * k, 0.03)
    },
    /** The leg goes straight out to the side. The body does not lean. */
    hip_abduction(k) {
      holding()
      const a = 0.03 + 0.47 * k, z = S === 'L' ? -1 : 1
      mine.set(-Math.PI / 2 + 0.03, -Math.PI / 2 - 0.02 * (1 - k), 0, Math.tan(a))
      // The foot stays square to the shin and keeps pointing forwards.
      person.turn(`foot.${S}`, OUT, -z * a * k)
    },
    /** The straight leg goes back. The back stays upright. */
    hip_extension(k) {
      holding()
      const a = 0.4 * k
      mine.set(-Math.PI / 2 + 0.03 - a - 0.03 * k, -Math.PI / 2 - 0.02 - a, -0.35 * a, 0.03)
    },
    /** One arm and the opposite leg reach out in line with a flat back. */
    bird_dog(k, _late, _breath, swap) {
      const arm = (S === 'R') !== swap ? 'R' : 'L', a = 0.03
      const flatBack = arch(a, a)
      body.rotation.z = flatBack.turn
      body.position.set(0, THIGH + KNEE, 0)
      bend('spine01', a)
      bend('spine02', a)
      bend('neck01', 0.05 + 0.08 * k)
      for (const leg of legs) {
        const t = leg.s === arm ? 0 : k
        leg.set(-Math.PI / 2 - (Math.PI / 2 - 0.02) * t, -Math.PI + 0.02, -Math.PI + 0.12 + 0.35 * t)
      }
      for (const [s, z] of [['L', -1], ['R', 1]] as const) {
        const shoulder = where(`upperarm01.${s}`)
        if (s !== arm || k < 0.001) { grip(s, V(flatBack.x, WRIST, z * SHOULDER), V(-1, 0, z * 0.3)); palm(s, V(1, -0.06), V(0, -1)); continue }
        // The elbow gives a little on the way, so that the fingers clear the floor.
        const turnUp = -Math.PI / 2 + (Math.PI / 2 + 0.02) * k, far = (UPPER + FORE) * (0.985 - 0.2 * Math.sin(Math.PI * k) * (1 - k))
        grip(s, shoulder.clone().add(V(Math.cos(turnUp) * far, Math.sin(turnUp) * far, z * 0.01)), V(-0.4, -1, z * 0.5))
        palm(s, V(1, -0.06 + 0.06 * k), V(0, -1))
      }
    },
    /** The straight arm comes up in front, thumb leading, beside the ear. */
    arm_raise(k) {
      body.rotation.z = 0
      stand(0.03, 0.02)
      for (const s of ['L', 'R'] as const) {
        const z = s === 'L' ? -1 : 1
        if (side !== 'both' && s !== S) { hang(s); continue }
        const a = -Math.PI / 2 + 0.08 + 2.75 * k, fore = a + 0.06, way = V(Math.cos(fore), Math.sin(fore), z * (0.05 + person.room * (1 - k)))
        person.lift(s, a + Math.PI / 2)
        point(`upperarm01.${s}`, `lowerarm01.${s}`, V(Math.cos(a), Math.sin(a), z * (0.16 + person.room * (1 - k) - 0.06 * k)))
        point(`lowerarm01.${s}`, `wrist.${s}`, way, z * -1.2)
        palm(s, way, V(0, 0, -z))
      }
    },
    /** Sits tall. Only the head turns, and the shoulders stay square. */
    neck_turn(k, late, _breath, swap) {
      body.rotation.z = 0
      for (const leg of legs) leg.set(0, -Math.PI / 2, 0)
      for (const s of ['L', 'R'] as const) onLap(s, 0)
      const to = side === 'left' || swap ? 1 : -1
      person.nod(UP, to * 0.95 * k)
      // The eyes go first and the head follows them.
      eyes = to * (0.16 * k + Math.max(-0.3, Math.min(0.3, (k - late) * 2)))
    },
  } satisfies typeof more)
  const kit = { person, body, side, me: S as 'L' | 'R', THIGH, SHANK, UPPER, FORE, ANKLE, SIT, LIE, HEEL, SHOULDER, HIP: Math.abs(hipAt.z), RAIL, KNEE, point, palm, grip, where, hang, sides, stand, onLap, hold }
  Object.assign(more, morePoses(kit))

  const PALM = 0.065 // from the wall to the wrist, with the palm flat
  const TABLE = 0.76, WALL = Math.max(0, person.at('upperarm01.R').x - hipAt.x) + 0.33
  const wall = id === 'wall_walk' ? WALL : wallAt(id, kit)
  if (id === 'pendulum' || wall) {
    const slab = (w: number, h: number, d: number, x: number, y: number, z: number, colour: string) => {
      const m = at(new Mesh(new BoxGeometry(w, h, d), paint(colour, 0.8)), x, y, z)
      m.castShadow = m.receiveShadow = true
      scene.add(m)
    }
    if (wall) slab(0.05, 2.15, 0.9, wall + 0.025, 1.075, 0, '#f6dcc6')
    else {
      slab(0.5, 0.035, 0.46, 0.66, TABLE - 0.018, -near * 0.33, '#8a6a4f')
      for (const x of [0.44, 0.88]) for (const z of [0.13, 0.53]) slab(0.03, TABLE - 0.03, 0.03, x, (TABLE - 0.03) / 2, -near * z, '#8a6a4f')
    }
  }

  if (id === 'short_arc' || id === 'prone_hip_extension') {
    const roll = id === 'short_arc'
    const m = at(new Mesh(roll ? new CylinderGeometry(ROLL, ROLL, 0.22, 28) : new CapsuleGeometry(PILLOW, 0.34, 8, 20), paint(roll ? '#f1ead9' : '#d5dfe8', 0.95)), roll ? onRoll(kit).x : 0.03, roll ? ROLL : PILLOW * 0.62, roll ? near * (Math.abs(hipAt.z) + 0.035) : 0)
    m.rotation.x = Math.PI / 2
    if (!roll) m.scale.set(2.9, 1.05, 0.72)
    m.castShadow = m.receiveShadow = true
    scene.add(m)
  }

  const LIFT = 0.305 // how far the foot rises in a straight leg raise
  let eyes = 0
  /** `late` trails a little behind `k`: the head, hands and feet of a real person never start with the limb that leads. `breath` is from -1 to 1. */
  const pose = (k: number, late = k, breath = 0, swap = false, time?: number) => {
    eyes = 0
    move(k, late, breath, swap)
    if (FLAT.has(id)) for (const s of ['L', 'R'] as const) person.flat(s)
    if (time === undefined) person.gaze(eyes, 0)
    else {
      const t = time / 1000, sway = (a: number, b: number) => Math.sin(t * a) * 0.6 + Math.sin(t * b + 1.3) * 0.4
      person.sway(0.012 * sway(0.71, 1.13), 0.008 * sway(0.53, 1.37))
      // Now and then the eyes settle on a slightly different point.
      const spot = Math.floor(t / 1.7), any = (n: number) => ((Math.sin(n * 127.1) * 43758.5) % 1)
      const go = Math.min(1, (t / 1.7 - spot) * 25)
      person.gaze(eyes + 0.05 * (any(spot - 1) + (any(spot) - any(spot - 1)) * go), 0.03 * (any(spot + 6) + (any(spot + 7) - any(spot + 6)) * go))
    }
    person.settle(up(V(0, -1)))
    person.tuck()
  }
  const move = (k: number, late: number, breath: number, swap: boolean) => {
    bend('spine01', 0.014 * breath)
    const own = more[id]
    if (own) return own(k, late, breath, swap)
    if (standing) return squat(k, late)
    if (!lying) {
      // The eyes go to the working leg, and the back gives a little as it rises.
      bend('neck01', -0.05 - 0.13 * late - 0.008 * breath)
      body.rotation.z = id === 'knee_extension' ? 0.025 * late : 0
    } else {
      bend('neck01', (id === 'knee_to_chest' ? -0.16 : -0.05) * late)
      sides()
    }
    if (id === 'knee_to_chest') {
      // The hips roll back a little as the knee comes in, and the chest stays down.
      anchored('spine01', 0.4 * k)
      bend('spine01', -0.4 * k + 0.014 * breath)
    }
    for (const leg of legs) {
      const t = leg.works ? k : 0
      if (id === 'ankle_pump') {
        // From toes pointing away to toes pulled up. The legs do not move.
        leg.reach(THIGH + SHANK - 0.004, person.sole(1.05) - 0.004 - LIE, leg.works ? 1.05 + 0.8 * t : 1.25)
        continue
      }
      if (id === 'leg_raise') {
        const from = Math.asin(HEEL / (THIGH + SHANK)), a = from + (Math.asin((HEEL + LIFT) / (THIGH + SHANK)) - from) * t
        if (leg.works) leg.set(a, a, 1.45 + a - from)
        else leg.reach(0.46, ANKLE - LIE, 0)
        continue
      }
      if (id === 'knee_to_chest') {
        const { thigh, shank } = leg.reach(0.46 - body.position.x, ANKLE - body.position.y, 0)
        if (!leg.works) continue
        const up = thigh + (2.6 - thigh) * t, down = shank + (0.12 - shank) * t
        leg.set(up, down, 1.35 * t)
        clasp(up, down, t)
        continue
      }
      if (id === 'knee_extension') {
        leg.set(0, -Math.PI / 2 + 1.54 * t, 1.5 * t - 0.25 * (t - (leg.works ? late : 0)))
        onLap(leg.s, 0)
      } else if (id === 'heel_slide') {
        // The heel stays on the floor all the way.
        const far = THIGH + SHANK - 0.004
        leg.reach(far - 0.4 * t, person.sole(1.25 - t) - 0.004 - LIE, 1.25 - t)
      } else {
        // The ball of the foot stays where it is and the heel turns up around it.
        const a = -0.6 * t, c = Math.cos(a), n = Math.sin(a)
        onLap(leg.s, leg.reach(THIGH + ball.x - (ball.x * c - ball.y * n), -SIT + ANKLE + ball.y - (ball.x * n + ball.y * c), a).thigh)
        level(`toe1-1.${leg.s}`, 0)
      }
    }
  }

  // How much has to be in view, so that no screen shape crops the figure.
  const view = {
    knee_extension: { eye: [1.75, 0.55, 3.55], look: [0.26, 0.67, 0], w: 1.46, h: 1.56 },
    heel_slide: { eye: [0.35, 0.95, 3.6], look: [0.0, 0.14, 0], w: 2.1, h: 0.8 },
    heel_raise: { eye: [1.3, 0.2, 3.6], look: [0.18, 0.67, 0], w: 1.12, h: 1.56 },
    ankle_pump: { eye: [0.75, 0.8, 3.4], look: [0.42, 0.1, 0], w: 1.42, h: 0.7 },
    leg_raise: { eye: [0.35, 0.85, 3.6], look: [0.0, 0.3, 0], w: 2.1, h: 1.05 },
    knee_to_chest: { eye: [0.35, 0.9, 3.6], look: [-0.14, 0.34, 0], w: 1.72, h: 1.1 },
    pelvic_tilt: { eye: [0.3, 0.5, 3.5], look: [-0.12, 0.24, 0], w: 1.66, h: 0.85 },
    bridge: { eye: [0.35, 0.7, 3.6], look: [-0.1, 0.26, 0], w: 1.75, h: 0.95 },
    cat_camel: { eye: [0.5, 0.5, 3.6], look: [0.2, 0.6, 0], w: 1.78, h: 1.5 },
    pendulum: { eye: [0.8, 0.35, 3.6], look: [0.42, 0.72, 0], w: 1.7, h: 1.62 },
    wall_walk: { eye: [-1.5, 0.3, 3.4], look: [0.1, 1.06, 0], w: 1.1, h: 2.34 },
    blade_squeeze: { eye: [-3.4, 0.8, 1.1], look: [0, 1.3, 0], w: 1.2, h: 1.25 },
    sit_to_stand: { eye: [1.3, 0.3, 3.6], look: [0.12, 0.86, 0], w: 1.88, h: 1.95 },
    calf_raise: { eye: [1.2, 0.2, 3.6], look: [0.24, 0.9, 0], w: 1.3, h: 2.0 },
    hamstring_curl: { eye: [0.8, 0.2, 3.6], look: [0.1, 0.88, 0], w: 1.5, h: 1.96 },
    quad_set: { eye: [0.45, 0.8, 3.5], look: [0.25, 0.12, 0], w: 1.65, h: 0.75 },
    knee_raise: { eye: [1.3, 0.2, 3.6], look: [0.12, 0.88, 0], w: 1.2, h: 1.96 },
    hip_abduction: { eye: [-3.5, 0.4, 0.7], look: [0, 0.88, 0], w: 1.3, h: 1.96 },
    hip_extension: { eye: [0.8, 0.2, 3.6], look: [0.05, 0.88, 0], w: 1.5, h: 1.96 },
    bird_dog: { eye: [0.7, 0.6, 3.6], look: [0.14, 0.5, 0], w: 2.55, h: 1.1 },
    arm_raise: { eye: [1.6, 0.2, 3.4], look: [0.16, 1.08, 0], w: 1.3, h: 2.44 },
    neck_turn: { eye: [3.4, 0.25, 0.9], look: [0, 1.12, 0], w: 0.95, h: 0.95 },
    squat: { eye: [1.25, 0.25, 3.6], look: [0.05, 0.89, 0], w: 1.6, h: 1.98 },
    seated_march: { eye: [1.75, 0.4, 3.55], look: [0.16, 0.68, 0], w: 1.2, h: 1.56 },
    ankle_stretch: { eye: [1.5, 0.5, 3.55], look: [0.3, 0.67, 0], w: 1.6, h: 1.56 },
    neck_tilt: { eye: [3.6, 0.2, 0.3], look: [0, 1.12, 0], w: 0.95, h: 0.95 },
    neck_bend: { eye: [1.3, 0.15, 3.3], look: [0.04, 1.1, 0], w: 0.95, h: 1.0 },
    trunk_turn: { eye: [3.5, 1.1, -0.9], look: [0.08, 0.72, 0], w: 1.15, h: 1.5 },
    side_arm_raise: { eye: [3.5, 0.2, 0.9], look: [0, 0.9, 0], w: 1.75, h: 1.98 },
    arm_back: { eye: [0.5, 0.2, 3.6], look: [-0.05, 0.9, 0], w: 1.3, h: 1.98 },
    elbow_bend: { eye: [1.7, 0.2, 3.3], look: [0.05, 0.9, 0], w: 1.1, h: 1.98 },
    rotate_out: { eye: [3.1, 0.9, 1.7], look: [0.1, 0.72, 0], w: 1.3, h: 1.5 },
    cross_arm: { eye: [3.4, 0.25, 1.2], look: [0, 0.98, 0], w: 1.2, h: 1.8 },
    mini_squat: { eye: [0.9, 0.25, 3.6], look: [0.14, 0.89, 0], w: 1.4, h: 1.98 },
    wall_pushup: { eye: [0.2, 0.25, 3.7], look: [0.22, 1.04, 0], w: 1.3, h: 2.28 },
    one_leg_stand: { eye: [0.9, 0.2, 3.6], look: [0.14, 0.89, 0], w: 1.35, h: 1.98 },
    calf_stretch: { eye: [-0.2, 0.25, 3.7], look: [-0.2, 1.04, 0], w: 1.3, h: 2.28 },
    side_bend: { eye: [3.6, 0.2, 0.3], look: [0, 0.88, 0], w: 1.3, h: 1.96 },
    both_knees: { eye: [0.35, 0.9, 3.6], look: [-0.16, 0.34, 0], w: 1.72, h: 1.1 },
    leg_slide_out: { eye: [1.6, 2.7, 2.2], look: [0.05, 0.05, 0], w: 2.0, h: 1.25 },
    hamstring_stretch: { eye: [0.35, 0.8, 3.6], look: [-0.16, 0.48, 0], w: 1.75, h: 1.3 },
    knee_rolls: { eye: [2.7, 1.3, 1.9], look: [-0.05, 0.22, 0], w: 1.45, h: 1.05 },
    short_arc: { eye: [0.45, 0.8, 3.5], look: [0.0, 0.18, 0], w: 2.0, h: 0.85 },
    lying_arm_lift: { eye: [0.2, 0.85, 3.6], look: [-0.25, 0.36, 0], w: 1.95, h: 1.1 },
    prone_leg_raise: { eye: [-0.3, 0.85, 3.6], look: [0.0, 0.2, 0], w: 2.1, h: 0.9 },
    prone_hip_extension: { eye: [-0.3, 0.8, 3.6], look: [0.08, 0.3, 0], w: 1.9, h: 1.0 },
    press_up: { eye: [0.4, 0.7, 3.6], look: [0.02, 0.32, 0], w: 2.1, h: 1.0 },
    side_leg_raise: { eye: [0.5, 0.8, -3.6], look: [-0.06, 0.36, 0], w: 2.4, h: 1.25 },
    clamshell: { eye: [0.9, 0.95, -3.4], look: [-0.16, 0.26, 0], w: 2.05, h: 0.95 },
    kneel_back: { eye: [0.5, 0.5, 3.6], look: [0.12, 0.46, 0], w: 1.9, h: 1.2 },
  }[id]
  const camera = new PerspectiveCamera(24, 1, 0.1, 20)
  const half = Math.tan((camera.fov * Math.PI) / 360)
  /** Where the camera looks from: the way round, the height above the floor as an angle, what is in the middle, and how much is in view. */
  const spot = (eye: number[], look: number[], w: number, h: number) => ({ round: Math.atan2(eye[2]! * near, eye[0]!), up: Math.atan2(eye[1]!, Math.hypot(eye[0]!, eye[2]!)), look: V(look[0], look[1], look[2]), w, h })
  const usual = spot(view.eye, view.look, view.w, view.h)
  let found: ReturnType<typeof spot> | null = null
  /** The second angle. Its size comes from where the whole body goes during the movement, so that nothing is cut off. */
  const second = () => {
    if (found) return found
    const at: Vector3[] = []
    for (const swap of inTurn({ id, side }) ? [false, true] : [false]) for (const k of [0, 0.5, 1]) {
      pose(k, k, 0, swap)
      body.updateMatrixWorld(true)
      // The neck ones stay close: from the hips up.
      const low = CLOSE_UP.has(id) ? where('Pelvis').y + 0.12 : -1
      for (const b of person.bones) { const p = b.getWorldPosition(new Vector3()); if (p.y > low) at.push(p) }
    }
    const to = spot(OTHER_EYE[OTHER_ANGLE[id]], [0, 0, 0], 1, 1)
    const right = V(Math.sin(to.round), 0, -Math.cos(to.round)), away = V(Math.cos(to.round) * Math.cos(to.up), Math.sin(to.up), Math.sin(to.round) * Math.cos(to.up)), top = away.clone().cross(right)
    const span = (d: Vector3) => { const all = at.map((p) => p.dot(d)); return [Math.min(...all), Math.max(...all)] as const }
    const [l, rr] = span(right), [low, high] = span(top), [back, fore] = span(away)
    to.look = right.multiplyScalar((l + rr) / 2).add(top.multiplyScalar((low + high) / 2)).add(away.multiplyScalar((back + fore) / 2))
    // Bones end inside the body: add the hair, the shoes and the hands, and what is nearer looks bigger.
    to.w = (rr - l + 0.34) * 1.08
    to.h = (high - low + 0.34) * 1.08
    return (found = to)
  }
  /** `turned`: 0 is the usual angle, 1 the other one. In between the camera walks around the person. */
  const frame = (w: number, h: number, ring?: Vector3[], turned = 0) => {
    camera.aspect = w / h
    const b = turned ? second() : usual, mix = (x: number, y: number) => x + (y - x) * turned
    // The short way round.
    const by = ((b.round - usual.round + 3 * Math.PI) % (2 * Math.PI)) - Math.PI
    const round = usual.round + by * turned, up = mix(usual.up, b.up), look = usual.look.clone().lerp(b.look, turned), wide = mix(usual.w, b.w), high = mix(usual.h, b.h)
    const dist = Math.max(high / 2 / half, wide / 2 / half / camera.aspect)
    camera.position.set(Math.cos(round) * Math.cos(up), Math.sin(up), Math.sin(round) * Math.cos(up)).multiplyScalar(dist).add(look)
    camera.lookAt(look)
    camera.updateProjectionMatrix()
    if (!ring) return
    // Make room for the whole mat, so that the edge of the picture never cuts it.
    camera.updateMatrixWorld()
    const seen = ring.map((p) => p.clone().project(camera))
    const x = wide / 2 / (half * dist * camera.aspect), y = high / 2 / (half * dist)
    const left = Math.min(-x, ...seen.map((p) => p.x)), right = Math.max(x, ...seen.map((p) => p.x))
    const low = Math.min(-y, ...seen.map((p) => p.y)), top = Math.max(y, ...seen.map((p) => p.y))
    const size = Math.max(right - left, top - low) / 1.84, cx = (left + right) / 2, cy = (low + top) / 2
    camera.projectionMatrix.premultiply(new Matrix4().set(1 / size, 0, 0, -cx / size, 0, 1 / size, 0, -cy / size, 0, 0, 1, 0, 0, 0, 0, 1))
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  }
  return { scene, camera, pose, frame, person, body, flat: onMat || !!wall, corners: onMat && id !== 'ankle_pump' ? [-1.08, 1.08].flatMap((x) => [-0.4, 0.4].map((z) => V(x + (kneeling ? 0.2 : 0), -0.03, z))) : undefined, middle: V(standing ? CHAIR.x / 2 : 0.14, 0, CHAIR.z / 2) }
}

function renderer(canvas: HTMLCanvasElement, keep = false) {
  const r = new WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: keep })
  r.shadowMap.enabled = true
  r.shadowMap.type = PCFShadowMap
  r.toneMapping = ACESFilmicToneMapping
  r.toneMappingExposure = 1.15
  return r
}
function discard(scene: Scene, r: WebGLRenderer) {
  scene.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as Material).dispose() } })
  r.dispose()
  r.forceContextLoss()
}

/** A round mat under whoever stands or sits. Its pattern can be drawn bit by bit, one loop for each repetition. */
function roundMat(scene: Scene, middle: Vector3) {
  const all = new Group(), R = 0.8
  all.position.copy(middle)
  scene.add(all)
  const top = new Mesh(new CircleGeometry(R, 72), new MeshStandardMaterial({ color: '#a8431f', roughness: 1 }))
  const rim = new Mesh(new RingGeometry(R, R + 0.025, 72), new MeshBasicMaterial({ color: '#ffc534', toneMapped: false }))
  top.receiveShadow = true
  for (const m of [top, rim]) { m.rotation.x = -Math.PI / 2; m.position.y = -0.004; all.add(m) }
  const pattern = floorKolam(2)
  pattern.group.scale.setScalar(0.68)
  pattern.colour('#e9a988', '#ffc534', '#ffc534')
  all.add(pattern.group)
  const ring = Array.from({ length: 24 }, (_, i) => new Vector3(Math.cos((i * Math.PI) / 12) * (R + 0.03), 0, Math.sin((i * Math.PI) / 12) * (R + 0.03)).add(middle))
  return { draw: pattern.draw, ring }
}

/** Throws if the phone has no WebGL. The caller then shows words instead. */
/** Where the camera stands for each second angle, seen from the middle of the body. */
const OTHER_EYE: Record<Angle, number[]> = { side: [0.7, 0.3, 3.6], front: [3.5, 0.45, 0.75], behind: [-3.5, 0.5, 0.9], feet: [3, 1.5, 1.7], head: [3, 1.5, 1.7] }

export async function mountFigure(canvas: HTMLCanvasElement, move: Move, who: Who, withMat = true) {
  const model = await loadPerson(who)
  const r = renderer(canvas)
  const { scene, camera, pose, frame, person, flat, middle, corners } = build(model, move)
  // Seen from behind down to the hips, there is no floor in the picture, and a wall would cut the mat in two.
  const mat = !withMat || flat || CLOSE_UP.has(move.id) ? null : roundMat(scene, middle)
  let filled = -1, wide = 0, high = 0, round = 0
  let shown = -1, late = 0, last = 0, turned = false
  // For exercises done on each side in turn: change sides once back at the start.
  let swap = false, reached = false
  return {
    size(w: number, h: number) {
      if (!w || !h) return
      r.setPixelRatio(Math.min(2, devicePixelRatio))
      r.setSize(w, h, false)
      frame((wide = w), (high = h), mat?.ring ?? corners, round)
      shown = -1
    },
    /** 0 is the usual angle, 1 the other one. */
    look(turned: number) { if (wide && turned !== round) { frame(wide, high, mat?.ring ?? corners, (round = turned)); shown = -1 } },
    /** How much of the mat's pattern is there, 0 to 1. */
    fill(much: number) { if (mat && Math.abs(much - filled) > 0.002) { filled = much; mat.draw([much, much]); shown = -1 } },
    /** `now` in ms keeps the person breathing. Leave it out for a still picture. */
    draw(k: number, now?: number) {
      if (k > 0.6) reached = inTurn(move)
      else if (reached && k < 0.01) { reached = false; swap = !swap }
      if (now === undefined) {
        if (Math.abs(k - shown) < 0.0005) return
        pose(k, k, 0, swap)
      } else {
        late = turned ? late + (k - late) * Math.min(1, Math.max(0, now - last) / 170) : k
        turned = true
        last = now
        pose(k, late, Math.sin((now * 2 * Math.PI) / 4200), swap, now)
        // Blinks come unevenly: shut quickly, opened a little slower.
        const turnOf = Math.floor(now / 3400), at = (now % 3400) - 1500 * Math.abs((Math.sin(turnOf * 91.7) * 9301) % 1)
        const blink = at < 0 || at > 240 ? 0 : at < 80 ? at / 80 : (240 - at) / 160
        for (const s of ['Left', 'Right']) person.face(`EyeBlink${s}`, blink)
      }
      shown = k
      r.render(scene, camera)
    },
    dispose: () => discard(scene, r),
  }
}

const made = new Map<string, Promise<[string, string]>>()
let turn: Promise<unknown> = Promise.resolve()
/** The start and end positions as two pictures. Made one after another, because a phone allows only a few 3D canvases at once. */
export function stills(move: Move, who: Who): Promise<[string, string]> {
  const key = `${who} ${move.id} ${move.side}`
  let both = made.get(key)
  if (!both) {
    both = turn.then(() => picture(move, who))
    turn = both.catch(() => { made.delete(key) })
    made.set(key, both)
  }
  return both
}
async function picture(move: Move, who: Who): Promise<[string, string]> {
  const model = await loadPerson(who)
  const canvas = document.createElement('canvas')
  const r = renderer(canvas, true)
  const { scene, camera, pose, frame } = build(model, move)
  r.setSize(480, 400, false)
  frame(480, 400)
  const shot = (k: number) => { pose(k); r.render(scene, camera); return canvas.toDataURL('image/png') }
  const both: [string, string] = [shot(0), shot(1)]
  discard(scene, r)
  return both
}
