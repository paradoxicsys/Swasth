import { readFileSync } from 'node:fs'
import { Triangle, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { MOVE_WORDS, type MoveId } from '../src/shared/moves.ts'
import { build } from '../src/web/figure.ts'
import { readPerson } from '../src/web/person.ts'

// The other figure tests measure joints. This one measures skin: no hand or forearm may sink into the body.
const file = (who: string) => { const b = readFileSync(`public/${who}.glb`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer }
Object.assign(globalThis, { self: globalThis }) // the loader expects a browser

/** The deepest that each part of the arms is inside the body, in metres. */
function depth(person: ReturnType<typeof build>['person']) {
  const arm: { p: Vector3; part: string }[] = [], tris: Vector3[][] = []
  for (const m of person.meshes) {
    const { position, skinIndex, skinWeight } = m.geometry.attributes, ix = m.geometry.index!
    const part: string[] = [], pts: Vector3[] = []
    for (let v = 0; v < position!.count; v++) {
      let best = 0; for (let j = 1; j < 4; j++) if (skinWeight!.getComponent(v, j) > skinWeight!.getComponent(v, best)) best = j
      part.push(m.skeleton.bones[skinIndex!.getComponent(v, best)]!.name)
      pts.push(m.localToWorld(m.getVertexPosition(v, new Vector3())))
    }
    const isArm = (n: string) => /Forearm|Hand|Finger|UpperArm|Clavicle/.test(n)
    part.forEach((n, v) => { if (/Forearm|Hand|Finger/.test(n)) arm.push({ p: pts[v]!, part: n }) })
    for (let i = 0; i < ix.count; i += 3) { const t = [0, 1, 2].map((j) => ix.getX(i + j)); if (!t.some((v) => isArm(part[v]!)) && !/Head|Eye|Jaw|Tongue/.test(part[t[0]!]!)) tris.push(t.map((v) => pts[v]!)) }
  }
  const worst: Record<string, number> = {}
  const T = tris.map(([a, b2, d]) => { const t = new Triangle(a!, b2!, d!); const m = t.getMidpoint(new Vector3()); return { t, m, r: Math.max(m.distanceTo(a!), m.distanceTo(b2!), m.distanceTo(d!)), n: t.getNormal(new Vector3()) } })
  const q = new Vector3(), bestP = new Vector3()
  for (const { p, part } of arm) {
    let d = 0.1, s = 0
    for (const t of T) { if (p.distanceTo(t.m) - t.r > d) continue; t.t.closestPointToPoint(p, q); const e = p.distanceTo(q); if (e < d - 1e-6 || (e < d + 1e-6 && Math.abs(bestP.copy(p).sub(q).dot(t.n)) > Math.abs(s))) { d = Math.min(d, e); s = bestP.copy(p).sub(q).dot(t.n) } }
    // Behind a surface, not just past the open edge of a sleeve or an armhole.
    if (s < -0.7 * d) { const key = part.replace('Bip01_', '').replace(/Finger.*/, 'Finger'); worst[key] = Math.max(worst[key] ?? 0, d) }
  }
  return worst
}

describe.each(['man', 'woman'])('the hands of the %s', (who) => {
  it.each(Object.keys(MOVE_WORDS) as MoveId[])('stay outside the body: %s', async (id) => {
    const { scene, pose, person } = build(await readPerson(file(who)), { id, side: 'right' })
    // A hand may press into cloth a little, and a little more for the moment in which it closes.
    for (const [k, most] of [[0, 0.02], [0.5, 0.02], [0.8, 0.02], [0.95, 0.035], [1, 0.02]] as const) {
      pose(k)
      scene.updateMatrixWorld(true)
      for (const [part, d] of Object.entries(depth(person))) expect(d, `${part} at ${k}`).toBeLessThan(most)
    }
  }, 60000) // time only: the newer people have three times the points
})
