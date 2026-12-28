import type { Object3D } from 'three'
import type { Person } from '../web/person.ts'

const rests = new WeakMap<Object3D, number>()
/**
 * An easy walk. `phase` counts whole strides (two steps each), and `much` runs from 0 (standing) to 1. Call it after the movement has been posed.
 * On the ground a foot moves straight back; in the air it swings forwards with the knee bent.
 */
export function walk(person: Person, body: Object3D, phase: number, much: number) {
  if (!rests.has(body)) rests.set(body, body.position.y)
  const rest = rests.get(body)!
  if (much < 0.005) { body.position.y = rest; return }
  const len = (a: string, b: string) => person.between(a, b).length()
  const THIGH = len('upperleg01.R', 'lowerleg01.R'), SHANK = len('lowerleg01.R', 'foot.R'), L = THIGH + SHANK
  const drop = 0.022 * much + 0.012 * much * Math.cos(phase * 4 * Math.PI)
  body.position.y = rest - drop
  for (const [s, off, z] of [['L', 0, -1], ['R', 0.5, 1]] as const) {
    const u = (((phase + off) % 1) + 1) % 1, ground = u < 0.58, v = ground ? u / 0.58 : (u - 0.58) / 0.42
    const glide = v * v * (3 - 2 * v), x = 0.25 * much * (ground ? 1 - 2 * v : -1 + 2 * glide), lift = ground ? 0 : 0.11 * much * Math.sin(Math.PI * v) ** 1.2
    // The heel lands first and leaves first.
    const pitch = much * (ground ? (v < 0.15 ? 0.28 * (1 - v / 0.15) : v > 0.72 ? -0.5 * ((v - 0.72) / 0.28) : 0) : -0.5 * (1 - glide) + 0.28 * glide)
    const y = -(L - 0.004 - drop) + lift + 0.05 * much * Math.max(0, -pitch), d = Math.min(Math.hypot(x, y), L - 0.002)
    const thigh = Math.atan2(y, x) + Math.acos((THIGH ** 2 + d ** 2 - SHANK ** 2) / (2 * THIGH * d)), shank = Math.atan2(y - THIGH * Math.sin(thigh), x - THIGH * Math.cos(thigh))
    person.aim(`upperleg01.${s}`, `lowerleg01.${s}`, Math.cos(thigh), Math.sin(thigh), z * 0.03)
    person.aim(`lowerleg01.${s}`, `foot.${s}`, Math.cos(shank), Math.sin(shank), z * 0.03)
    person.level(`foot.${s}`, pitch)
    // Each arm goes with the other leg.
    const swing = -0.42 * much * Math.cos(2 * Math.PI * (u - 0.02))
    person.aim(`upperarm01.${s}`, `lowerarm01.${s}`, swing, -1, z * 0.16)
    person.aim(`lowerarm01.${s}`, `wrist.${s}`, swing + 0.3 * much, -1, z * 0.08)
  }
}
