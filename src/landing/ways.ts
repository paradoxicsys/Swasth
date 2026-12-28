// Every scene opens in its own way, and each way comes from the story. `t` runs from 0 (nothing to see) to 1 (all of it).

const pc = (n: number) => `${n.toFixed(2)}%`
type Way = (el: HTMLElement, t: number) => void
const clip = (el: HTMLElement, shape: string) => { el.style.clipPath = shape }

/** The new scene comes in from the right and pushes the old one out, like walking along. main.ts moves both. */
export const SLIDES = ['trip']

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

/** Eleven strips, one for each language, that fall and rise in turn like threads on a loom. */
const strips: Way = (el, t) => {
  if (t >= 1) return clip(el, 'none')
  const n = 11, up: string[] = [], down: string[] = []
  // One outline that runs along the falling strips at the top, and back along the rising ones at the bottom.
  for (let i = 0; i < n; i++) {
    const s = Math.min(1, Math.max(0, t * 1.9 - (i / n) * 0.9)), a = (i / n) * 100, b = ((i + 1) / n) * 100 + 0.1, d = s * 100.5
    if (i % 2 === 0) down.push(`${pc(a)} 0%`, `${pc(a)} ${pc(d)}`, `${pc(b)} ${pc(d)}`, `${pc(b)} 0%`)
    else up.unshift(`${pc(b)} 101%`, `${pc(b)} ${pc(101 - d)}`, `${pc(a)} ${pc(101 - d)}`, `${pc(a)} 101%`)
  }
  // It goes back along each edge, so that only the strips themselves are inside it.
  clip(el, `polygon(0% 0%, ${down.join(',')}, 101% 0%, 0% 0%, 0% 101%, 101% 101%, ${up.join(',')}, 0% 101%)`)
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
  ruko: glass, wheel: blades, langs: strips, honest: cloth, end: haze,
}
