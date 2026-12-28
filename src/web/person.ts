import { Skeleton, Bone, BufferAttribute, Group, Matrix4, MeshStandardMaterial, Quaternion, SkinnedMesh, Vector3 } from 'three'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

// The two people are from Microsoft Rocketbox (MIT, see public/LICENSE-ROCKETBOX.md). Facing +x, so the right side is +z.

export type Who = 'man' | 'woman' | 'father'

const files: Partial<Record<Who, Promise<ArrayBuffer>>> = {}
export async function loadPerson(who: Who): Promise<Group> {
  const data = await (files[who] ??= fetch(`/${who}.glb`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('no person')))).catch((e) => { delete files[who]; throw e }))
  return readPerson(data)
}
export async function readPerson(data: ArrayBuffer): Promise<Group> {
  return (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data, '')).scene
}

/** The joint names used by the movements, and what this skeleton calls them. */
const NAMES: Record<string, string> = { spine01: 'Spine1', spine02: 'Spine2', neck01: 'Neck', head: 'Head' }
for (const s of ['L', 'R']) Object.assign(NAMES, {
  [`upperleg01.${s}`]: `${s}_Thigh`, [`lowerleg01.${s}`]: `${s}_Calf`, [`foot.${s}`]: `${s}_Foot`, [`toe1-1.${s}`]: `${s}_Toe0`,
  [`clavicle.${s}`]: `${s}_Clavicle`, [`upperarm01.${s}`]: `${s}_UpperArm`, [`lowerarm01.${s}`]: `${s}_Forearm`, [`wrist.${s}`]: `${s}_Hand`,
})

/** A warmer skin tone and darker hair, and a colour on the working leg. The man's blue top becomes plain grey, as blue is that colour. */
function dress(material: MeshStandardMaterial) {
  // The father's colours are already right in his own pictures, so he only gets the highlight.
  if (material.name.startsWith('father_')) return light(material)
  const blueTop = material.name === 'm026_body', head = material.name.endsWith('_head')
  material.customProgramCacheKey = () => `dress-${blueTop}-${head}`
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 busy; varying vec2 vBusy;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBusy = busy;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vBusy;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float warm = smoothstep(1.15, 1.5, diffuseColor.r / max(diffuseColor.b, 0.002)) * step(diffuseColor.b, diffuseColor.g * 1.05);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.5, 0.36, 0.265), warm);
        float dark = 1.0 - smoothstep(0.02, 0.075, dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.33))) * vec3(0.5, 0.42, 0.38), dark * step(diffuseColor.b, diffuseColor.r * 1.1) * (1.0 - smoothstep(0.0, 0.3, vBusy.y)));
        // One even grey: the folds still show, because they come from the light and not from this colour.
        float top = ${blueTop ? 'smoothstep(1.2, 1.6, diffuseColor.b / max(diffuseColor.r, 0.002))' : '0.0'};
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.174, 0.18), top);
        // Pale shorts become charcoal, so that the coloured leg stands out against them.
        float high = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), low = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
        // Bare legs get dark sports tights, or the working leg would hardly differ from the other.
        float tights = warm * smoothstep(0.45, 0.6, vBusy.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.032, 0.036, 0.044) * (0.6 + 1.6 * high), tights);
        warm *= 1.0 - tights;
        float cloth = (1.0 - warm) * (1.0 - top) * smoothstep(0.4, 0.7, vBusy.y) * (1.0 - smoothstep(0.35, 0.6, (high - low) / max(high, 0.002)));
        diffuseColor.rgb *= mix(1.0, mix(1.0, 0.11, smoothstep(0.12, 0.4, high)), cloth);
        float light = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.016, 0.392, 1.0) * (0.35 + 1.1 * sqrt(light)), smoothstep(0.35, 0.9, vBusy.x) * 0.78${head ? ' * (1.0 - dark)' : ''});`)
  }
}

/** Only the colour on the working part, for a person whose skin and clothes are already as they should be. */
function light(material: MeshStandardMaterial) {
  // Hair is thin strips, which would catch too much of the room's shine.
  if (material.name.startsWith('father_hair')) { material.roughness = 1; material.envMapIntensity = 0.35 }
  material.customProgramCacheKey = () => 'light'
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 busy; varying vec2 vBusy;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBusy = busy;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vBusy;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float light = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.016, 0.392, 1.0) * (0.35 + 1.1 * sqrt(light)), smoothstep(0.35, 0.9, vBusy.x) * 0.78);`)
  }
}

const ramp = (from: number, to: number, x: number) => Math.min(1, Math.max(0, (x - from) / (to - from)))
/**
 * How much a point belongs to the neck, from the collar up to the jaw and hairline. The neck bone moves too little
 * skin to show this. `x`, `y` and `z` are metres forward, up and sideways from the base of the neck; it fits both people.
 */
const onNeck = (x: number, y: number, z: number) => {
  const jaw = 0.056 - 0.375 * x, collar = -0.014 - 0.25 * x + 4 * z * z
  return ramp(jaw + 0.008, jaw - 0.008, y) * ramp(collar - 0.01, collar + 0.01, y) * ramp(0.095, 0.07, Math.abs(z)) * ramp(-0.085, -0.07, x)
}

const TAIL = 'Bip01_Tail'
/** Her ponytail is fixed to the head in the file, so it stood up or went through her back when she bent. This gives it a bone of its own. */
function loosen(model: Group) {
  const meshes: SkinnedMesh[] = []
  model.traverse((o) => { if (o instanceof SkinnedMesh) meshes.push(o) })
  if (!meshes.some((m) => (m.material as MeshStandardMaterial).name === 'f013_opacity') || model.getObjectByName(TAIL)) return
  const head = model.getObjectByName('Bip01_Head') as Bone, base = head.getWorldPosition(new Vector3())
  const tail = new Bone()
  tail.name = TAIL
  head.add(tail)
  tail.position.copy(head.worldToLocal(base.clone().add(new Vector3(-0.1, -0.015, 0))))
  tail.updateMatrixWorld(true)
  for (const m of meshes) {
    const i = m.skeleton.bones.indexOf(head)
    if (i < 0) continue
    const rest = head.matrixWorld.clone().multiply(m.skeleton.boneInverses[i]!), own = m.skeleton.bones.length
    m.bind(new Skeleton([...m.skeleton.bones, tail], [...m.skeleton.boneInverses, tail.matrixWorld.clone().invert().multiply(rest)]), m.bindMatrix)
    const { position, skinIndex, skinWeight } = m.geometry.attributes, p = new Vector3(), toRoom = rest.clone().multiply(m.bindMatrix)
    for (let v = 0; v < position!.count; v++) {
      p.fromBufferAttribute(position!, v).applyMatrix4(toRoom).sub(base)
      if (p.x > -0.075 || p.y < -0.32) continue
      const j = [0, 1, 2, 3].reduce((a, b) => (skinWeight!.getComponent(v, b) > skinWeight!.getComponent(v, a) ? b : a))
      if (skinIndex!.getComponent(v, j) !== i) continue
      const w = ramp(-0.01, -0.045, p.y) * ramp(-0.075, -0.09, p.x)
      if (w > 0) { skinIndex!.setXYZW(v, own, i, 0, 0); skinWeight!.setXYZW(v, w, 1 - w, 0, 0) }
    }
  }
}

/**
 * A second joint inside each shoulder, that always turns half as far as the arm. With only one joint the skin over a
 * raised arm folds inwards, and the shoulder looks as if it drops.
 */
function softShoulders(model: Group, meshes: SkinnedMesh[]) {
  const made: Bone[] = []
  for (const s of ['L', 'R']) {
    const arm = model.getObjectByName(`Bip01_${s}_UpperArm`) as Bone, half = new Bone()
    half.name = `Bip01_${s}_Shoulder`
    arm.parent!.add(half)
    half.position.copy(arm.position)
    half.quaternion.copy(arm.quaternion)
    half.updateMatrixWorld(true)
    made.push(half)
    for (const m of meshes) {
      const i = m.skeleton.bones.indexOf(arm)
      if (i < 0) continue
      const rest = arm.matrixWorld.clone().multiply(m.skeleton.boneInverses[i]!), own = m.skeleton.bones.length
      const below = new Set(m.skeleton.bones.flatMap((b, n) => (/Forearm|Hand|Finger/.test(b.name) ? [n] : [])))
      m.bind(new Skeleton([...m.skeleton.bones, half], [...m.skeleton.boneInverses, half.matrixWorld.clone().invert().multiply(rest)]), m.bindMatrix)
      const { skinIndex, skinWeight } = m.geometry.attributes
      for (let v = 0; v < skinIndex!.count; v++) {
        const parts = [0, 1, 2, 3].map((j) => [skinIndex!.getComponent(v, j), skinWeight!.getComponent(v, j)] as [number, number]).filter((p) => p[1] > 0)
        const ours = parts.find((p) => p[0] === i)
        if (!ours || parts.some((p) => below.has(p[0]))) continue
        const rest_ = parts.reduce((t, p) => t + p[1], 0) - ours[1], take = Math.min(ours[1], rest_)
        if (take < 0.01) continue
        for (const p of parts) p[1] -= p === ours ? take : (take * p[1]) / rest_
        const next = [...parts, [own, 2 * take] as [number, number]].sort((a, b) => b[1] - a[1]).slice(0, 4), all = next.reduce((t, p) => t + p[1], 0)
        for (let j = 0; j < 4; j++) { skinIndex!.setComponent(v, j, next[j]?.[0] ?? 0); skinWeight!.setComponent(v, j, (next[j]?.[1] ?? 0) / all) }
      }
    }
  }
  return made
}

/** `working` names the bones whose part of the body is coloured. */
export function makePerson(model: Group, working: string[]) {
  const root = new Group(), turned = new Group()
  turned.rotation.y = Math.PI / 2
  turned.add(model)
  root.add(turned)
  root.updateMatrixWorld(true)

  loosen(model)
  const bones: Bone[] = [], meshes: SkinnedMesh[] = []
  model.traverse((o) => { if (o instanceof Bone) bones.push(o); if (o instanceof SkinnedMesh) meshes.push(o) })
  const index = new Map(bones.map((b, i) => [b.name.replace('Bip01_', ''), i]))
  const find = (name: string) => index.get(NAMES[name] ?? name) ?? -1
  const rest = bones.map((b) => b.getWorldPosition(new Vector3())), restTurn = bones.map((b) => b.getWorldQuaternion(new Quaternion()))

  // Where the skin is before anything moves. Skin follows its bones, so the mesh's own place does not say it.
  const atRest = new Map(meshes.map((m) => [m, m.skeleton.bones[0]!.matrixWorld.clone().multiply(m.skeleton.boneInverses[0]!).multiply(m.bindMatrix)]))
  for (const mesh of meshes) {
    const boneSet = (names: string[]) => new Set(names.map((n) => mesh.skeleton.bones.indexOf(bones[index.get(n)!]!)))
    const legs = [boneSet(working), boneSet(['L_Thigh', 'R_Thigh', 'L_Calf', 'R_Calf', 'Pelvis', 'Spine'])]
    const { skinIndex, skinWeight, position } = mesh.geometry.attributes
    // One point at the back of her waistband is fixed to the pelvis alone and sticks out like a thorn when the hips bend.
    if ((mesh.material as MeshStandardMaterial).name === 'f013_body') {
      const bone = (n: string) => mesh.skeleton.bones.indexOf(bones[index.get(n)!]!)
      skinIndex!.setXYZW(2219, bone('Pelvis'), bone('L_Thigh'), bone('R_Thigh'), 0)
      skinWeight!.setXYZW(2219, 0.5, 0.25, 0.25, 0)
    }
    // How much of each point belongs to the working part, and to either leg or the hips.
    const busy = new Float32Array(position!.count * 2)
    for (let v = 0; v < position!.count; v++) for (let j = 0; j < 4; j++) legs.forEach((set, n) => { if (set.has(skinIndex!.getComponent(v, j))) busy[v * 2 + n]! += skinWeight!.getComponent(v, j) })
    if (working.includes('Neck')) {
      // Not his top, and not her loose hair.
      const bare = !['m026_body', 'f013_opacity'].includes((mesh.material as MeshStandardMaterial).name)
      const p = new Vector3(), base = rest[find('neck01')]!
      for (let v = 0; v < position!.count; v++) {
        p.fromBufferAttribute(position!, v).applyMatrix4(atRest.get(mesh)!).sub(base)
        busy[v * 2] = bare ? onNeck(p.x, p.y, p.z) : 0
      }
    }
    mesh.geometry.setAttribute('busy', new BufferAttribute(busy, 2))
    dress(mesh.material as MeshStandardMaterial)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.frustumCulled = false
  }

  // After the colouring, so that the coloured part stays the same.
  for (const b of softShoulders(model, meshes)) { index.set(b.name.replace('Bip01_', ''), bones.length); bones.push(b); rest.push(b.getWorldPosition(new Vector3())); restTurn.push(b.getWorldQuaternion(new Quaternion())) }

  const between = (a: string, b: string) => rest[find(b)]!.clone().sub(rest[find(a)]!)
  const now = new Quaternion(), parent = new Quaternion(), turn = new Quaternion(), from = new Vector3(), to = new Vector3(), side = new Vector3(0, 0, 1)
  const facing = (o: Bone, out: Quaternion) => {
    out.identity()
    for (let p = o.parent; p && p !== root; p = p.parent) out.premultiply(p.quaternion)
    return out
  }
  /** How far the bone's parent has turned from where it rests. */
  const moved = (i: number, out: Quaternion) => facing(bones[i]!, out).multiply(parent.copy(restTurn[i]!).multiply(restLocal[i]!.clone().invert()).invert())
  const restLocal = bones.map((b) => b.quaternion.clone())
  /** Gives the bone a turn from its rest, in the person's own space. */
  const put = (i: number, delta: Quaternion) => {
    bones[i]!.quaternion.copy(facing(bones[i]!, parent).invert()).multiply(delta).multiply(restTurn[i]!)
    const s = /_([LR])_UpperArm$/.exec(bones[i]!.name)?.[1]
    if (s) { const d = delta.clone(); put(index.get(`${s}_Shoulder`)!, moved(i, new Quaternion()).slerp(d, 0.5)) }
  }

  const shoe: Vector3[] = []
  return {
    root, bones, meshes, find, between, ground: 0,
    at: (name: string) => rest[find(name)]!,
    /** Points the bone, as it lies between two joints, along (x, y, z). Set parents first.
     *  A bone with no joint after it, such as the hand, can borrow another bone's line with `along`. */
    aim(name: string, next: string, x: number, y: number, z: number, twist = 0, along = name) {
      const i = find(name)
      moved(i, now)
      from.copy(between(along, next)).normalize().applyQuaternion(now)
      to.set(x, y, z).normalize()
      turn.setFromUnitVectors(from, to)
      if (twist) turn.premultiply(new Quaternion().setFromAxisAngle(to, twist))
      put(i, turn.multiply(now))
    },
    /** Lifts the collarbone with a rising arm, as a real one does. `up` is how far the arm is from hanging. Before the arm. */
    lift(s: 'L' | 'R', up: number) {
      put(find(`clavicle.${s}`), new Quaternion().setFromAxisAngle(new Vector3(s === 'R' ? -1 : 1, 0, 0), Math.max(0, up - 0.4) * 0.25))
    },
    /** Lays the hand with its fingers and its palm facing the given ways. */
    palm(s: 'L' | 'R', fingers: Vector3, facing: Vector3) {
      const basis = (f: Vector3, p: Vector3) => {
        const x = f.clone().normalize(), z = p.clone().addScaledVector(x, -p.dot(x)).normalize()
        return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, z.clone().cross(x), z))
      }
      const f0 = between(`${s}_Hand`, `${s}_Finger2`), across = between(`${s}_Finger1`, `${s}_Finger4`)
      const p0 = s === 'R' ? f0.clone().cross(across) : across.clone().cross(f0)
      put(find(`wrist.${s}`), basis(fingers, facing).multiply(basis(f0, p0).invert()))
    },
    /** Closes the fingers around something. */
    curl(s: 'L' | 'R', angle: number) {
      const f0 = between(`${s}_Hand`, `${s}_Finger2`), across = between(`${s}_Finger1`, `${s}_Finger4`)
      const p0 = s === 'R' ? f0.clone().cross(across) : across.clone().cross(f0), axis = f0.clone().cross(p0).normalize()
      for (const f of [1, 2, 3, 4]) for (const joint of ['', '1', '2']) {
        const i = find(`${s}_Finger${f}${joint}`)
        if (i < 0) continue
        moved(i, now)
        put(i, now.multiply(turn.setFromAxisAngle(axis, angle)))
      }
    },
    /** How far the skin or cloth is from the middle of the limb, part way (`t`) from one joint to the next, towards `way` at rest. */
    girth(name: string, next: string, t: number, way: Vector3) {
      const a = rest[find(name)]!, line = between(name, next), bone = bones[find(name)]!, p = new Vector3()
      let most = 0
      for (const mesh of meshes) {
        const { position, skinIndex, skinWeight } = mesh.geometry.attributes, own = mesh.skeleton.bones.indexOf(bone)
        for (let v = 0; v < position!.count; v++) {
          let w = 0
          for (let j = 0; j < 4; j++) if (skinIndex!.getComponent(v, j) === own) w += skinWeight!.getComponent(v, j)
          if (w < 0.4) continue
          p.fromBufferAttribute(position as BufferAttribute, v).applyMatrix4(atRest.get(mesh)!).sub(a)
          if (Math.abs(p.dot(line) / line.lengthSq() - t) < 0.12) most = Math.max(most, p.addScaledVector(line, -p.dot(line) / line.lengthSq()).dot(way))
        }
      }
      return most
    },
    /** How far the shoe reaches below the ankle with the foot turned by `pitch` in the side view. */
    sole(pitch: number): number {
      if (shoe.length) return Math.max(...shoe.map((p) => -(p.x * Math.sin(pitch) + p.y * Math.cos(pitch))))
      const a = rest[find('foot.R')]!, own = ['R_Foot', 'R_Toe0'].map((n) => bones[index.get(n)!]!), p = new Vector3()
      for (const mesh of meshes) {
        const { position, skinIndex, skinWeight } = mesh.geometry.attributes
        for (let v = 0; v < position!.count; v++) {
          let w = 0
          for (let j = 0; j < 4; j++) if (own.includes(mesh.skeleton.bones[skinIndex!.getComponent(v, j)]!)) w += skinWeight!.getComponent(v, j)
          if (w > 0.7) shoe.push(p.fromBufferAttribute(position as BufferAttribute, v).applyMatrix4(atRest.get(mesh)!).sub(a).clone())
        }
      }
      return this.sole(pitch)
    },
    /** Lets her ponytail hang along her back. `down` is the room's down in the person's own space. */
    settle(down: Vector3) {
      const i = index.get('Tail')
      if (i === undefined) return
      const turned = (b: number, out: Quaternion) => facing(bones[b]!, out).multiply(bones[b]!.quaternion).multiply(restTurn[b]!.clone().invert())
      const chest = turned(index.get('Spine2')!, new Quaternion()), head = turned(index.get('Head')!, new Quaternion())
      const back = new Vector3(-1, 0, 0).applyQuaternion(chest), way = down.clone().add(new Vector3(0, -0.6, 0).applyQuaternion(chest)), out = way.dot(back)
      // Face down, it falls to one side of the neck.
      if (out < -0.3) way.add(new Vector3(0, 0, 0.9).applyQuaternion(chest))
      way.addScaledVector(back, (out > 0.7 ? 0.05 : out < -0.3 ? 0.12 : Math.min(0.45, Math.max(0.38, out))) - out).normalize()
      const lies = new Vector3(-0.2, -0.98, 0).normalize().applyQuaternion(head)
      put(i, new Quaternion().setFromUnitVectors(lies, way).multiply(head))
    },
    /** How far the skin on these bones reaches from a joint, towards `way` at rest. */
    depth(names: string[], from: string, way: Vector3) {
      const a = rest[find(from)]!, p = new Vector3()
      let most = 0
      for (const mesh of meshes) {
        const { position, skinIndex, skinWeight } = mesh.geometry.attributes, own = names.map((n) => mesh.skeleton.bones.indexOf(bones[index.get(n)!]!))
        for (let v = 0; v < position!.count; v++) {
          let w = 0
          for (let j = 0; j < 4; j++) if (own.includes(skinIndex!.getComponent(v, j))) w += skinWeight!.getComponent(v, j)
          if (w > 0.7) most = Math.max(most, p.fromBufferAttribute(position as BufferAttribute, v).applyMatrix4(atRest.get(mesh)!).sub(a).dot(way))
        }
      }
      return most
    },
    /** Moves a joint a little from where it rests, along (x, y, z) at rest. */
    shift(name: string, x: number, y: number, z: number) {
      const b = bones[find(name)]!, at = rest[find(name)]!.clone().add(new Vector3(x, y, z))
      b.position.copy(b.parent!.worldToLocal(at))
    },
    /** Turns the bone to a fixed angle in the side view, whatever its parents do. */
    level(name: string, angle: number) { put(find(name), turn.setFromAxisAngle(side, angle)) },
    /** Turns the bone away from its rest about any line, whatever its parents do. */
    turn(name: string, about: Vector3, angle: number) { put(find(name), turn.setFromAxisAngle(about, angle)) },
    /** Turns the bone from its rest to `q`, whatever its parents do. */
    orient(name: string, q: Quaternion) { put(find(name), q) },
    /** Leans the bone forwards or back. The shoulders hang from the neck here, so the neck bends at the head instead. */
    bend(name: string, angle: number) {
      const i = find(name === 'neck01' ? 'head' : name)
      moved(i, now)
      put(i, now.multiply(turn.setFromAxisAngle(side, angle)))
    },
    /** A face shape by the end of its name, from 0 to 1. */
    face(shape: string, amount: number) {
      for (const m of meshes) for (const [name, n] of Object.entries(m.morphTargetDictionary ?? {})) if (name.endsWith(shape)) m.morphTargetInfluences![n] = amount
    },
  }
}
export type Person = ReturnType<typeof makePerson>
