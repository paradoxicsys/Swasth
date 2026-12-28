import { Quaternion, Vector3 } from 'three'
import { ease, type MoveId } from '../shared/moves.ts'
import type { Person } from './person.ts'

// The poses of the movements added after the first 23. Each follows a published guide listed in docs/MOVEMENTS.md,
// and test/poses.test.ts measures it on both people. Lengths are metres and angles are radians.

type S = 'L' | 'R'
type Pose = (k: number, late: number, breath: number, swap: boolean) => void
export interface Kit {
  person: Person
  body: { position: Vector3; quaternion: Quaternion; rotation: { set(x: number, y: number, z: number): unknown } }
  side: 'left' | 'right' | 'both'
  /** The working side, or the right one when both work. */
  me: S
  THIGH: number; SHANK: number; UPPER: number; FORE: number; ANKLE: number; SIT: number; LIE: number; HEEL: number; SHOULDER: number; HIP: number; RAIL: number; KNEE: number
  point(bone: string, next: string, way: Vector3, twist?: number): void
  palm(s: S, fingers: Vector3, facing: Vector3): void
  grip(s: S, to: Vector3, out: Vector3): void
  where(bone: string): Vector3
  hang(s: S): void
  sides(): void
  stand(thigh: number, shin: number): void
  onLap(s: S, thigh: number): void
  hold(s: S, x: number, z: number): void
}

const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
const about = (axis: Vector3, a: number) => new Quaternion().setFromAxisAngle(axis, a)
const X = V(1), Y = V(0, 1), Z = V(0, 0, 1), DOWN = -Math.PI / 2
const sign = (s: S) => (s === 'L' ? -1 : 1)
const both = ['L', 'R'] as const

export const ROLL = 0.075, PILLOW = 0.06
/** Where the wall stands: an arm's length from this person's shoulders at the start. */
export function wallAt(id: MoveId, { person, THIGH, SHANK, UPPER, FORE }: Kit): number | undefined {
  const d = person.at('upperarm01.R').clone().sub(person.at('upperleg01.R')), shoulder = (hip: number, lean: number) => hip + d.y * Math.sin(lean) + d.x * Math.cos(lean) + (UPPER + FORE) * 0.975 + 0.065
  return id === 'wall_pushup' ? shoulder((THIGH + SHANK) * Math.sin(0.09), 0.09) : id === 'calf_stretch' ? shoulder(-0.32, 0.1) : undefined
}
/** How high the knee rests on the roll, and the thigh's angle there. */
export function onRoll({ person, THIGH, LIE }: Kit) {
  const y = 2 * ROLL + person.girth('upperleg01.R', 'lowerleg01.R', 0.95, new Vector3(-1)) - 0.012 - LIE, angle = Math.asin(y / THIGH)
  return { angle, x: THIGH * Math.cos(angle) - 0.03 }
}

export function morePoses(kit: Kit): Partial<Record<MoveId, Pose>> {
  const { person, body, side, me, THIGH, SHANK, UPPER, FORE, ANKLE, SIT, LIE, HEEL, SHOULDER, HIP, RAIL, KNEE, point, palm, grip, where, hang, sides, stand, onLap, hold } = kit
  const ARM = UPPER + FORE, LEG = THIGH + SHANK - 0.002
  const works = (s: S) => side === 'both' || s === me
  const other: S = me === 'L' ? 'R' : 'L'
  /** The side whose turn it is, for movements done to each side. */
  const turnOf = (swap: boolean): S => ((me === 'R') !== swap ? 'R' : 'L')

  /** Turns a bone from how it rests to `q`, in the room's directions. */
  const place = (bone: string, q: Quaternion) => person.orient(bone, body.quaternion.clone().invert().multiply(q))
  /** A whole leg. The angles are in the side view (0 forwards, -90 degrees down) and `turn` then turns all of it,
   *  so the knee always bends like a knee. */
  // Neither person's legs hang exactly straight down at rest, so that is taken out first.
  const straight = Object.fromEntries(both.flatMap((s) => [[`upperleg01.${s}`, `lowerleg01.${s}`], [`lowerleg01.${s}`, `foot.${s}`]].map(([a, b]) => [a!, new Quaternion().setFromUnitVectors(person.between(a!, b!).normalize(), V(0, -1))])))
  const leg = (s: S, thigh: number, shank: number, foot: number, turn = new Quaternion()) => {
    place(`upperleg01.${s}`, turn.clone().multiply(about(Z, thigh - DOWN)).multiply(straight[`upperleg01.${s}`]!))
    place(`lowerleg01.${s}`, turn.clone().multiply(about(Z, shank - DOWN)).multiply(straight[`lowerleg01.${s}`]!))
    place(`foot.${s}`, turn.clone().multiply(about(Z, foot)))
  }
  /** The thigh and shin angles that put the ankle at (x, y) from the hip. */
  const bent = (x: number, y: number) => {
    const d = Math.min(Math.hypot(x, y), LEG), thigh = Math.atan2(y, x) + Math.acos((THIGH ** 2 + d ** 2 - SHANK ** 2) / (2 * THIGH * d))
    return [thigh, Math.atan2(y - THIGH * Math.sin(thigh), x - THIGH * Math.cos(thigh))] as const
  }
  const upright = () => body.rotation.set(0, 0, 0)
  const seated = () => { upright(); for (const s of both) leg(s, 0, DOWN, 0) }
  /** Holds the edge of the seat beside the hip. */
  const seat = (s: S) => {
    grip(s, V(0.02, SIT - 0.05, sign(s) * 0.285), V(-1, 0, sign(s) * 0.4))
    palm(s, V(0.25, -1), V(0, 0, -sign(s)))
    person.curl(s, 0.15)
  }
  const onBack = () => { body.rotation.set(0, 0, Math.PI / 2); body.position.set(0, LIE, 0) }
  const FEET = 0.43 * Math.max(1, (THIGH + SHANK) / 0.83)
  const planted = (s: S) => { const [t, c] = bent(FEET - body.position.x, ANKLE - body.position.y); leg(s, t, c, 0) }
  const flatLeg = (s: S, turn?: Quaternion) => { const a = Math.asin(HEEL / LEG); leg(s, a, a, 1.3, turn) }

  const PRONE = person.depth(['Pelvis', 'Spine'], 'upperleg01.R', X) - 0.004 // the hip joint's height, face down
  /** Face down, the hands on the floor beside the head. */
  const onFront = (up = 0) => {
    body.rotation.set(0, 0, DOWN - 1.6 * up) // over a pillow the chest comes down to the floor
    body.position.set(0, PRONE + up, 0)
    person.bend('neck01', 0.12)
    const head = where('head')
    for (const s of both) {
      grip(s, V(head.x - 0.02, 0.055, sign(s) * 0.22), V(-0.4, 0, sign(s)))
      palm(s, V(1, 0, -sign(s) * 0.25), V(0, -1))
    }
  }
  const down = (up = 0) => Math.PI + Math.asin((PRONE + up - 0.06) / LEG)

  const CHEST = person.depth(['Spine1', 'Spine2'], 'upperarm01.R', X) // how far the chest is in front of the shoulder joints
  /** On the side with the working leg on top, looking away from the usual camera side. */
  const lay = about(X, -sign(me) * Math.PI / 2)
  const TILT = Math.max(0.12, Math.asin((SHOULDER + 0.055 - person.girth('upperleg01.R', 'lowerleg01.R', 0.1, Z) - HIP) / (person.at('upperarm01.R').y - person.at('upperleg01.R').y)))
  const onSide = () => {
    const z = sign(me), low = person.girth('upperleg01.R', 'lowerleg01.R', 0.1, Z) + HIP
    body.quaternion.copy(about(Z, -TILT)).multiply(lay).multiply(about(Z, Math.PI / 2))
    body.position.set(0, low, 0)
    // The head rests on the lower arm, and the upper hand is on the floor in front.
    place('head', about(Z, 0.06).multiply(lay).multiply(about(Z, Math.PI / 2)))
    const shoulder = where(`upperarm01.${other}`)
    grip(other, V(shoulder.x - ARM * 0.93, 0.045, shoulder.z - z * 0.12), V(-0.2, 0, -z))
    palm(other, V(-1, 0, 0), V(0, 1))
    const top = where(`upperarm01.${me}`)
    grip(me, V(top.x + 0.1, 0.055, top.z - z * Math.sqrt(Math.max(0, (ARM * 0.97) ** 2 - (top.y - 0.055) ** 2 - 0.01))), V(0.4, 0.3, -z))
    palm(me, V(-0.6, 0, -z), V(0, -1))
  }
  const SHIN = Math.max(...[0.1, 0.35].map((t) => person.girth('lowerleg01.R', 'foot.R', t, X)))
  const CUFF = Math.max(...[0.3, 0.6].flatMap((t) => [Z, V(0, 0, -1)].map((way) => person.girth('lowerleg01.R', 'foot.R', t, way))))
  const HAM = person.girth('upperleg01.R', 'lowerleg01.R', 0.6, V(-1))
  const WIDE = Math.max(person.girth('upperleg01.R', 'lowerleg01.R', 0.6, Z), person.girth('upperleg01.R', 'lowerleg01.R', 0.6, V(0, 0, -1)))
  const HAND = ANKLE + LEG + (person.at('upperarm01.R').y - person.at('upperleg01.R').y) - 0.06 // palms on the wall, about as high as the shoulders
  const facingWall = (id: MoveId) => wallAt(id, kit)! - 0.065

  return {
    /** Sits tall, holds the seat, and lifts one bent knee and then the other. */
    seated_march(k, _l, _b, swap) {
      seated()
      for (const s of both) { seat(s); if (s === turnOf(swap)) leg(s, 0.5 * k, DOWN + 0.04 * k, -0.12 * k) }
    },
    /** The leg is held out straight. Only the foot moves, from pointing away to pulled up. */
    ankle_stretch(k) {
      seated()
      for (const s of both) { seat(s); if (works(s)) leg(s, -0.1, -0.1, 0.72 + 0.88 * k) }
    },
    /** The ear goes towards the shoulder. The face keeps looking ahead and the shoulders stay down. */
    neck_tilt(k, _l, _b, swap) {
      seated()
      for (const s of both) onLap(s, 0)
      const to: S = side === 'both' ? turnOf(swap) : me
      person.nod(X, sign(to) * 0.6 * k)
    },
    neck_bend(k) {
      seated()
      for (const s of both) onLap(s, 0)
      person.nod(Z, -0.68 * k)
    },
    /** Arms crossed on the shoulders. The chest turns and the hips and legs stay. */
    trunk_turn(k, late, _b, swap) {
      seated()
      const to = sign(side === 'both' ? turnOf(swap) : me), a = -to * 0.7 * k
      place('spine01', about(Y, a * 0.45)); place('spine02', about(Y, a)); place('head', about(Y, -to * 0.75 * late))
      const front = X.clone().applyAxisAngle(Y, a)
      for (const s of both) {
        const far = where(`upperarm01.${s === 'L' ? 'R' : 'L'}`), across = V(0, 0, -sign(s)).applyAxisAngle(Y, a)
        const lift = s === 'R' ? 0.085 : 0
        grip(s, far.addScaledVector(front, Math.max(0.1, CHEST) + 0.022 + lift).addScaledVector(across, s === 'R' ? -0.05 : -0.075).add(V(0, s === 'R' ? -0.005 : 0.01)), V(0, s === 'R' ? -0.55 : -0.9, 0).addScaledVector(front, 1))
        palm(s, V(0, 0.55, 0).addScaledVector(across, 0.8).addScaledVector(front, -0.45), front.clone().negate())
      }
    },
    /** The straight arm goes out to the side, up to the height of the shoulder. */
    side_arm_raise(k) {
      upright(); stand(0.03, 0.02)
      for (const s of both) {
        if (!works(s)) { hang(s); continue }
        const z = sign(s), a = 0.16 + person.room + (1.4 - person.room) * k, way = V(0.03, -Math.cos(a), z * Math.sin(a))
        person.lift(s, a)
        point(`upperarm01.${s}`, `lowerarm01.${s}`, way)
        // The elbow is soft, not locked, and the hand trails a little.
        point(`lowerarm01.${s}`, `wrist.${s}`, V(0.07, -Math.cos(a - 0.07), z * Math.sin(a - 0.07)), z * -1.2)
        palm(s, V(0.09, -Math.cos(a - 0.17), z * Math.sin(a - 0.17)), V(0, -Math.sin(a), -z * Math.cos(a)))
      }
    },
    /** The straight arm goes behind, and the body does not lean. */
    arm_back(k) {
      upright(); stand(0.03, 0.02)
      for (const s of both) {
        if (!works(s)) { hang(s); continue }
        const a = DOWN + 0.06 - 0.76 * k, way = V(Math.cos(a), Math.sin(a), sign(s) * 0.12)
        point(`upperarm01.${s}`, `lowerarm01.${s}`, V(Math.cos(a), Math.sin(a), sign(s) * 0.17))
        point(`lowerarm01.${s}`, `wrist.${s}`, way, sign(s) * -1.2)
        palm(s, way, V(0, 0, -sign(s)))
      }
    },
    /** The elbow stays beside the body and the hand comes up to the shoulder. */
    elbow_bend(k) {
      upright(); stand(0.03, 0.02)
      for (const s of both) {
        if (!works(s)) { hang(s); continue }
        const z = sign(s), a = DOWN + 0.12 + 2.3 * k, way = V(Math.cos(a), Math.sin(a), z * 0.1)
        point(`upperarm01.${s}`, `lowerarm01.${s}`, V(0.02, -1, z * 0.16))
        point(`lowerarm01.${s}`, `wrist.${s}`, way, z * -0.6)
        palm(s, way, V(-Math.sin(a), Math.cos(a), 0))
      }
    },
    /** The elbow stays bent and at the side while the hand turns out. */
    rotate_out(k) {
      seated()
      for (const s of both) {
        if (!works(s)) { onLap(s, 0); continue }
        const z = sign(s), a = -0.25 + 1.15 * k, way = V(Math.cos(a), 0.02, z * Math.sin(a))
        point(`upperarm01.${s}`, `lowerarm01.${s}`, V(0, -1, z * 0.16))
        point(`lowerarm01.${s}`, `wrist.${s}`, way, z * -1)
        palm(s, way, V(z * Math.sin(a) * z, 0, -z * Math.cos(a)))
      }
    },
    /** One arm goes across the chest. The other hand holds it above the elbow. */
    cross_arm(k) {
      upright(); stand(0.03, 0.02)
      const z = sign(me), a = 0.4 + 0.44 * k, way = V(Math.cos(a), -0.04, -z * Math.sin(a))
      const shoulder = where(`upperarm01.${me}`), front = V(Math.sin(a), 0, z * Math.cos(a))
      point(`upperarm01.${me}`, `lowerarm01.${me}`, way)
      point(`lowerarm01.${me}`, `wrist.${me}`, way, z * -0.6)
      palm(me, way, V(0, -1).addScaledVector(front, -0.3))
      grip(other, shoulder.addScaledVector(way, UPPER * 0.82).addScaledVector(front, 0.07).add(V(0, -0.075)), V(1, -1, -z * 0.6))
      palm(other, V(0, 0.75, 0).addScaledVector(front, 0.35).add(V(0, 0, z * 0.5)), front.clone().negate())
      person.curl(other, 0.3)
    },
    /** Hands on a chair. A small bend, the back straight and the heels down. */
    mini_squat(k) {
      const most = Math.min(0.4, Math.asin((person.between('foot.R', 'toe1-1.R').x + 0.027) / SHANK)) // the knees stay over the toes
      const thigh = 0.05 + 0.62 * k, shin = 0.04 + (most - 0.04) * k, lean = 0.08 + 0.2 * k
      body.rotation.set(0, 0, -lean)
      stand(thigh, shin)
      person.bend('neck01', lean * 0.7)
      for (const s of both) hold(s, 0.51 - 0.18, sign(s) * 0.15)
    },
    /** The body stays one straight line from the heels to the head, and the elbows bend beside it. */
    wall_pushup(k) {
      const a = 0.09 + 0.16 * k
      body.rotation.set(0, 0, -a)
      body.position.set(LEG * Math.sin(a), ANKLE + LEG * Math.cos(a), 0)
      for (const s of both) {
        leg(s, DOWN - a, DOWN - a, 0)
        grip(s, V(facingWall('wall_pushup'), HAND, sign(s) * (SHOULDER + 0.03)), V(-0.5, -1, sign(s) * 0.35))
        palm(s, V(-0.12, 1), V(1))
      }
    },
    /** Hands on a chair, one foot off the floor, the hips level. */
    one_leg_stand(k, _l, _b, swap) {
      upright(); stand(0.06, 0.05)
      for (const s of both) hold(s, 0.51 - 0.18, sign(s) * 0.15)
      const s = turnOf(swap)
      leg(s, DOWN + 0.06 + 0.3 * k, DOWN - 0.05 - 0.95 * k, -0.5 * k)
    },
    /** Hands on the wall. The back leg stays straight with its heel down while the front knee bends. */
    calf_stretch(k) {
      const x = -0.32 + 0.12 * k, back = -0.6, lean = 0.1 + 0.1 * k
      const y = ANKLE + Math.sqrt(LEG ** 2 - (x - back) ** 2)
      body.rotation.set(0, 0, -lean)
      body.position.set(x, y, 0)
      const [t, c] = bent(-0.02 - x, ANKLE - y), straight = Math.atan2(ANKLE - y, back - x)
      leg(other, t, c, 0)
      leg(me, straight, straight, 0)
      for (const s of both) {
        grip(s, V(facingWall('calf_stretch'), HAND - 0.04, sign(s) * SHOULDER), V(-0.3, -1, sign(s) * 0.35))
        palm(s, V(-0.12, 1), V(1))
      }
    },
    /** Bends straight to the side. The hand slides down the thigh and nothing leans forward. */
    side_bend(k, _l, _b, swap) {
      upright(); stand(0.02, 0.02)
      const to = sign(side === 'both' ? turnOf(swap) : me), a = to * 0.42 * k
      place('spine01', about(X, a * 0.45)); place('spine02', about(X, a)); place('head', about(X, a * 1.1))
      for (const s of both) {
        const z = sign(s) * (HIP + 0.145 + person.room * 0.8), shoulder = where(`upperarm01.${s}`)
        grip(s, V(0.02, shoulder.y - Math.sqrt((ARM * 0.985) ** 2 - (z - shoulder.z) ** 2), z), V(-0.4, 0, sign(s)))
        palm(s, V(0.08, -1), V(0, 0, -sign(s)))
      }
    },
    /** Both knees come to the chest. Each hand holds its own shin just below the knee. */
    both_knees(k) {
      onBack()
      sides()
      const near = ease(Math.min(1, Math.max(0, (k - 0.25) / 0.55))), there = ease(Math.max(0, (k - 0.82) / 0.18)), shut = there
      for (const s of both) {
        const z = sign(s), [t0, c0] = bent(FEET, ANKLE - LIE)
        const t = t0 + (2.34 - t0) * k, c = c0 + (-0.08 - c0) * k
        leg(s, t, c, 1.15 * k, about(X, z * 0.1 * k))
        const from = where(`wrist.${s}`), d = V(Math.cos(c), Math.sin(c)), front = V(-d.y, d.x)
        const to = where(`lowerleg01.${s}`).addScaledVector(d, 0.07).addScaledVector(front, SHIN + (person.room ? 0.034 : 0.045) + 0.06 * (1 - shut)).add(V(0, 0, z * 0.08))
        // The hands wait beside the chest until the knees are within reach, then go over the top of them, never through a leg.
        const over = where(`lowerleg01.${s}`).add(V(-0.17, 0.13, z * 0.08))
        grip(s, from.lerp(over, near).add(V(-0.05, 0.04, z * 0.08).multiplyScalar(Math.sin(Math.PI * near))).lerp(to, there), V(-0.3, -0.5, z))
        palm(s, V(1 - there, 0, -z * there * 0.8).addScaledVector(front, there * (person.room ? 0.02 : 0.35)), V(0, there - 1).addScaledVector(front, -there))
        person.curl(s, (person.room ? 0.45 : 0.35) * ease(Math.max(0, (k - 0.85) / 0.15)))
      }
    },
    /** The straight leg slides out along the floor and back, toes up. */
    leg_slide_out(k) {
      onBack(); sides()
      for (const s of both) flatLeg(s, s === me ? about(Y, -sign(s) * (0.02 + 0.46 * k)) : undefined)
    },
    /** The hands hold behind the thigh, and the knee straightens. */
    hamstring_stretch(k) {
      onBack(); sides()
      planted(other)
      const t = 2.12, c = t - 1.6 + 1.35 * k
      leg(me, t, c, c + Math.PI / 2 - 0.1)
      const along = V(Math.cos(t), Math.sin(t)), behind = V(along.y, -along.x), hip = where(`upperleg01.${me}`)
      for (const s of both) {
        const z = sign(s)
        grip(s, hip.clone().addScaledVector(along, THIGH * (s === me ? 0.6 : 0.74)).addScaledVector(behind, HAM + (s === me ? 0.06 : 0.08)).add(V(0, 0, z * (WIDE + (s === me ? 0.012 : 0.04)))), s === me ? V(0, -0.5, z) : V(0, 1, z * 0.8))
        palm(s, V(0, 0, -z).addScaledVector(behind, s === me ? 0.6 : 1), behind.clone().negate().add(V(0, 0, -z * 0.6)))
        person.curl(s, s === me ? 0.12 : 0)
      }
    },
    /** Both knees roll together to one side. The shoulders stay on the floor. */
    knee_rolls(k, _l, _b, swap) {
      const to = sign(side === 'both' ? turnOf(swap) : me), a = to * 0.75 * k, hips = about(X, a * 0.55)
      onBack()
      body.quaternion.premultiply(hips)
      place('spine01', about(X, a * 0.12).multiply(about(Z, Math.PI / 2))); place('spine02', about(Z, Math.PI / 2))
      sides()
      for (const s of both) {
        const hip = where(`upperleg01.${s}`), foot = V(FEET, ANKLE + (sign(s) === to ? 0.05 : 0.04) * k, sign(s) * (Math.max(0.065, CUFF * 0.92) + person.room * 0.4)), line = foot.sub(hip)
        const [t, c] = bent(Math.hypot(line.x, line.z), line.y)
        const yaw = about(Y, Math.atan2(-line.z, line.x)), axis = line.clone().normalize()
        leg(s, t, c, 0, about(axis, a * (sign(s) === to ? 1.03 : 0.94)).multiply(yaw))
      }
    },
    /** A roll under the knee. The knee straightens and only the heel lifts. */
    short_arc(k) {
      onBack(); sides()
      const t = onRoll(kit).angle, c0 = -Math.asin((THIGH * Math.sin(t) - HEEL) / SHANK)
      for (const s of both) works(s) ? leg(s, t, c0 + (t - 0.02 - c0) * k, 1.1 + 0.35 * k) : planted(s)
    },
    /** One hand holds the other wrist and lifts that arm up over the head. */
    lying_arm_lift(k) {
      onBack()
      for (const s of both) planted(s)
      const mid = where('upperarm01.L').add(where('upperarm01.R')).multiplyScalar(0.5), z = sign(me)
      const a = 0.6 + 1.95 * k, way = V(Math.cos(a), Math.sin(a)), R = Math.sqrt((ARM * 0.96) ** 2 - SHOULDER ** 2)
      const wrist = mid.clone().addScaledVector(way, R).add(V(0, 0, z * 0.02))
      grip(me, wrist, V(0.2, 0, z))
      palm(me, way, V(0, 0, -z))
      grip(other, wrist.clone().addScaledVector(way, -0.05).add(V(0, 0, -z * 0.085)), V(0.4, 0, -z))
      palm(other, way.clone().multiplyScalar(0.45).add(V(0, 0, z)), V(way.y, -way.x))
      person.curl(other, 0.45)
    },
    /** Face down. The straight leg lifts from the hip and the pelvis stays down. */
    prone_leg_raise(k) {
      onFront()
      for (const s of both) { const a = down() - (works(s) ? 0.36 * k : 0); leg(s, a, a, a - 2 * Math.PI + 0.3) }
    },
    /** Face down with a pillow under the hips. The bent knee lifts. */
    prone_hip_extension(k) {
      onFront(PILLOW)
      const flat = down(PILLOW)
      leg(other, flat, flat, flat - 2 * Math.PI + 0.3)
      leg(me, flat - 0.32 * k, Math.PI / 2 - 0.25 * k, -Math.PI * 1 - 0.1 - 0.25 * k)
    },
    /** The hands press and the chest comes up. The hips and legs stay on the floor. */
    press_up(k, late) {
      body.rotation.set(0, 0, DOWN)
      body.position.set(0, PRONE, 0)
      for (const s of both) { const a = down(); leg(s, a, a, a - 2 * Math.PI + 0.3) }
      person.bend('spine01', 0); person.bend('spine02', 0)
      const hands = where('upperarm01.R').x - 0.02
      person.bend('spine01', 0.46 * k); person.bend('spine02', 0.46 * k); person.bend('neck01', 0.12 + 0.12 * late)
      for (const s of both) {
        grip(s, V(hands, 0.06, sign(s) * (SHOULDER + 0.05)), V(-1, 0.6, sign(s) * 0.3))
        palm(s, V(1), V(0, -1))
      }
    },
    /** On the side, the lower knee bent. The straight top leg lifts and does not turn. */
    side_leg_raise(k) {
      onSide()
      const z = sign(me)
      leg(other, 0.55, 0.55 - 1.35, 0.55 - 1.35 + Math.PI / 2 - 0.3, lay.clone().multiply(about(Y, -z * 0.05)))
      leg(me, 0, 0, Math.PI / 2 - 0.1, lay.clone().multiply(about(Y, z * (0.05 - 0.7 * k))))
    },
    /** On the side, knees bent and feet together. The top knee opens and the pelvis stays still. */
    clamshell(k) {
      onSide()
      const t = 0.75, c = t - Math.PI / 2, f = c + Math.PI / 2 - 0.25
      const axis = V(THIGH * Math.cos(t) + SHANK * Math.cos(c), THIGH * Math.sin(t) + SHANK * Math.sin(c)).normalize()
      leg(other, t, c, f, lay)
      // The top foot rests on the lower one, so the leg slopes down a little from the hip.
      const slope = Math.asin((2 * HIP - 0.115) / V(THIGH * Math.cos(t) + SHANK * Math.cos(c), THIGH * Math.sin(t) + SHANK * Math.sin(c)).length())
      const sloped = about(V(0, 0, 1).cross(axis), -sign(me) * -slope)
      leg(me, t, c, f, lay.clone().multiply(sloped).multiply(about(axis, sign(me) * (person.room * 2 + (0.85 - person.room * 2) * k))))
      // The feet stay together, sole beside sole.
      place(`foot.${me}`, lay.clone().multiply(sloped).multiply(about(axis, sign(me) * 0.2 * k)).multiply(about(Z, f)))
    },
    /** From hands and knees the hips go back towards the heels. The hands stay where they are. */
    kneel_back(k) {
      const WRIST = 0.055, f = 1.17 * k
      const a = person.at('spine01').clone().sub(person.at('upperleg01.R')).setZ(0), b = person.at('spine02').clone().sub(person.at('spine01')).setZ(0), c = person.at('upperarm01.R').clone().sub(person.at('spine02')).setZ(0)
      const e1 = 0.03 - 0.42 * k, e2 = 0.03 - 0.36 * k
      const shoulder = (t: number) => a.clone().applyAxisAngle(Z, t).add(b.clone().applyAxisAngle(Z, t + e1)).add(c.clone().applyAxisAngle(Z, t + e1 + e2))
      const solve = (want: number, ea = 0.03) => { let lo = -Math.PI, hi = -0.3; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if ((ea ? shoulder(m).y : 0) < want) lo = m; else hi = m } return lo }
      const hip = V(-THIGH * Math.sin(f), KNEE + THIGH * Math.cos(f)), high = ARM - 0.02 + WRIST
      const t = solve(high + (0.255 - high) * k - hip.y)
      body.rotation.set(0, 0, t)
      body.position.copy(hip)
      person.bend('spine01', e1); person.bend('spine02', e2); person.bend('neck01', 0.05 - 0.1 * k)
      const flat = a.clone().add(b).add(c).length()
      for (const s of both) {
        leg(s, DOWN + f, -Math.PI + 0.02, -Math.PI + 0.12)
        grip(s, V(flat, WRIST, sign(s) * SHOULDER), V(-0.5, 0.3, sign(s) * 0.6))
        palm(s, V(1, -0.06), V(0, -1))
      }
    },
  }
}
