// A kolam is a line that loops around dots. Here every dot is one repetition, and one loop goes round it.

export interface Ring { loops: number; radius: number; reach: number; colour: 'line' | 'gold' | 'pink' }
/** Radii in metres on the floor. */
export const RINGS: Ring[] = [
  { loops: 10, radius: 0.86, reach: 0.24, colour: 'line' },
  { loops: 5, radius: 0.4, reach: 0.17, colour: 'gold' },
  { loops: 20, radius: 1.42, reach: 0.15, colour: 'line' },
  { loops: 10, radius: 2.05, reach: 0.37, colour: 'pink' },
  { loops: 30, radius: 2.75, reach: 0.18, colour: 'line' },
]

/** A closed curve with one outward loop for each repetition. `t` runs from 0 to 1 and starts between two loops. */
export function point({ loops: n, radius: r, reach: d }: Ring, t: number): [number, number] {
  const a = 2 * Math.PI * (t + 0.5 / n), b = (1 - n) * a
  return [r * Math.cos(a) + d * Math.cos(b), r * Math.sin(a) + d * Math.sin(b)]
}
export const dots = ({ loops: n, radius: r, reach: d }: Ring): [number, number][] =>
  Array.from({ length: n }, (_, i) => { const a = (2 * Math.PI * (i + 1)) / n; return [(r + d * 0.55) * Math.cos(a), (r + d * 0.55) * Math.sin(a)] })

/** The same pattern as a flat drawing. */
export function flatKolam(rings = RINGS) {
  const path = (ring: Ring) => { let s = ''; for (let i = 0; i <= ring.loops * 40; i++) { const [x, y] = point(ring, i / (ring.loops * 40)); s += `${i ? 'L' : 'M'}${(x * 100).toFixed(1)} ${(y * 100).toFixed(1)}` } return s }
  return `<svg viewBox="-300 -300 600 600">${rings.map((r) => `<g class="k-${r.colour}"><path d="${path(r)}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>${dots(r).map(([x, y]) => `<circle cx="${(x * 100).toFixed(1)}" cy="${(y * 100).toFixed(1)}" r="2.2" fill="currentColor"/>`).join('')}</g>`).join('')}</svg>`
}
