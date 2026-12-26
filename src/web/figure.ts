import {
  ACESFilmicToneMapping, BoxGeometry, DirectionalLight, DoubleSide, Group, HemisphereLight, LatheGeometry, Mesh, MeshStandardMaterial,
  PCFShadowMap, PerspectiveCamera, PlaneGeometry, Scene, ShadowMaterial, SphereGeometry, Vector2, WebGLRenderer, type Material, type Object3D,
} from 'three'
import type { Move } from '../shared/moves.ts'

// A plain mannequin posed by joint angles. It faces +x, so its right side is +z.

const THIGH = 0.43, SHANK = 0.41, SIT = 0.49, LIE = 0.13, ANKLE = 0.08
const at = <T extends Object3D>(o: T, x: number, y: number, z: number) => { o.position.set(x, y, z); return o }

function limb(len: number, top: number, mid: number, end: number, mat: Material) {
  const pts: Vector2[] = []
  for (let i = 0; i <= 28; i++) {
    const u = i / 28
    const r = u < 0.35 ? top + (mid - top) * Math.sin((u / 0.35) * (Math.PI / 2)) : mid + (end - mid) * (1 - Math.cos(((u - 0.35) / 0.65) * (Math.PI / 2)))
    pts.push(new Vector2(Math.max(0.001, r * Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 14))), -len * u))
  }
  const m = new Mesh(new LatheGeometry(pts, 32), mat)
  m.castShadow = m.receiveShadow = true
  return m
}
function ball(r: number, mat: Material, x = 1, y = 1, z = 1) {
  const m = new Mesh(new SphereGeometry(r, 32, 24), mat)
  m.scale.set(x, y, z)
  m.castShadow = true
  return m
}

function build({ id, side }: Move) {
  const scene = new Scene()
  const paint = (color: string, roughness = 0.62) => new MeshStandardMaterial({ color, roughness, side: DoubleSide })
  const skin = paint('#e6e9ed'), far = paint('#b9c2cc'), joint = paint('#7d8a98'), work = paint('#2f56ea', 0.45), wood = paint('#56626f', 0.7)
  const near = side === 'left' ? -1 : 1 // the working leg is always the one nearest the camera
  const lying = id === 'heel_slide'

  const body = at(new Group(), 0, lying ? LIE : SIT, 0)
  const torso = new Group()
  torso.rotation.z = lying ? Math.PI / 2 : 0
  torso.add(
    at(ball(0.135, skin, 0.95, 0.85, 1.18), 0, 0.02, 0), at(ball(0.125, skin, 0.9, 1.25, 1.12), 0, 0.19, 0), at(ball(0.15, skin, 0.86, 1.12, 1.22), 0.005, 0.37, 0),
    at(ball(0.05, joint, 1, 1.7, 1), 0.015, 0.56, 0), at(ball(0.1, skin, 1.02, 1.22, 0.86), 0.035, 0.71, 0),
  )
  for (const z of [-1, 1]) {
    const m = z === near ? skin : far
    const arm = at(new Group(), 0, 0.43, z * 0.2)
    const fore = at(new Group(), 0, -0.275, 0)
    fore.add(limb(0.23, 0.034, 0.038, 0.025, m), at(ball(0.036, m, 0.8, 1.3, 0.6), 0, -0.262, 0))
    arm.add(ball(0.056, joint), limb(0.27, 0.045, 0.05, 0.036, m), at(ball(0.037, joint), 0, -0.275, 0), fore)
    arm.rotation.z = lying ? -0.12 : 0.16
    arm.rotation.x = lying ? -z * 0.16 : 0
    fore.rotation.z = lying ? 0.1 : 0.98
    torso.add(arm)
  }
  body.add(torso)

  const legs = [-1, 1].map((z) => {
    const works = side === 'both' || z === near
    const m = works ? work : far
    const hip = at(new Group(), 0, 0, z * 0.095)
    const knee = at(new Group(), 0, -THIGH, 0)
    const ankle = at(new Group(), 0, -SHANK, 0)
    ankle.add(ball(0.037, joint), at(ball(0.052, m, 2.2, 0.72, 0.9), 0.062, -0.042, 0))
    knee.add(limb(SHANK - 0.01, 0.052, 0.062, 0.035, m), ankle)
    hip.add(limb(THIGH, 0.08, 0.088, 0.056, m), at(ball(0.058, joint), 0, -THIGH, 0), knee)
    body.add(hip)
    /** Puts the ankle at (x, y) from the hip with the knee bent forwards, and the foot at `pitch` to the floor. */
    const reach = (x: number, y: number, pitch: number) => {
      const d = Math.min(Math.hypot(x, y), THIGH + SHANK - 0.002)
      const thigh = Math.atan2(y, x) + Math.acos((THIGH ** 2 + d ** 2 - SHANK ** 2) / (2 * THIGH * d))
      const shank = Math.atan2(y - THIGH * Math.sin(thigh), x - THIGH * Math.cos(thigh))
      hip.rotation.z = thigh + Math.PI / 2
      knee.rotation.z = shank - thigh
      ankle.rotation.z = pitch - shank - Math.PI / 2
    }
    return { works, hip, knee, ankle, reach }
  })
  scene.add(body)

  if (lying) {
    const mat = at(new Mesh(new BoxGeometry(2.1, 0.03, 0.72), paint('#c3ccd6', 0.9)), 0.02, -0.015, 0)
    mat.receiveShadow = true
    scene.add(mat)
  } else {
    const box = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      const m = at(new Mesh(new BoxGeometry(w, h, d), wood), x, y, z)
      m.castShadow = m.receiveShadow = true
      scene.add(m)
    }
    box(0.46, 0.035, 0.46, 0.03, 0.385, 0)
    for (const x of [-0.18, 0.24]) for (const z of [-0.2, 0.2]) box(0.028, 0.38, 0.028, x, 0.19, z)
    for (const z of [-0.2, 0.2]) box(0.028, 0.52, 0.028, -0.18, 0.65, z)
    box(0.024, 0.16, 0.42, -0.18, 0.82, 0)
  }

  scene.add(new HemisphereLight('#ffffff', '#aab6c4', 2.1))
  const sun = at(new DirectionalLight('#ffffff', 2.6), 1.4, 3, 2.2 * near)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.radius = 5
  Object.assign(sun.shadow.camera, { left: -1.5, right: 1.5, top: 1.6, bottom: -1.2 })
  scene.add(sun)
  const floor = at(new Mesh(new PlaneGeometry(8, 8), new ShadowMaterial({ opacity: 0.16 })), 0, lying ? -0.03 : 0, 0)
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  scene.add(floor)

  const pose = (k: number) => {
    for (const leg of legs) {
      const t = leg.works ? k : 0
      if (id === 'knee_extension') {
        leg.hip.rotation.z = Math.PI / 2
        leg.knee.rotation.z = -Math.PI / 2 + 1.45 * t
        leg.ankle.rotation.z = 0.12 * t
      } else if (id === 'heel_slide') {
        // The heel stays on the floor all the way.
        const pitch = 1.25 - 1.0 * t
        leg.reach(0.83 - 0.4 * t, 0.085 - LIE, pitch)
      } else {
        // The ball of the foot stays where it is and the heel turns up around it.
        const a = -0.62 * t, bx = 0.11, by = ANKLE - 0.012
        leg.reach(THIGH + bx - bx * Math.cos(a) - by * Math.sin(a), 0.012 - SIT - bx * Math.sin(a) + by * Math.cos(a), a)
      }
    }
  }

  // How much has to be in view, so that no screen shape crops the figure.
  const view = {
    knee_extension: { eye: [1.75, 0.55, 3.55], look: [0.26, 0.64, 0], w: 1.46, h: 1.52 },
    heel_slide: { eye: [0.9, 1.5, 3.5], look: [0.0, 0.16, 0], w: 2.02, h: 0.86 },
    heel_raise: { eye: [1.3, 0.2, 3.6], look: [0.18, 0.64, 0], w: 1.12, h: 1.5 },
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
  return { scene, camera, pose, frame }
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
export function mountFigure(canvas: HTMLCanvasElement, move: Move) {
  const r = renderer(canvas)
  const { scene, camera, pose, frame } = build(move)
  let shown = -1
  return {
    size(w: number, h: number) {
      if (!w || !h) return
      r.setPixelRatio(Math.min(2, devicePixelRatio))
      r.setSize(w, h, false)
      frame(w, h)
      shown = -1
    },
    draw(k: number) {
      if (Math.abs(k - shown) < 0.0005) return
      shown = k
      pose(k)
      r.render(scene, camera)
    },
    dispose: () => discard(scene, r),
  }
}

/** The start and end positions as two pictures. */
export function stills(move: Move): [string, string] {
  const canvas = document.createElement('canvas')
  const r = renderer(canvas, true)
  const { scene, camera, pose, frame } = build(move)
  r.setSize(480, 400, false)
  frame(480, 400)
  const shot = (k: number) => { pose(k); r.render(scene, camera); return canvas.toDataURL('image/png') }
  const both: [string, string] = [shot(0), shot(1)]
  discard(scene, r)
  return both
}
