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
  const each = 72, on = each * t
  el.style.maskImage = `repeating-conic-gradient(from ${(t * 95 - 60).toFixed(1)}deg at 50% 54%, #000 0deg ${on.toFixed(2)}deg, transparent ${(on + 0.15).toFixed(2)}deg ${each}deg)`
}

/** The tide comes in: the sea washes up over the page, with foam along its edge and a pale wave running ahead of it. */
const tide: Way = (el, t) => {
  const foam = document.querySelectorAll('.foam path')
  if (t >= 1) return clip(el, 'none')
  // The height of the water at `x`, 0 to 1 across the page, in percent from the top. A wave ahead of the sea is `ahead` higher.
  const edge = (x: number, ahead: number, turn: number) => 116 - t * 138 - ahead + (5 * Math.sin(x * 5.2 + t * 7 + turn) + 2.2 * Math.sin(x * 12 - t * 9 + turn * 2)) * (0.45 + 0.55 * Math.sin(Math.PI * t)) - 9 * (1 - x) * Math.sin(Math.PI * t)
  const line = (ahead: number, turn: number) => Array.from({ length: 41 }, (_, i) => [i * 2.5, edge(i / 40, ahead, turn)] as const)
  clip(el, `polygon(${line(0, 0).map(([x, y]) => `${pc(x)} ${pc(y)}`).join(',')}, 100% 101%, 0% 101%)`)
  ;[[7, 1.1], [1.3, 0.12]].forEach(([ahead, turn], i) => foam[i]!.setAttribute('d', `M${line(ahead!, turn!).map(([x, y]) => `${x} ${y.toFixed(2)}`).join('L')}L100 101L0 101z`))
}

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

/** Mist that clears: the last scene comes through it soft at first, and then sharp. */
const haze: Way = (el, t) => {
  el.style.opacity = t >= 1 ? '' : Math.min(1, t * 1.35).toFixed(3)
  el.style.filter = t >= 1 ? '' : `blur(${(18 * (1 - t)).toFixed(1)}px)`
}

export const WAYS: Record<string, Way> = {
  how: (el, t) => { turnPage(el, t); if (t >= 1) clip(el, 'none') },
  ruko: glass, wheel: blades, langs: tide, honest: cloth, end: haze,
}
