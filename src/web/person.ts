import { Bone, BufferAttribute, BufferGeometry, Group, MeshStandardMaterial, Quaternion, Skeleton, SkinnedMesh, Vector3 } from 'three'

// The clothed person, made by scripts/build-person.py. Faces +x, so the right side is +z.

interface Header {
  scale: number; ground: number
  bones: { name: string; parent: number; at: [number, number, number] }[]
  parts: { name: string; vertices: number; indices: number }[]
}
type Side = 'L' | 'R'
export type Who = 'man' | 'woman'
const METRES = 0.1 // the file is in decimetres
const LOOKS: Record<string, [colour: string, roughness: number]> = {
  skin: ['#ab7450', 0.62], hair: ['#17110f', 0.62], brow: ['#1a1210', 0.8], eye: ['#f3efe9', 0.3], iris: ['#1d120d', 0.2],
  shirt: ['#f6f7f8', 0.85], hips: ['#4a5563', 0.8], leg: ['#4a5563', 0.8], shoe: ['#fbfbfb', 0.6], sole: ['#2b333d', 0.8],
}
const WORKING = '#2f56ea'

const files: Partial<Record<Who, Promise<ArrayBuffer>>> = {}
export function loadPerson(who: Who): Promise<ArrayBuffer> {
  return (files[who] ??= fetch(`/${who}.bin`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('no person')))).catch((e) => { delete files[who]; throw e }))
}

export function makePerson(data: ArrayBuffer, working: Side[]) {
  const size = new DataView(data).getUint32(0, true)
  const info = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, size))) as Header
  const place = ([x, y, z]: number[]) => new Vector3(z! * METRES, y! * METRES, -x! * METRES)

  // Every bone rests unrotated, so a pose is simply a direction in the world.
  const rest = info.bones.map((b) => place(b.at))
  const bones = info.bones.map((b) => Object.assign(new Bone(), { name: b.name }))
  const root = new Group()
  info.bones.forEach((b, i) => {
    bones[i]!.position.copy(rest[i]!)
    if (b.parent < 0) root.add(bones[i]!)
    else { bones[i]!.position.sub(rest[b.parent]!); bones[b.parent]!.add(bones[i]!) }
  })
  root.updateMatrixWorld(true)
  const skeleton = new Skeleton(bones)

  let at = 4 + size
  const take = (n: number) => { const from = at; at += n; return from }
  for (const p of info.parts) {
    const n = p.vertices
    const raw = new Int16Array(data, take(n * 6), n * 3)
    const index = new Uint16Array(data, take(p.indices * 2), p.indices)
    const rawNormal = new Int8Array(data, take(n * 3), n * 3)
    const skin = new Uint8Array(data, take(n * 4), n * 4)
    const weight = new Uint8Array(data, take(n * 4), n * 4)
    at += -at & 3
    const position = new Float32Array(n * 3), normal = new Float32Array(n * 3)
    const k = METRES / info.scale
    for (let i = 0; i < n * 3; i += 3) {
      position[i] = raw[i + 2]! * k; position[i + 1] = raw[i + 1]! * k; position[i + 2] = -raw[i]! * k
      normal[i] = rawNormal[i + 2]! / 127; normal[i + 1] = rawNormal[i + 1]! / 127; normal[i + 2] = -rawNormal[i]! / 127
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(position, 3))
    g.setAttribute('normal', new BufferAttribute(normal, 3))
    g.setAttribute('skinIndex', new BufferAttribute(skin, 4))
    g.setAttribute('skinWeight', new BufferAttribute(weight, 4, true))
    g.setIndex(new BufferAttribute(index, 1))
    const side = p.name.startsWith('leg') ? (p.name.at(-1) as Side) : null
    const [color, roughness] = LOOKS[side ? 'leg' : p.name]!
    const mesh = new SkinnedMesh(g, new MeshStandardMaterial({ color: side && working.includes(side) ? WORKING : color, roughness }))
    mesh.castShadow = mesh.receiveShadow = true
    mesh.frustumCulled = false
    mesh.bind(skeleton, root.matrixWorld)
    root.add(mesh)
  }

  const find = (name: string) => info.bones.findIndex((b) => b.name === name)
  const between = (a: string, b: string) => rest[find(b)]!.clone().sub(rest[find(a)]!)
  const world = new Quaternion(), turn = new Quaternion(), from = new Vector3(), to = new Vector3()
  /** The bone's rotation in the person's own space, from its parents. */
  const parentTurn = (i: number, out: Quaternion) => {
    out.identity()
    for (let p = info.bones[i]!.parent; p >= 0; p = info.bones[p]!.parent) out.premultiply(bones[p]!.quaternion)
    return out
  }
  return {
    root, bones, find, between, ground: info.ground * METRES,
    at: (name: string) => rest[find(name)]!,
    /** Points the bone, as it lies between two joints, along (x, y, z). Set parents first.
     *  A bone with no joint after it, such as the hand, can borrow another bone's line with `along`. */
    aim(name: string, next: string, x: number, y: number, z: number, twist = 0, along = name) {
      const i = find(name)
      parentTurn(i, world)
      from.copy(between(along, next)).normalize().applyQuaternion(world)
      to.set(x, y, z).normalize()
      turn.setFromUnitVectors(from, to)
      if (twist) turn.premultiply(new Quaternion().setFromAxisAngle(to, twist))
      bones[i]!.quaternion.copy(world).invert().multiply(turn).multiply(world)
    },
    /** Turns the bone to a fixed angle in the side view, whatever its parents do. */
    level(name: string, angle: number) {
      const i = find(name)
      parentTurn(i, world)
      bones[i]!.quaternion.copy(world).invert().multiply(turn.setFromAxisAngle(to.set(0, 0, 1), angle))
    },
    bend(name: string, x: number, y: number, z: number) { bones[find(name)]!.rotation.set(x, y, z) },
  }
}
export type Person = ReturnType<typeof makePerson>
