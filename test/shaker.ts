/** Made-up shaking, the same on every run. `from` 0 is new in every picture. Nearer to 1 it drifts. */
export function shaker(seed: number, size: number, from: number) {
  let s = (seed * 7919) % 2147483647
  const one = () => (s = (s * 48271) % 2147483647) / 2147483647
  for (let i = 0; i < 9; i++) one()
  const normal = () => Math.sqrt(-2 * Math.log(one())) * Math.cos(2 * Math.PI * one()), was: number[] = []
  return (i: number) => (was[i] = was[i] === undefined ? size * normal() : from * was[i]! + Math.sqrt(1 - from * from) * size * normal())
}
