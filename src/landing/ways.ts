// Every scene opens in its own way, and each way comes from the story. `t` runs from 0 (nothing to see) to 1 (all of it).

const pc = (n: number) => `${n.toFixed(2)}%`
type Way = (el: HTMLElement, t: number) => void
const clip = (el: HTMLElement, shape: string) => { el.style.clipPath = shape }

/** The paper turns over: a slanted edge with a curl of paper along it. */
const turnPage: Way = (el, t) => {
  const lean = 13, x = 100 + lean + 4 - t * (108 + 2 * lean)
  clip(el, `polygon(${pc(x + lean)} 0%, 220% 0%, 220% 100%, ${pc(x - lean)} 100%)`)
  const curl = document.querySelector<HTMLElement>('.curl')!
  curl.style.transform = `translateX(${x}vw) rotate(${Math.atan((2 * lean * innerWidth) / 100 / innerHeight)}rad)`
}

/** Out of the phone: its glass grows until it is the whole window. */
const glass: Way = (el, t) => {
  const g = document.querySelector('.glass')?.getBoundingClientRect(), k = 1 - t
  if (!g || t >= 1) return clip(el, 'none')
  clip(el, `inset(${(g.top * k).toFixed(1)}px ${((innerWidth - g.right) * k).toFixed(1)}px ${((innerHeight - g.bottom) * k).toFixed(1)}px ${(g.left * k).toFixed(1)}px round ${(37 * k).toFixed(1)}px)`)
}

/** Sweeps round like a wheel, in five blades. */
const blades: Way = (el, t) => {
  if (t >= 1) { el.style.maskImage = 'none'; return }
  const each = 72, on = Math.min(each, each * t * 1.08)
  if (on >= each) { el.style.maskImage = 'none'; return }
  el.style.maskImage = `repeating-conic-gradient(from ${(t * 95 - 60).toFixed(1)}deg at 50% 54%, #000 0deg ${on.toFixed(2)}deg, transparent ${(on + 0.15).toFixed(2)}deg ${each}deg)`
}

/**
 * The edge of the sea. `at` is its height in percent from the top, and `big` says how much it moves, 0 to 1. Everything in `wet` is
 * only seen below that edge. Foam runs along it, with a pale wave ahead.
 */
const water = (wet: HTMLElement[], at: number, big: number, turn: number) => {
  const edge = (x: number, ahead: number, late: number) => at - ahead + (5 * Math.sin(x * 5.2 + turn * 7 + late) + 2.2 * Math.sin(x * 12 - turn * 9 + late * 2)) * (0.45 + 0.55 * big) - 9 * (1 - x) * big
  const line = (ahead: number, late: number) => Array.from({ length: 41 }, (_, i) => [i * 2.5, edge(i / 40, ahead, late)] as const)
  const shore = line(0, 0), shape = `polygon(${shore.map(([x, y]) => `${pc(x)} ${pc(y)}`).join(',')}, 100% 101%, 0% 101%)`
  for (const el of wet) clip(el, shape)
  const back = [...shore].reverse().map(([x, y]) => `${x} ${(y + 0.3).toFixed(2)}`).join('L')
  document.querySelectorAll('.foam path').forEach((f, i) => f.setAttribute('d', `M${line(i ? 1.3 : 7, i ? 0.12 : 1.1).map(([x, y]) => `${x} ${y.toFixed(2)}`).join('L')}L${back}z`))
}
/** The tide comes in: the sea washes up over the page. */
const tide: Way = (el, t) => { if (t >= 1) clip(el, 'none'); else water([el], 116 - t * 138, Math.sin(Math.PI * t), t) }
/** The tide goes out again, and takes everything on the water with it. */
export const ebb = (wet: HTMLElement[], t: number) => water(wet, -22 + t * 138, Math.sin(Math.PI * t), 1 - t)

/** A cloth drawn across, with a loose edge. */
const cloth: Way = (el, t) => {
  if (t >= 1) return clip(el, 'none')
  const pts: string[] = []
  for (let i = 0; i <= 40; i++) {
    const y = i / 40, loose = Math.sin(Math.PI * t)
    pts.push(`${pc(t * 124 - 12 + 6.5 * Math.sin(y * 9 + t * 9) * loose - 7 * (1 - y) ** 2 * loose)} ${pc(y * 100)}`)
  }
  clip(el, `polygon(0% 0%, ${pts.join(',')}, 0% 100%)`)
}

/** His room again: the light of its wall comes up once the notices have been pulled away. */
const dawn: Way = (el, t) => { el.style.opacity = t >= 1 ? '' : Math.min(1, Math.max(0, (t - 0.35) / 0.5)).toFixed(3) }

export const WAYS: Record<string, Way> = {
  how: (el, t) => { turnPage(el, t); if (t >= 1) clip(el, 'none') },
  ruko: glass, wheel: blades, langs: tide, honest: cloth, end: dawn,
}
