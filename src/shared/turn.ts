// How far somebody is turned away from the camera, from MediaPipe's points in metres. It never judges form.

/**
 * One of MediaPipe's 33 world points: metres from the middle of the hips. x runs to the right of the picture,
 * y down, z away from the camera. The person's own left is at the right of the picture when they face it.
 */
export interface World { x: number; y: number; z: number; visibility: number }

const SEEN = 0.5
/** Shorter than this, in metres, the two sides have fallen onto each other and the line between them says nothing. */
const SHORTEST = { shoulders: 0.15, hips: 0.08 }
/** The most that shoulders and hips may disagree, in degrees. A body can twist, but more is usually a mistake. */
const APART = 40
/** A body leaning further than this from upright is lying down, unless the hips are well above the feet. */
const LEANS = 55
const HIPS_UP = 0.3

const deg = (r: number) => (r * 180) / Math.PI

/** Which way the line from the right side to the left side points, seen from above. null when it is short or steep. */
function line(left: World, right: World, shortest: number): { x: number; z: number } | null {
  const x = left.x - right.x, y = left.y - right.y, z = left.z - right.z
  const flat = Math.hypot(x, z)
  // On their side, one shoulder is above the other.
  return flat >= shortest && Math.abs(y) < flat ? { x: x / flat, z: z / flat } : null
}

function lying(p: readonly World[]): boolean {
  const shoulder = { x: p[11]!.x + p[12]!.x, y: p[11]!.y + p[12]!.y, z: p[11]!.z + p[12]!.z }
  const hip = { x: p[23]!.x + p[24]!.x, y: p[23]!.y + p[24]!.y, z: p[23]!.z + p[24]!.z }
  const lean = deg(Math.atan2(Math.hypot(shoulder.x - hip.x, shoulder.z - hip.z), hip.y - shoulder.y))
  if (lean <= LEANS) return false
  // Bent forward looks the same from the hips up. The feet tell the two apart.
  const feet = [p[27]!, p[28]!].filter((a) => a.visibility >= SEEN)
  return !feet.length || Math.max(...feet.map((a) => a.y)) - hip.y / 2 < HIPS_UP
}

/**
 * 0 is facing the camera, 90 is side-on, 180 is the back. null when it is not sure.
 * Turning left and turning right give the same number. Leaning forward does not change it: the lines across
 * the shoulders and the hips stay level. It is a rough number, only good for asking somebody to turn.
 */
export function turned(world: readonly World[] | null): number | null {
  if (!world || world.length < 29) return null
  if ([11, 12, 23, 24].some((i) => !(world[i]!.visibility >= SEEN))) return null
  const a = line(world[11]!, world[12]!, SHORTEST.shoulders), b = line(world[23]!, world[24]!, SHORTEST.hips)
  if (!a || !b || lying(world)) return null
  if (deg(Math.acos(Math.min(1, Math.max(-1, a.x * b.x + a.z * b.z)))) > APART) return null
  // Facing the camera, the line points along x. Side-on it points along z, one way or the other.
  return deg(Math.atan2(Math.abs(a.z + b.z), a.x + b.x))
}
