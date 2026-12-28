import { readFileSync } from 'node:fs'
import { Box3, BoxGeometry, ExtrudeGeometry, Mesh, Triangle, Vector3, type SkinnedMesh } from 'three'
import { describe, expect, it } from 'vitest'
import { MOVE_WORDS, type MoveId } from '../src/shared/moves.ts'
import { build } from '../src/web/figure.ts'
import { readPerson } from '../src/web/person.ts'

// No part of the body may pass through another part, the mat, the floor, a chair or a wall.
// Skin that folds at a joint, such as the thigh against the belly, is left out: it presses together in real people too.
const file = (w: string) => { const b = readFileSync(`public/${w}.glb`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer }
Object.assign(globalThis, { self: globalThis })
const grp = (name: string) => { let n = name.replace('Bip01_', ''); const s = n[0] === 'L' ? 'L' : 'R'
  if (/UpperArm/.test(n)) return s + 'up'; if (/Forearm/.test(n)) return s + 'fore'; if (/Hand|Finger/.test(n)) return s + 'hand'
  if (/Thigh/.test(n)) return s + 'thigh'; if (/Calf/.test(n)) return s + 'calf'; if (/Foot|Toe/.test(n)) return s + 'foot'
  if (/Tail/.test(n)) return 'tail'; if (/Neck/.test(n)) return 'neck'; if (/Head|Eye|Jaw|Tongue|Lip|Brow|Cheek|Nose|Mouth/i.test(n)) return 'head'; return 'torso' }
const O = (s: string) => (s === 'L' ? 'R' : 'L')
// point group -> surfaces it must not be inside. Joined neighbours are left out, since skin folds there.
const against = (g: string): string[] => { const s = g[0]!, o = O(s), leg = (x: string) => [x + 'thigh', x + 'calf', x + 'foot']
  if (g === 'head') return ['torso', ...leg('L'), ...leg('R'), 'Lup', 'Rup']
  if (g.endsWith('hand')) return ['torso', 'neck', 'head', s + 'up', o + 'up', o + 'fore', o + 'hand', ...leg('L'), ...leg('R')]
  if (g.endsWith('fore')) return ['torso', 'neck', 'head', o + 'up', o + 'fore', ...leg('L'), ...leg('R')]
  if (g.endsWith('up')) return ['head', ...leg('L'), ...leg('R')]
  if (g.endsWith('thigh')) return leg(o)
  if (g.endsWith('calf')) return ['torso', ...leg(o)]
  if (g.endsWith('foot')) return ['torso', s + 'thigh', ...leg(o)]
  return [] }

const A = new Vector3(), B = new Vector3(), C = new Vector3(), X = new Vector3()
/** How many times the surface wraps round the point: about 1 inside and 0 outside, even where the surface has open ends. */
const winding = (p: Vector3, l: Triangle[]) => {
  let w = 0
  for (const t of l) { A.copy(t.a).sub(p); B.copy(t.b).sub(p); C.copy(t.c).sub(p); const a = A.length(), b = B.length(), c = C.length(); w += 2 * Math.atan2(A.dot(X.copy(B).cross(C)), a * b * c + A.dot(B) * c + B.dot(C) * a + C.dot(A) * b) }
  return w / (4 * Math.PI)
}
const CELL = 0.05, MOST = 0.035 // cloth and flesh give this much

describe.each(['man', 'woman'])('the parts of the %s stay apart', (who) => {
  it.each(Object.keys(MOVE_WORDS) as MoveId[])('%s', async (id) => {
    const { scene, pose, person } = build(await readPerson(file(who)), { id, side: 'right' })
    const hair = (m: SkinnedMesh) => /opacity|lash|hair/i.test((m.material as { name: string }).name)
    const info = person.meshes.filter((m) => !hair(m)).map((m) => {
      const { position, skinIndex, skinWeight } = m.geometry.attributes, ix = m.geometry.index!
      const bone = Array.from({ length: position!.count }, (_, v) => { let b = 0; for (let j = 1; j < 4; j++) if (skinWeight!.getComponent(v, j) > skinWeight!.getComponent(v, b)) b = j; return m.skeleton.bones[skinIndex!.getComponent(v, b)]! })
      return { m, bone, g: bone.map((b) => grp(b.name)), ix }
    })
    const boxes: Mesh[] = []
    let mat = 0
    scene.traverse((o) => { if (!(o instanceof Mesh)) return; if (o.geometry instanceof BoxGeometry) boxes.push(o); if (o.geometry instanceof ExtrudeGeometry) { o.updateMatrixWorld(true); mat = new Box3().setFromObject(o).max.y } })
    const bad: Record<string, string> = {}
    for (const k of [0, 0.5, 0.85, 1]) {
      pose(k)
      scene.updateMatrixWorld(true)
      const grid = new Map<string, { t: Triangle; g: string; n: Vector3 }[]>(), whole = new Map<string, Triangle[]>(), pts: { p: Vector3; g: string; joint: boolean }[] = []
      for (const { m, bone, g, ix } of info) {
        const P = g.map((_, v) => m.localToWorld(m.getVertexPosition(v, new Vector3())))
        P.forEach((p, v) => pts.push({ p, g: g[v]!, joint: /up$|thigh$/.test(g[v]!) && p.distanceTo(bone[v]!.getWorldPosition(new Vector3())) < 0.2 }))
        for (let i = 0; i < ix.count; i += 3) {
          const [a, b, c] = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)], t = new Triangle(P[a]!, P[b]!, P[c]!), e = { t, g: g[a]!, n: t.getNormal(new Vector3()) }
          if (!whole.has(e.g)) whole.set(e.g, [])
          whole.get(e.g)!.push(t)
          const { min, max } = new Box3().setFromPoints([t.a, t.b, t.c])
          for (let x = Math.floor(min.x / CELL); x <= max.x / CELL; x++) for (let y = Math.floor(min.y / CELL); y <= max.y / CELL; y++) for (let z = Math.floor(min.z / CELL); z <= max.z / CELL; z++) { const at = `${x},${y},${z}`; if (!grid.has(at)) grid.set(at, []); grid.get(at)!.push(e) }
        }
      }
      const q = new Vector3(), l = new Vector3()
      for (const { p, g, joint } of pts) {
        if (mat - p.y > 0.04 && g !== 'tail') bad[`${g} in the floor`] = `${k}`
        for (const o of boxes) { const { width, height, depth } = (o.geometry as BoxGeometry).parameters; o.worldToLocal(l.copy(p)); if (Math.min(width / 2 - Math.abs(l.x), height / 2 - Math.abs(l.y), depth / 2 - Math.abs(l.z)) > 0.017) bad[`${g} in the furniture`] = `${k}` }
        const others = joint ? [] : against(g)
        if (!others.length) continue
        const near = new Map<string, [number, number]>()
        for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (const e of grid.get(`${Math.floor(p.x / CELL) + x},${Math.floor(p.y / CELL) + y},${Math.floor(p.z / CELL) + z}`) ?? []) {
          if (!others.includes(e.g)) continue
          e.t.closestPointToPoint(p, q)
          const d = p.distanceTo(q), s = l.copy(p).sub(q).dot(e.n), was = near.get(e.g)
          if (!was || d < was[0] - 1e-6 || (d < was[0] + 1e-6 && Math.abs(s) > Math.abs(was[1]))) near.set(e.g, [d, s])
        }
        for (const [to, [d, s]] of near) if (d > MOST && d < 0.08 && s < -0.5 * d && winding(p, whole.get(to)!) > 0.5) bad[`${g} in ${to}`] = `${(d * 1000).toFixed(0)} mm at ${k}`
      }
    }
    expect(bad).toEqual({})
  }, 40000)
})
