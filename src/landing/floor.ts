import { BufferAttribute, BufferGeometry, CircleGeometry, Group, Mesh, MeshBasicMaterial } from 'three'
import { dots, point, RINGS } from './kolam.ts'

const STEPS = 56
/** The kolam lying on the floor. `draw` says how much of each ring is there. */
export function floorKolam(rings = RINGS.length) {
  const group = new Group()
  const paint = { line: new MeshBasicMaterial({ toneMapped: false }), gold: new MeshBasicMaterial({ toneMapped: false }), pink: new MeshBasicMaterial({ toneMapped: false }) }
  const lines = RINGS.slice(0, rings).map((ring, k) => {
    const n = ring.loops * STEPS, at = new Float32Array((n + 1) * 6), index = new Uint32Array(n * 6), half = 0.0085 + k * 0.0012
    for (let i = 0; i <= n; i++) {
      const [x, z] = point(ring, i / n), [x2, z2] = point(ring, (i + 0.5) / n)
      const l = Math.hypot(x2 - x, z2 - z) || 1, ox = (-(z2 - z) / l) * half, oz = ((x2 - x) / l) * half
      at.set([x + ox, 0.003, z + oz, x - ox, 0.003, z - oz], i * 6)
      if (i < n) index.set([i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3], i * 6)
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(at, 3))
    g.setIndex(new BufferAttribute(index, 1))
    const m = new Mesh(g, paint[ring.colour])
    m.frustumCulled = false
    group.add(m)
    const spots = dots(ring).map(([x, z]) => { const d = new Mesh(new CircleGeometry(0.019, 14), paint[ring.colour]); d.rotation.x = -Math.PI / 2; d.position.set(x, 0.002, z); group.add(d); return d })
    return { g, n, spots }
  })
  for (const p of Object.values(paint)) p.side = 2
  return {
    group,
    draw(amounts: number[]) { lines.forEach(({ g, n, spots }, i) => { const a = amounts[i] ?? 0; g.setDrawRange(0, Math.round(n * Math.min(1, a)) * 6); for (const s of spots) s.visible = i === 0 || a > 0.001 }) },
    colour(line: string, gold: string, pink: string) { paint.line.color.set(line); paint.gold.color.set(gold); paint.pink.color.set(pink) },
  }
}
