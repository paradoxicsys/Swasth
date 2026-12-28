import { ACESFilmicToneMapping, Light, Mesh, MeshBasicMaterial, type Material, type MeshStandardMaterial, type Object3D, PCFShadowMap, PerspectiveCamera, PlaneGeometry, SkinnedMesh, Texture, Vector3, WebGLRenderer } from 'three'
import { build } from '../web/figure.ts'
import { loadPerson, type Who } from '../web/person.ts'
import type { MoveId } from '../shared/moves.ts'
import { drawn } from './drawn.ts'
import { floorKolam } from './floor.ts'
import { patience } from './patience.ts'
import { stiffen } from './stiff.ts'
import { walk } from './walk.ts'

// One person and one camera for the whole page. The camera goes round the person instead of the page cutting to a new picture.

type Side = 'left' | 'right' | 'both'
type Act = ReturnType<typeof build>
export interface Shot {
  act: MoveId; side: Side; who?: Who
  /** How far into the movement, 0 to 1. */
  k: number
  /** How sore and stiff his shoulder looks, 0 to 1. */
  stiff?: number
  /** Walking: strides taken so far, and how much of a walk it is, 0 to 1. */
  stride?: number; walks?: number
  /** The blue on the working part, 0 to 1. Without it he is simply well. */
  glow?: number
  /** A small smile, 0 to 1. */
  smile?: number
  /** Camera: degrees round from the front, degrees up, metres of room seen from top to bottom, and where the feet are on the screen (0 to 1 from the left and from the top). */
  az?: number; el?: number; tall?: number; x?: number; feet?: number
  /** Draw only inside this part of the page, framed the way the app frames it. */
  box?: { x: number; y: number; w: number; h: number }
  kolam?: number[]; floor?: string | null; fade?: number
}
const RAD = Math.PI / 180

/** Frees everything a person holds on the graphics card. Each person is read from the file anew, so nothing here belongs to another one. */
export function release(scene: Object3D) {
  scene.traverse((o) => {
    if (o instanceof Light) o.dispose() // and its shadow picture
    if (!(o instanceof Mesh)) return
    o.geometry.dispose()
    if (o instanceof SkinnedMesh) o.skeleton.dispose()
    for (const m of [o.material].flat() as Material[]) { for (const t of Object.values(m)) if (t instanceof Texture) t.dispose(); m.dispose() }
  })
}

export async function makeStage(canvas: HTMLCanvasElement, asDrawing = false) {
  const r = new WebGLRenderer({ canvas, alpha: true, antialias: true })
  r.shadowMap.enabled = true
  r.shadowMap.type = PCFShadowMap
  r.toneMapping = ACESFilmicToneMapping
  r.toneMappingExposure = 1.15
  const acts = new Map<string, Act>(), asked = new Set<string>(), used: string[] = [], tries = patience()
  // Back on the internet, everyone gets a new chance.
  addEventListener('online', tries.reset)
  const key = (id: string, side: string, who: string) => `${who} ${id} ${side}`
  const need = async (act: MoveId, side: Side, who: Who) => {
    const name = key(act, side, who)
    if (asked.has(name) || !tries.may(name)) return
    asked.add(name)
    try {
      const a = build(await loadPerson(who), { id: act, side })
      if (asDrawing) drawn(a.scene, a.person.meshes)
      // Shaders and pictures go to the graphics card now, not in the middle of a scroll.
      for (const m of a.person.meshes) for (const t of Object.values(m.material as MeshStandardMaterial)) if (t instanceof Texture) r.initTexture(t)
      await r.compileAsync(a.scene, cam)
      acts.set(name, a)
      // Also if the page has moved on and never draws this one, or it would stay for ever.
      if (who !== 'father' && !used.includes(name)) used.splice(1, 0, name)
      tries.worked(name)
    } catch (e) { asked.delete(name); tries.failed(name); throw e }
  }
  const cam = new PerspectiveCamera(24, 1, 0.1, 80)
  const floor = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ toneMapped: false }))
  floor.rotation.order = 'YXZ'
  const kolam = floorKolam()
  let w = 1, h = 1
  const spot = new Vector3()
  let last: Act | undefined

  return {
    need, kolam,
    ready: (act: MoveId, side: Side, who: Who) => acts.has(key(act, side, who)),
    size() { w = innerWidth; h = innerHeight; r.setPixelRatio(Math.min(w < 760 ? 2 : 1.75, devicePixelRatio)); r.setSize(w, h, false) },
    draw(s: Shot, now: number, still: boolean) {
      const who = s.who ?? 'man', name = key(s.act, s.side, who), a = acts.get(name)
      if (!a) { void need(s.act, s.side, who).catch(() => {}); canvas.style.opacity = '0'; return false }
      // Only the few most recent people are kept, because a phone has little memory for them.
      if (used[0] !== name) {
        // The older man is on most of the page, so he always stays. Building him again would hold up the scroll.
        const i = used.indexOf(name); if (i >= 0) used.splice(i, 1); if (who !== 'father') used.unshift(name)
        for (const old of used.splice(4)) {
          const gone = acts.get(old)
          if (gone) { gone.scene.remove(floor, kolam.group); release(gone.scene) } // those two are everyone's
          acts.delete(old); asked.delete(old)
        }
      }
      last = a
      a.pose(s.k, s.k, still ? 0 : Math.sin((now * 2 * Math.PI) / 4200), false)
      if (s.act === 'side_arm_raise' && !s.box) { stiffen(a.person, a.body, s.stiff ?? 0); walk(a.person, a.body, s.stride ?? 0, s.walks ?? 0) }
      for (const x of a.person.meshes) { const g = (x.material as MeshStandardMaterial).userData.glow; if (g) g.value = s.glow ?? 1 }
      const blink = still ? 0 : Math.max(0, 1 - Math.abs((now % 3700) - 90) / 90)
      for (const side of ['Left', 'Right']) a.person.face(`EyeBlink${side}`, blink)
      for (const side of ['Left', 'Right']) a.person.face(`MouthSmile${side}`, s.smile ?? 0)
      canvas.style.opacity = String(s.fade ?? 1)
      r.setScissorTest(false)
      r.clear()
      if (s.box) {
        const { x, y, w: bw, h: bh } = s.box
        r.setViewport(x, h - y - bh, bw, bh); r.setScissor(x, h - y - bh, bw, bh); r.setScissorTest(true)
        a.scene.remove(floor, kolam.group)
        a.frame(bw, bh)
        r.render(a.scene, a.camera)
        return true
      }
      r.setViewport(0, 0, w, h)
      const az = (s.az ?? 0) * RAD, el = (s.el ?? 12) * RAD, tall = s.tall ?? 2.9, dist = tall / 2 / Math.tan(12 * RAD)
      cam.aspect = w / h
      cam.position.set(dist * Math.cos(el) * Math.cos(az), dist * Math.sin(el), dist * Math.cos(el) * Math.sin(az))
      cam.up.set(0, 1, 0)
      cam.lookAt(0, 0, 0)
      // Slide the picture so that the feet land where they were asked to, without tilting the person.
      cam.setViewOffset(w, h, (0.5 - (s.x ?? 0.5)) * w, (0.5 - (s.feet ?? 0.84)) * h, w, h)
      cam.updateProjectionMatrix()
      if (s.floor) {
        const back = 2.3 + 60 * Math.max(0, (el / RAD - 16) / 40) ** 2
        ;(floor.material as MeshBasicMaterial).color.set(s.floor)
        floor.scale.set(90, back + 30, 1)
        floor.rotation.set(-Math.PI / 2, Math.PI / 2 - az, 0)
        const mid = (30 - back) / 2
        floor.position.set(Math.cos(az) * mid, -0.004, Math.sin(az) * mid)
        a.scene.add(floor)
      } else a.scene.remove(floor)
      if (s.kolam) { kolam.draw(s.kolam); a.scene.add(kolam.group) } else a.scene.remove(kolam.group)
      r.render(a.scene, cam)
      return true
    },
    /** Where a joint is on the page. */
    where(joint: string) {
      const i = last?.person.find(joint) ?? -1
      if (i < 0) return null
      last!.person.bones[i]!.getWorldPosition(spot).project(cam)
      return { x: ((spot.x + 1) / 2) * w, y: ((1 - spot.y) / 2) * h }
    },
    clear() { canvas.style.opacity = '0' },
  }
}
export type Stage = Awaited<ReturnType<typeof makeStage>>
