import { BackSide, Color, Mesh, MeshStandardMaterial, ShaderMaterial, SkinnedMesh, type Scene } from 'three'

// Makes the 3D person look drawn, so that the person and the street look like one picture.
// The body underneath is the same, so every movement stays the same too.

/** Colours for his top and his trousers, in linear light. */
const TOP = 'vec3(0.62, 0.50, 0.34)', LEGS = 'vec3(0.052, 0.04, 0.048)'

/** Flat light and shade in place of smooth light, and a calmer picture on the skin and clothes. */
function flatten(m: MeshStandardMaterial) {
  if (m.userData.drawn) return // two parts of a body can share one material
  m.userData.drawn = true
  const before = m.onBeforeCompile, key = m.customProgramCacheKey?.() ?? ''
  m.customProgramCacheKey = () => `${key}-drawn`
  m.onBeforeCompile = (shader, r) => {
    before.call(m, shader, r)
    shader.fragmentShader = shader.fragmentShader
      // A blurred copy of the picture: creases, pores and noise go, the shapes stay.
      .replace('#include <map_fragment>', `
        #ifdef USE_MAP
          vec4 fine = texture2D(map, vMapUv);
          vec4 soft = (texture2D(map, vMapUv, 3.6) * 2.0 + texture2D(map, vMapUv, 2.4)) / 3.0;
          float keep = smoothstep(0.05, 0.2, abs(dot(fine.rgb - soft.rgb, vec3(0.33))));
          diffuseColor *= vec4(mix(soft.rgb, fine.rgb, keep), fine.a);
        #endif`)
    // The clothes become plain colours. `top`, `tights` and `cloth` are found in src/web/person.ts, which not every person has.
    const clothes = /float top =/.test(shader.fragmentShader) ? `
      own = mix(own, ${TOP}, top);
      float legs = clamp(max(tights, cloth), 0.0, 1.0) * (1.0 - smoothstep(0.35, 0.9, vBusy.x) * 0.9) * (1.0 - top);
      own = mix(own, ${LEGS}, legs);
      // Where his blue vest met the skin, the picture is lilac. That edge belongs to the vest.
      float lilac = (min(own.r, own.b) - own.g) / max(max(own.r, own.b), 0.002);
      own = mix(own, ${TOP}, ${m.name === 'm026_body' ? 'smoothstep(0.0, 0.07, lilac) * (1.0 - legs) * (1.0 - smoothstep(0.02, 0.15, vBusy.x))' : '0.0'});` : ''
    // His own skin picture is paler than the other two people's.
    const father = m.name.startsWith('father_')
    // Chairs and mats have no skin, and no `vBusy` either.
    const skin = /vBusy/.test(shader.fragmentShader) ? 'smoothstep(1.5, 2.6, own.r / max(own.b, 0.002)) * smoothstep(1.1, 1.3, own.r / max(own.g, 0.002)) * (1.0 - smoothstep(0.2, 0.6, vBusy.x))' : '0.0'
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 own = diffuseColor.rgb;${clothes}
      // One light, from the upper left of the page whichever way he turns, as in a drawing.
      float lit = dot(normalize(normal), normalize(vec3(-0.5, 0.62, 0.6)));
      float w = fwidth(lit) + 0.015;
      float day = smoothstep(0.12 - w, 0.12 + w, lit), bright = smoothstep(0.86 - w, 0.86 + w, lit);
      float grey = dot(own, vec3(0.3, 0.6, 0.1));
      // Skin a little lighter and less orange than under the 3D lights.
      float skin = ${skin};
      vec3 rich = max(vec3(0.0), mix(vec3(grey), own, mix(1.12, ${father ? '1.3' : '0.84'}, skin))) * mix(1.55, 1.95, skin)${father ? ' * mix(vec3(1.0), vec3(1.1, 0.97, 0.86), skin)' : ''};
      outgoingLight = rich * mix(vec3(0.62, 0.5, 0.62), vec3(1.0), day) * (1.0 + 0.1 * bright);
      #include <opaque_fragment>`)
  }
  m.normalMap = null // folds and pores would break the flat shade into patches
  m.needsUpdate = true
}

/** A thin dark-plum line round the outside. */
function outline(mesh: SkinnedMesh, colour: string) {
  const m = new ShaderMaterial({
    side: BackSide,
    uniforms: { line: { value: new Color(colour) }, thick: { value: 0.0026 } },
    vertexShader: `
      #include <common>
      #include <skinning_pars_vertex>
      #include <morphtarget_pars_vertex>
      uniform float thick;
      void main() {
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <morphtarget_vertex>
        #include <skinning_vertex>
        vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
        vec3 n = normalize(normalMatrix * objectNormal);
        mv.xyz += n * thick * clamp(-mv.z / 7.0, 0.5, 2.5);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: 'uniform vec3 line; void main() { gl_FragColor = vec4(line, 1.0);\n#include <colorspace_fragment>\n}',
  })
  const o = new SkinnedMesh(mesh.geometry, m)
  o.bind(mesh.skeleton, mesh.bindMatrix)
  o.morphTargetInfluences = mesh.morphTargetInfluences
  o.morphTargetDictionary = mesh.morphTargetDictionary
  o.frustumCulled = false
  o.position.copy(mesh.position); o.quaternion.copy(mesh.quaternion); o.scale.copy(mesh.scale)
  mesh.parent!.add(o)
}

export function drawn(scene: Scene, meshes: SkinnedMesh[]) {
  scene.traverse((o) => { if (o instanceof Mesh && o.material instanceof MeshStandardMaterial) flatten(o.material) })
  for (const m of meshes) if (!/opacity/.test((m.material as MeshStandardMaterial).name)) outline(m, '#3a1a2c')
}
