import { Quaternion, Vector3, type Object3D } from 'three'
import type { Person } from '../web/person.ts'

/** How far a stiff shoulder lets the arm go, where 1 is out at shoulder height. */
export const STIFF = 0.42

/**
 * A man with a sore right shoulder: a little bent, looking down at it, with his left hand resting on it.
 * `much` runs from 0 (standing as usual) to 1. Call it after the movement has been posed.
 */
export function stiffen(person: Person, body: Object3D, much: number) {
  person.bend('spine01', -0.09 * much)
  person.bend('spine02', -0.11 * much)
  person.bend('head', -0.2 * much)
  if (much < 0.001) return
  const at = (name: string) => { body.updateMatrixWorld(true); return body.worldToLocal(person.bones[person.find(name)]!.getWorldPosition(new Vector3())) }
  const from = at('upperarm01.L'), sore = at('upperarm01.R'), hanging = at('wrist.L')
  const upper = person.between('upperarm01.L', 'lowerarm01.L').length(), fore = person.between('lowerarm01.L', 'wrist.L').length()
  // The wrist stops short of the shoulder, in front of the chest, and the fingers lie over it. It comes up in a curve, clear of the belly.
  const wrist = hanging.clone().lerp(sore.add(new Vector3(0.115, -0.05, -0.115)), much)
  wrist.x += 0.2 * Math.sin(Math.PI * much)
  const line = wrist.clone().sub(from), d = Math.min(line.length(), upper + fore - 0.004)
  line.normalize()
  const along = (upper ** 2 + d ** 2 - fore ** 2) / (2 * d), out = new Vector3(0.45, -1, -0.35)
  const elbow = line.clone().multiplyScalar(along).addScaledVector(out.addScaledVector(line, -out.dot(line)).normalize(), Math.sqrt(Math.max(0, upper ** 2 - along ** 2)))
  person.aim('upperarm01.L', 'lowerarm01.L', elbow.x, elbow.y, elbow.z)
  const rest = line.multiplyScalar(d).sub(elbow)
  person.aim('lowerarm01.L', 'wrist.L', rest.x, rest.y, rest.z, 1.2 * (1 - much) + 0.5 * much)
  const hand = person.bones[person.find('wrist.L')]!, before = hand.quaternion.clone()
  person.palm('L', new Vector3(-0.3, 0.32, 1), new Vector3(-1, -0.45, -0.1))
  hand.quaternion.copy(new Quaternion().slerpQuaternions(before, hand.quaternion, Math.min(1, much * 1.4)))
  person.curl('L', 0.28 * much)
}
