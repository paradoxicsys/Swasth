import {
  ACESFilmicToneMapping, BoxGeometry, ExtrudeGeometry, Shape, DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardMaterial,
  PCFShadowMap, PerspectiveCamera, PlaneGeometry, Scene, ShadowMaterial, Vector3, WebGLRenderer, type Material, type Object3D,
} from 'three'
import { ease, ON_BACK, type Move } from '../shared/moves.ts'
import { loadPerson, makePerson, type Who } from './person.ts'

const at = <T extends Object3D>(o: T, x: number, y: number, z: number) => { o.position.set(x, y, z); return o }

export function build(model: Group, { id, side }: Move) {
  const scene = new Scene()
  const paint = (color: string, roughness: number) => new MeshStandardMaterial({ color, roughness })
  const near = side === 'left' ? -1 : 1 // the working leg is always the one nearest the camera
  const lying = ON_BACK.has(id), standing = id === 'squat'
  const person = makePerson(model, side === 'both' ? ['L', 'R'] : side === 'left' ? ['L'] : ['R'])
  const { aim, level, bend } = person
  for (const s of ['Left', 'Right']) person.face(`MouthSmile${s}`, 0.3)

  const flat = (a: string, b: string) => { const v = person.between(a, b); return Math.hypot(v.x, v.y, v.z) }
  const THIGH = flat('upperleg01.R', 'lowerleg01.R'), SHANK = flat('lowerleg01.R', 'foot.R')
  const ANKLE = person.at('foot.R').y - person.ground
  const hipAt = person.at('upperleg01.R')
  const SIT = SHANK + ANKLE
  const LIE = 0.115 // from the floor to the hip joint, on the back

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
    } else if (!standing) {
      // Hands rest on the thighs.
      aim(`upperarm01.${s}`, `lowerarm01.${s}`, 0.12, -1, z * 0.2)
      aim(`lowerarm01.${s}`, `wrist.${s}`, 0.86, -0.44, z * -0.3, z * -1.2)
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

  if (lying) {
    const L = 1.06, D = 0.37, R = 0.1
    const outline = new Shape().moveTo(-L + R, -D).lineTo(L - R, -D).quadraticCurveTo(L, -D, L, -D + R).lineTo(L, D - R).quadraticCurveTo(L, D, L - R, D)
      .lineTo(-L + R, D).quadraticCurveTo(-L, D, -L, D - R).lineTo(-L, -D + R).quadraticCurveTo(-L, -D, -L + R, -D)
    const mat = at(new Mesh(new ExtrudeGeometry(outline, { depth: 0.02, bevelSize: 0.008, bevelThickness: 0.006, bevelSegments: 3 }), paint('#a9d3bb', 0.95)), 0.0, -0.026, 0)
    mat.rotation.x = -Math.PI / 2
    mat.receiveShadow = true
    scene.add(mat)
  } else if (!standing) {
    const wood = paint('#8a6a4f', 0.7)
    const SEAT = SIT - 0.1
    const box = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      const m = at(new Mesh(new BoxGeometry(w, h, d), wood), x, y, z)
      m.castShadow = m.receiveShadow = true
      scene.add(m)
    }
    box(0.46, 0.035, 0.46, 0.03, SEAT - 0.018, 0)
    for (const x of [-0.18, 0.24]) for (const z of [-0.2, 0.2]) box(0.028, SEAT - 0.03, 0.028, x, (SEAT - 0.03) / 2, z)
    for (const z of [-0.2, 0.2]) box(0.028, 0.52, 0.028, -0.18, SEAT + 0.25, z)
    box(0.024, 0.16, 0.42, -0.18, SEAT + 0.42, 0)
  }

  // A warm main light, and two cool ones from behind that draw a bright edge around the person.
  scene.add(new HemisphereLight('#fffaf0', '#9fb3a6', 1.7))
  scene.add(at(new DirectionalLight('#d9fff0', 3.4), -2.4, 2.2, -2.6 * near), at(new DirectionalLight('#fff3d6', 2.2), 2.8, 1.4, -2.2 * near))
  const sun = at(new DirectionalLight('#fff4e3', 2.7), 1.4, 3, 2.2 * near)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.radius = 5
  Object.assign(sun.shadow.camera, { left: -1.5, right: 1.5, top: 1.6, bottom: -1.2 })
  scene.add(sun)
  const floor = at(new Mesh(new PlaneGeometry(8, 8), new ShadowMaterial({ opacity: 0.16 })), 0, lying ? -0.03 : 0, 0)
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
  const squat = (k: number, late: number) => {
    const thigh = 0.05 + 1.05 * k, shin = 0.04 + 0.42 * k, lean = 0.5 * k
    body.rotation.z = -lean
    body.position.set(upright * (SHANK * Math.sin(shin) - THIGH * Math.sin(thigh)), hipHeight(thigh, shin), 0)
    for (const leg of legs) leg.set(-Math.PI / 2 + thigh, -Math.PI / 2 - shin, 0, APART)
    const arm = -Math.PI / 2 + 0.08 + 1.4 * late + lean, fore = arm + 0.14 + 0.35 * (k - late)
    for (const [s, z] of [['L', -1], ['R', 1]] as const) {
      aim(`upperarm01.${s}`, `lowerarm01.${s}`, Math.cos(arm), Math.sin(arm), z * 0.14)
      aim(`lowerarm01.${s}`, `wrist.${s}`, Math.cos(fore), Math.sin(fore), z * 0.02, z * -1.2)
    }
    bend('neck01', lean * 0.7)
  }

  // Hands start beside the hips and end on the front of the shin, one each side.
  const UPPER = flat('upperarm01.R', 'lowerarm01.R'), FORE = flat('lowerarm01.R', 'wrist.R')
  const arms = (['L', 'R'] as const).map((s) => {
    const z = s === 'L' ? -1 : 1
    const shoulder = person.at(`upperarm01.${s}`).clone().sub(person.root.position.clone().negate())
    const rest = shoulder.clone()
      .addScaledVector(new Vector3(-0.1, -1, z * 0.32).normalize(), UPPER)
      .addScaledVector(new Vector3(0.02, -1, z * 0.14).normalize(), FORE)
    return { s, z, shoulder, rest }
  })
  /** Bends the elbow so that the wrist gets to `to`, in the body's own directions. */
  const hand = ({ s, z, shoulder }: (typeof arms)[number], to: Vector3, grip: number) => {
    const line = to.clone().sub(shoulder)
    const d = Math.min(line.length(), UPPER + FORE - 0.002)
    line.normalize()
    const along = (UPPER ** 2 + d ** 2 - FORE ** 2) / (2 * d)
    const out = new Vector3(-0.5, -0.3, z * 0.8)
    out.addScaledVector(line, -out.dot(line)).normalize()
    const elbow = line.clone().multiplyScalar(along).addScaledVector(out, Math.sqrt(Math.max(0, UPPER ** 2 - along ** 2)))
    const fore = line.clone().multiplyScalar(d).sub(elbow)
    aim(`upperarm01.${s}`, `lowerarm01.${s}`, elbow.x, elbow.y, elbow.z)
    aim(`lowerarm01.${s}`, `wrist.${s}`, fore.x, fore.y, fore.z, z * -1.2)
    // The fingers turn from the arm's own line to lie across the shin.
    fore.normalize().lerp(new Vector3(0.4, -0.4, -z), grip)
    aim(`wrist.${s}`, `wrist.${s}`, fore.x, fore.y, fore.z, z * -1.2 * (1 - grip), `lowerarm01.${s}`)
  }

  const HEEL = ANKLE * 0.75 - LIE // the ankle's height from the hip when the leg rests on the floor
  const LIFT = 0.305 // how far the foot rises in a straight leg raise
  /** `late` trails a little behind `k`: the head, hands and feet of a real person never start with the limb that leads. `breath` is from -1 to 1. */
  const pose = (k: number, late = k, breath = 0) => {
    bend('spine01', 0.014 * breath)
    if (standing) return squat(k, late)
    if (!lying) {
      // The eyes go to the working leg, and the back gives a little as it rises.
      bend('neck01', -0.05 - 0.13 * late - 0.008 * breath)
      body.rotation.z = id === 'knee_extension' ? 0.025 * late : 0
    } else bend('neck01', (id === 'knee_to_chest' ? -0.16 : -0.05) * late)
    for (const leg of legs) {
      const t = leg.works ? k : 0
      if (id === 'ankle_pump') {
        // From toes pointing away to toes pulled up. The legs do not move.
        leg.reach(THIGH + SHANK - 0.004, HEEL, leg.works ? 1.05 + 0.8 * t : 1.25)
        continue
      }
      if (id === 'leg_raise') {
        const from = Math.asin(HEEL / (THIGH + SHANK)), a = from + (Math.asin((HEEL + LIFT) / (THIGH + SHANK)) - from) * t
        if (leg.works) leg.set(a, a, 1.45 + a - from)
        else leg.reach(0.46, ANKLE - LIE, 0)
        continue
      }
      if (id === 'knee_to_chest') {
        const { thigh, shank } = leg.reach(0.46, ANKLE - LIE, 0)
        if (!leg.works) continue
        const up = thigh + (2.15 - thigh) * t, down = shank + (0.05 - shank) * t
        leg.set(up, down, 1.45 * t)
        const x = THIGH * Math.cos(up) + 0.13 * Math.cos(down), y = THIGH * Math.sin(up) + 0.13 * Math.sin(down) + 0.08
        for (const arm of arms) {
          const shin = new Vector3(y, -x, (leg.s === 'L' ? -1 : 1) * Math.abs(hipAt.z) + arm.z * 0.085)
          const there = ease(Math.min(1, t * 1.15))
          hand(arm, arm.rest.clone().lerp(shin, there), there)
        }
        continue
      }
      if (id === 'knee_extension') {
        leg.set(0, -Math.PI / 2 + 1.54 * t, 1.5 * t - 0.25 * (t - (leg.works ? late : 0)))
      } else if (id === 'heel_slide') {
        // The heel stays on the floor all the way.
        const far = THIGH + SHANK - 0.004
        leg.reach(far - 0.4 * t, ANKLE * 0.75 - LIE, 1.25 - 1.0 * t)
      } else {
        // The ball of the foot stays where it is and the heel turns up around it.
        const a = -0.6 * t, c = Math.cos(a), n = Math.sin(a)
        leg.reach(THIGH + ball.x - (ball.x * c - ball.y * n), -SIT + ANKLE + ball.y - (ball.x * n + ball.y * c), a)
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
    squat: { eye: [1.25, 0.25, 3.6], look: [0.05, 0.89, 0], w: 1.25, h: 1.98 },
  }[id]
  const camera = new PerspectiveCamera(24, 1, 0.1, 20)
  camera.position.set(view.look[0]! + view.eye[0]!, view.look[1]! + view.eye[1]!, view.eye[2]! * near)
  camera.lookAt(view.look[0]!, view.look[1]!, 0)
  const far0 = camera.position.clone().sub({ x: view.look[0]!, y: view.look[1]!, z: 0 })
  const frame = (w: number, h: number) => {
    camera.aspect = w / h
    const half = Math.tan((camera.fov * Math.PI) / 360)
    const dist = Math.max(view.h / 2 / half, view.w / 2 / half / camera.aspect)
    camera.position.copy(far0).setLength(dist).add({ x: view.look[0]!, y: view.look[1]!, z: 0 })
    camera.updateProjectionMatrix()
  }
  return { scene, camera, pose, frame, person, body }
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

/** Throws if the phone has no WebGL. The caller then shows words instead. */
export async function mountFigure(canvas: HTMLCanvasElement, move: Move, who: Who) {
  const model = await loadPerson(who)
  const r = renderer(canvas)
  const { scene, camera, pose, frame, person } = build(model, move)
  let shown = -1, late = 0, last = 0, turned = false
  return {
    size(w: number, h: number) {
      if (!w || !h) return
      r.setPixelRatio(Math.min(2, devicePixelRatio))
      r.setSize(w, h, false)
      frame(w, h)
      shown = -1
    },
    /** `now` in ms keeps the person breathing. Leave it out for a still picture. */
    draw(k: number, now?: number) {
      if (now === undefined) {
        if (Math.abs(k - shown) < 0.0005) return
        pose(k)
      } else {
        late = turned ? late + (k - late) * Math.min(1, Math.max(0, now - last) / 170) : k
        turned = true
        last = now
        pose(k, late, Math.sin((now * 2 * Math.PI) / 4200))
        const blink = Math.max(0, 1 - Math.abs((now % 3700) - 90) / 90)
        for (const s of ['Left', 'Right']) person.face(`EyeBlink${s}`, blink)
      }
      shown = k
      r.render(scene, camera)
    },
    dispose: () => discard(scene, r),
  }
}

/** The start and end positions as two pictures. */
export async function stills(move: Move, who: Who): Promise<[string, string]> {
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
