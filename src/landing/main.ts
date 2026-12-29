import { map, raise as raiseState, STOPS } from './india.ts'
import '@fontsource/instrument-serif/400.css'
import '@fontsource/instrument-serif/400-italic.css'
import '@fontsource/tiro-devanagari-hindi/400.css'
import './landing.css'
import { TRIAL_COPY } from '../shared/trial.ts'
import type { MoveId } from '../shared/moves.ts'
import type { Who } from '../web/person.ts'
import { LIST } from './list.ts'
import { flatKolam } from './kolam.ts'
import { ebb, WAYS } from './ways.ts'
import * as painted from './street.ts'
import * as flat from './street-flat.ts'
import type { Shot, Stage } from './stage.ts'

const $ = <T extends Element = HTMLElement>(q: string, from: ParentNode = document) => from.querySelector<T & HTMLElement>(q)!
const $$ = (q: string, from: ParentNode = document) => [...from.querySelectorAll<HTMLElement>(q)]
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const ease = (x: number) => x * x * (3 - 2 * x)
/** 0 before `a`, 1 after `b`, smooth in between. */
const step = (p: number, a: number, b: number) => ease(clamp((p - a) / (b - a)))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** People are in 3D. `?figure=drawn` draws them like the street instead, to compare. */
const DRAWN = document.documentElement.dataset.figure !== 'solid'
/** He begins with a sore shoulder and ends with the full raise. With `?start=strong` he exercises well from the start, to compare. */
const STRONG = new URLSearchParams(location.search).get('start') === 'strong'
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
/** The upright layout: phones and tablets held upright. A very short window gets the sideways one. The same rule is in landing.css. */
const narrow = () => matchMedia('(max-width: 760px) and (min-height: 481px), (max-width: 1000px) and (orientation: portrait)').matches
/** One raise and lower, 0 to 1 to 0, with a rest at each end. */
const raise = (t: number) => { const u = ((t % 1) + 1) % 1; return u < 0.38 ? ease(u / 0.38) : u < 0.5 ? 1 : u < 0.88 ? 1 - ease((u - 0.5) / 0.38) : 0 }

// ---------- the scenes sit on top of each other; the scrollbar says where in the story we are ----------
const scenes = $$('#scenes > section')
const world = $('#world'), over = $('#over')
const backs = scenes.map((s) => { const b = document.createElement('div'); b.className = `back ${s.id}`; world.append(b); return b })
// The picture of him is there until the moving one has loaded, and stays if this device cannot show it.
backs[0]!.innerHTML = `<div class="sun"></div><div class="pane-light"></div><div class="ground"></div><img class="him" src="/landing/him${STRONG ? '-strong' : ''}${DRAWN ? '' : '-3d'}.webp" alt="">`
/** Languages and limits share one painted wall and one rope: as you scroll, the language boards move on and the garland and notices follow. This is `?langs=boards`, and `?langs=plain` keeps them apart, to compare. */
const WALL = document.documentElement.dataset.signs === 'boards'
/** The languages as a map of India: `walk` with him on it, `scroll` without. */
const MAP = document.documentElement.dataset.signs === 'walk' || document.documentElement.dataset.signs === 'scroll', WALKS = document.documentElement.dataset.signs === 'walk'
backs[4]!.innerHTML = `<div class="spin">${flatKolam()}</div>`
// The voice passes behind him, so his arm is never crossed out.
backs[2]!.append($('.wave'), $('.halo'))
const { auto, far, front, mid, near } = document.documentElement.dataset.street === 'flat' ? flat : painted
$('#far').innerHTML = far(); $('#mid').innerHTML = mid(); $('#near').innerHTML = near(); $('#front').innerHTML = front(); $('#auto').innerHTML = auto()
let starts: number[] = [], total = 0
const measure = () => {
  let y = 0
  starts = scenes.map((s) => { const at = y; y += Number(s.dataset.len) * innerHeight; return at })
  total = y
  $('#length').style.height = `${y + innerHeight * 0.02}px`
}
const length = (i: number) => (starts[i + 1] ?? total) - starts[i]!
const goTo = (id: string, smooth = true) => {
  const i = scenes.findIndex((s) => s.id === id)
  if (i >= 0) scrollTo({ top: starts[i]! + Math.min(length(i) * REST[id]!, total - innerHeight - 2), behavior: smooth && !still ? 'smooth' : 'instant' })
}
/** Where in each scene its words are settled. */
const REST: Record<string, number> = { hero: 0, trip: 0.17, sheet: 0.26, how: 0.2, ruko: 0.35, wheel: 0.4, langs: 0.4, honest: 0.5, end: 1 }
addEventListener('click', (e) => { const a = (e.target as Element).closest?.('a[href^="#"]'); if (a) { e.preventDefault(); goTo(a.getAttribute('href')!.slice(1)) } })

// ---------- opening: pull his hand up; his shoulder is stiff, so the arm and the drawing stop part way ----------
/** How far his stiff shoulder lets the arm go. */
const STIFF = 0.42
let arm = 0, want = 0, mine = 0, held = false
/** Only for `?start=strong`: ten full raises finish the first ring of the drawing. */
let reps = 0, up = false, ring1 = 0
/** However hard it is pulled, the arm slows down and stops at its limit. It is never forced. */
const give = (pull: number) => STRONG ? pull : STIFF * (1 - Math.exp(-2.2 * pull)) / (1 - Math.exp(-2.2))
const hand = $<HTMLButtonElement>('.hand')
let shoulder: { x: number; y: number } | null = null
const follow = (e: PointerEvent) => {
  if (!held || !shoulder) return
  // The arm points at the finger. Straight down is 0, straight out to the side is 1.
  const a = Math.atan2(shoulder.x - e.clientX, e.clientY - shoulder.y)
  want = clamp((a - 0.12) / 1.45)
  mine = performance.now()
}
hand.addEventListener('pointerdown', (e) => { held = true; hand.setPointerCapture(e.pointerId); mine = performance.now() })
hand.addEventListener('pointermove', follow)
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) hand.addEventListener(t, () => { if (held) { held = false; want = 0 } })
hand.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') { want = clamp(want + 0.25); mine = performance.now(); e.preventDefault() } if (e.key === 'ArrowRight') { want = clamp(want - 0.25); mine = performance.now(); e.preventDefault() } })
hand.addEventListener('click', (e) => { if (e.detail === 0) { want = want > 0.5 ? 0 : 1; mine = performance.now() } })

// ---------- stop ----------
let stopped = false, ran = 0, said = -1
const CUES = ['Sit back, <em>slowly.</em>', '<span lang="hi">धीरे से पीछे बैठिए।</span>', 'And stand <em>up again.</em>', '<span lang="hi">अब खड़े हो जाइए।</span>']
const stop = $('.stop')
stop.addEventListener('click', () => {
  stopped = !stopped
  document.documentElement.classList.toggle('stopped', stopped)
  stop.innerHTML = stopped ? '<b lang="hi">चलो</b><small>Carry on</small>' : '<b lang="hi">रुको</b><small>Press to stop</small>'
  $('#ruko .line').innerHTML = stopped ? 'One word, <em>and everything waits.</em>' : CUES[Math.max(0, said) % 4]!
})

// ---------- the wheel of fifty ----------
const ring = $('.ring')
const cards = LIST.map((m, i) => {
  const b = document.createElement('button')
  b.type = 'button'; b.className = 'card'; b.tabIndex = i ? -1 : 0; b.setAttribute('aria-label', m.name); b.setAttribute('aria-pressed', String(!i))
  b.innerHTML = `<img src="${DRAWN ? '/landing/moves' : '/moves'}/${m.who}-${m.id}.webp" alt="" loading="lazy" draggable="false">`
  b.addEventListener('click', () => { if (dragged < 8) pick(i) })
  ring.append(b)
  return b
})
const OUT = 28
/** The card under the pointer grows, so that it can be seen before it is chosen. Cards are drawn large and shown smaller, which keeps them sharp. */
const BIG = 1.9, sizes = LIST.map(() => 1)
cards.forEach((c, i) => {
  // Only a real move counts. Cards that turn past a resting pointer stay small.
  c.addEventListener('pointermove', (e) => { const spot = `${e.clientX},${e.clientY}`; if (e.pointerType === 'mouse' && spot !== rested) over_ = i; rested = spot })
  c.addEventListener('pointerleave', () => { if (over_ === i) over_ = -1 })
})
/** Where every card of one ring sits, in turns, when each takes room by its size. The grown card stays put and the others slide aside, less and less with distance. */
const slid = LIST.map(() => 0)
const slide = (from: number, to: number) => {
  let all = 0, so = 0, pull = 0, weight = 1e-6
  for (let i = from; i < to; i++) all += sizes[i]!
  for (let i = from; i < to; i++) {
    const off = (so + (sizes[i]! - sizes[from]!) / 2) / all - (i - from) / (to - from), w = Math.max(0, sizes[i]! - 1) ** 2
    slid[i] = off; pull += off * w; weight += w; so += sizes[i]!
  }
  for (let i = from; i < to; i++) slid[i]! -= pull / weight
}
let dealt = false
let spin = 0, spinTo = 0, drag: number | null = null, dragged = 0, chosen = 0, chosenAt = 0, busy = 0
/** Outer cards sit on a ring of 28, inner ones on a ring of 22 that turns the other way. The chosen one is the outer or inner card nearest the top. */
const turnOf = (i: number, s: number) => (i < OUT ? i / OUT + s : (i - OUT) / (LIST.length - OUT) - s * (OUT / (LIST.length - OUT)))
const top = (v: number) => Math.abs(((((v + 0.5) % 1) + 1) % 1) - 0.5)
let picked: number | null = null, over_ = -1, rested = ''
const pick = (i: number) => {
  picked = i; over_ = -1
  const now = turnOf(i, spinTo), off = ((((now + 0.5) % 1) + 1) % 1) - 0.5
  spinTo -= i < OUT ? off : -off * ((LIST.length - OUT) / OUT)
}
// One stop for the Tab key. The arrow keys go round the fifty.
ring.addEventListener('keydown', (e) => {
  const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
  if (!by) return
  e.preventDefault()
  const next = ((picked ?? chosen) + by + LIST.length) % LIST.length
  pick(next); cards[next]!.focus()
})
const wheel = $('#wheel')
wheel.addEventListener('pointerdown', (e) => { drag = e.clientX; dragged = 0 })
addEventListener('pointermove', (e) => { if (drag === null) return; const d = e.clientX - drag; dragged += Math.abs(d); if (dragged > 8) { picked = null; spinTo += (d / innerWidth) * (narrow() ? 0.55 : 0.35) } drag = e.clientX })
addEventListener('pointerup', () => { drag = null }); addEventListener('pointercancel', () => { drag = null })

// ---------- languages: the app's own spoken lines ----------
const TONGUES: [string, string, string, string][] = [
  ['en', 'English', 'Right side.', '10 times.'], ['hi', 'Hindi', 'दाईं तरफ़।', '10 बार।'], ['kn', 'Kannada', 'ಬಲಭಾಗ.', '10 ಬಾರಿ.'],
  ...(([['ta', 'Tamil'], ['te', 'Telugu'], ['bn', 'Bengali'], ['mr', 'Marathi'], ['gu', 'Gujarati'], ['ml', 'Malayalam'], ['pa', 'Punjabi'], ['od', 'Odia']] as const)
    .map(([c, n]): [string, string, string, string] => { const t = TRIAL_COPY[`${c}-IN`]; return [c === 'od' ? 'or' : c, n, t.side.right, t.reps(10)] })),
]
$('.strip').innerHTML = TONGUES.map(([, n], i) => `<button type="button" data-i="${i}">${n}</button>`).join('')
let tongue = -1, tongueHeld = -Infinity
$('.strip').addEventListener('click', (e) => { const b = (e.target as Element).closest('button'); if (b) { speakIn(Number(b.dataset.i)); tongueHeld = performance.now() } })
// The same lines on painted boards. A board that is off to the side comes to the middle when it is clicked or reached with the Tab key.
if (WALL) {
  $('#langs .strip').remove(); $('#langs .tongue').hidden = true
  backs[6]!.innerHTML = `<div class="tint"></div><div class="plaster"></div><div class="rope"></div><div class="track">${TONGUES.map(([c, n, ...lines], i) => `<button type="button" data-i="${i}" aria-label="${n}${i > 1 ? ', on trial' : ''}: ${lines.join(' ')}"><img src="/landing/signs/board-${c}.webp" width="520" height="440" alt="" draggable="false"></button>`).join('')}</div>`
  backs[7]!.innerHTML = '<div class="plaster"></div><div class="rope"></div>'
  $('#honest').insertAdjacentHTML('afterbegin', '<div class="props"></div>')
}
const boards = $$('.track button')
if (MAP) {
  $('#langs .strip').remove(); $('#langs .tongue').hidden = true
  $('#langs h2').insertAdjacentHTML('afterend', '<p class="lead">Swasth speaks English and Hindi. Nine more are on trial.</p>')
  backs[6]!.innerHTML = map() + '<div class="say" aria-live="polite"></div>'
  backs[7]!.innerHTML = '<div class="plaster"></div><div class="props"></div><div class="rope"></div>'
}
const states = STOPS.map((_, i) => $$('.state').find((e) => Number(e.dataset.i) === i)), owns = STOPS.map((_, i) => $$('.own').find((e) => Number(e.dataset.i) === i)), ups = STOPS.map(() => 0)
/** Fetches the map's pictures a few scenes before they are needed, and not when the page opens. */
let fetched = !MAP
const fetchMap = () => { fetched = true; for (const f of ['india', 'waves', ...STOPS.flatMap((s) => (s.box ? [`st-${s.id}`, `sh-${s.id}`, `cl-${s.id}`, `lb-${s.id}`, `say-${s.id}`] : [`say-${s.id}`]))]) new Image().src = `/landing/india/${f}.webp` }
let told = -1, stride = 0, walks = 0, facing = 0, px = 0, py = 0
/** Shows the words of one stop beside the map. */
const tell = (i: number) => {
  if (i === told) return
  told = i
  const s = STOPS[i]!, line = s.words || TRIAL_COPY[`${s.id === 'or' ? 'od' : s.id}-IN` as keyof typeof TRIAL_COPY].side.right, box = $('.say')
  box.innerHTML = `<div class="cloth"${s.box ? ` style="background-image:url(/landing/india/cl-${s.id}.webp)"` : ''}></div><p class="tongue-name"><b>${s.name}</b>${s.trial ? '<i>on trial</i>' : ''}</p><img src="/landing/india/say-${s.id}.webp" width="900" height="375" alt="${line}"><p class="means">${s.box ? 'It means: Right side. 10 times.' : 'Now the same line across India.'}</p>${s.art ? `<p class="art">${s.art}, ${s.where}</p>` : ''}`
  box.classList.remove('new'); void box.offsetWidth; box.classList.add('new')
}
/** The part of the scene in which the boards go past, from the first to the last. */
const FIRST = 0.2, LAST = 0.9
const bring = (i: number) => scrollTo({ top: starts[6]! + length(6) * mix(FIRST, LAST, i / (TONGUES.length - 1)), behavior: still ? 'instant' : 'smooth' })
for (const p of $$('.pin')) { const i = Number(p.dataset.i); p.addEventListener('click', () => bring(i)); p.addEventListener('focus', () => { if (p.matches(':focus-visible')) bring(i) }) }
boards.forEach((b, i) => { b.addEventListener('click', () => bring(i)); b.addEventListener('focus', () => { if (b.matches(':focus-visible')) bring(i) }) })
function speakIn(i: number) {
  if (i === tongue) return
  tongue = i
  const [code, name, ...lines] = TONGUES[i]!, b = $('.tongue b')
  b.lang = code; b.innerHTML = lines.map((w, n) => `<i style="animation-delay:${n * 90}ms">${w}</i>`).join('')
  $('.tongue span').textContent = i > 1 ? `${name}, on trial` : name
  boards.forEach((x, n) => x.setAttribute('aria-pressed', String(n === i)))
  $$('.strip button').forEach((x, n) => { x.classList.toggle('on', n === i); x.setAttribute('aria-pressed', String(n === i)); if (n === i) { const s = $('.strip'); s.scrollTo({ left: x.offsetLeft - s.clientWidth / 2 + x.clientWidth / 2, behavior: still ? 'instant' : 'smooth' }) } })
}

// ---------- he hears it ----------
/** Seconds since the voice reached him. Scrolling pushes it on, so nobody can pass it, and it finishes by itself, so he always ends up facing us. */
let heardFor = 0, lift = 0
const WAKES = 0.15, TURNS = 1.75

// ---------- draw ----------
/** The way along the wall from the languages to the limits, in screen widths. */
const PAN = 1.15
let stage: Stage | null = null
import('./stage.ts').then((m) => m.makeStage($<HTMLCanvasElement>('#stage') as unknown as HTMLCanvasElement, DRAWN)).then(async (s) => {
  // A phone can take the 3D view away, for example after switching apps. The still picture stands in until it is given back.
  const canvas = $('#stage'), page = document.documentElement.classList
  let lost = false, built = false
  const show3d = () => { const on = built && !lost; stage = on ? s : null; if (on) { s.size(); paint() } else s.clear(); page.toggle('ready', on); page.toggle('flat', lost) }
  canvas.addEventListener('webglcontextlost', () => { lost = true; show3d() })
  canvas.addEventListener('webglcontextrestored', () => { lost = false; show3d() })
  s.size(); await s.need('side_arm_raise', 'right', FATHER); built = true; show3d()
  void s.need('squat', 'both', FATHER)
}).catch((e) => { console.warn('no 3D person', e); document.documentElement.classList.add('flat') })
const FATHER: Who = new URLSearchParams(location.search).get('who') === 'man' ? 'man' : 'father'
let css: Record<string, string> = {}
const paint = () => {
  const c = getComputedStyle(document.documentElement)
  css = Object.fromEntries(['--floor', '--chalk', '--gold', '--pink'].map((k) => [k, c.getPropertyValue(k).trim()]))
  stage?.kolam.colour(css['--chalk']!, css['--gold']!, css['--pink']!)
}
const show = (el: HTMLElement, on: number, more = '') => { el.style.opacity = on.toFixed(3); el.style.visibility = on < 0.01 ? 'hidden' : 'visible'; if (more || el.style.transform) el.style.transform = more }
/** How far into a scene its opening is finished. Until then the scene before it stays where it is, underneath. */
const OPENS: Record<string, number> = { trip: 0.15, how: 0.13, ruko: 0.15, wheel: 0.17, langs: 0.17, honest: MAP || WALL ? (still ? 0.05 : 0.36) : 0.15, end: 0.13 }
/** Scenes that cut across the one before. Its words go first and the new ones come last, so that no line is ever sliced into another. */
const SOFT = new Set(['ruko', 'wheel'])
/** Opens a scene in its own way, or simply fades it in for people who asked for less motion. */
const open = (id: string, i: number, t: number) => {
  const back = backs[i]!, home = t < 1 ? over : world
  // The limits have no opening of their own: the tide goes out, and the wall under it is already there.
  if (MAP && id === 'honest') {
    if (still) { back.style.opacity = t < 1 ? '0' : ''; scenes[i]!.style.opacity = t < 1 ? '0' : '' }
    else if (t < 1) ebb([backs[6]!, scenes[6]!, $('#stage')], clamp(t / 0.62))
    return
  }
  if (WALL && id === 'honest') { back.style.visibility = t < 1 ? 'hidden' : ''; scenes[i]!.style.opacity = still && t < 1 ? '0' : ''; return }
  if (back.parentElement !== home) home.append(back)
  scenes[i]!.style.zIndex = t < 1 || id === 'trip' ? '5' : ''
  for (const el of [back, scenes[i]!]) if (still) el.style.opacity = String(t); else WAYS[id]?.(el, t)
  if (!still && SOFT.has(id)) scenes[i]!.style.opacity = t < 1 ? step(t, 0.7, 1).toFixed(3) : ''
}

let y = scrollY, before = performance.now(), sway = 0, swaySpeed = 0
const local = (id: string) => { const i = scenes.findIndex((s) => s.id === id); return (y - starts[i]!) / (i === scenes.length - 1 ? length(i) - innerHeight : length(i)) }

function frame(now: number) {
  const dt = Math.min(50, now - before) / 1000, was = y
  before = now
  y += (scrollY - y) * (still ? 1 : 1 - Math.exp(-dt * 11))
  if (Math.abs(scrollY - y) < 0.3) y = scrollY
  const m = narrow(), T = now / 1000, speed = (y - was) / innerHeight
  const P = Object.fromEntries(scenes.map((s) => [s.id, local(s.id)])) as Record<string, number>
  // A scene is there from just before its start until the next one has covered it.
  scenes.forEach((s, i) => {
    const p = P[s.id]!, next = scenes[i + 1], on = (p > -0.02 || i === 0) && (!next || P[next.id]! < (OPENS[next.id] ?? 0.1))
    if (OPENS[s.id] && on) open(s.id, i, step(p, -0.02, OPENS[s.id]!))
    s.classList.toggle('on', on); backs[i]!.classList.toggle('on', on)
    s.inert = !(p >= -0.001 && (!next || P[next.id]! < 0.02))
    if (s.id === 'langs') backs[i]!.inert = s.inert
  })
  // Scrolling back up, the street comes in very close, and the browser would paint all of it at that size. So it is painted at its
  // normal size first, unseen, while the sheet is on screen.
  const street = $('#trip'), behind = P.sheet! >= 0.1 && P.how! < 0.3
  if (street.classList.toggle('behind', behind)) { street.style.transform = ''; street.style.opacity = '0.001' }
  let shot: Shot | null = null, waiting = false
  const clears = (id: string) => (still || P[id]! < -0.02 ? 0 : step(step(P[id]!, -0.02, OPENS[id]!), 0, 0.25))
  for (const id of SOFT) { const i = scenes.findIndex((s) => s.id === id) - 1, gone = clears(id); if (gone > 0 && gone <= 1) scenes[i]!.style.opacity = String(1 - gone); else if (!SOFT.has(scenes[i]!.id) || P[scenes[i]!.id]! > OPENS[scenes[i]!.id]!) scenes[i]!.style.opacity = '' }
  // While the tide goes out, he is on the water too. Before and after that his picture is whole.
  const ebbs = MAP && !still && P.honest! > -0.02 && P.honest! < OPENS.honest!
  if (!ebbs) $('#stage').style.clipPath = ''
  $('.foam').style.opacity = ebbs || (!still && P.langs! > -0.02 && P.langs! < OPENS.langs!) ? '1' : '0'
  $('.curl').style.opacity = !still && P.how! > -0.02 && P.how! < OPENS.how! ? '1' : '0'
  // From his room to the street there is no edge: he moves off, the light turns into sky, and the street drifts in around it.
  const outside = still ? 1 : step(P.trip!, -0.02, OPENS.trip!)

  if (P.trip! < OPENS.trip!) {
    const p = P.hero!, out = step(p, 0.45, 0.95), auto_ = now - mine > 5000
    if (auto_ && !held) want = still ? 1 : raise(T / 5.6)
    arm += (give(want) - arm) * (1 - Math.exp(-dt * (held ? 14 : 8)))
    // The line starts, and goes back when the arm sinks. It is only finished at the end of the page.
    let drawn = 0.46 * (arm / STIFF)
    if (STRONG) {
      if (arm > 0.82 && !up) { up = true; reps = reps >= 10 ? 1 : reps + 1 }
      if (arm < 0.2) up = false
      const full = still ? 1 : reps / 10
      drawn = ring1 = full < ring1 - 0.5 ? 0 : ring1 + (full - ring1) * (1 - Math.exp(-dt * 5))
    }
    shot = { act: 'side_arm_raise', side: 'right', who: FATHER, k: arm, stiff: STRONG ? 0 : 1, az: mix(0, -16, out), el: mix(m ? 14 : 12, 9, out), x: mix(0.5, m ? -0.55 : -0.3, clamp(step(P.trip!, -0.05, OPENS.trip! * 0.8))), tall: (m ? 3.75 : 2.95) * mix(1, 0.8, out), feet: m ? (innerHeight < 700 ? 0.785 : 0.82) : 0.86, kolam: [drawn, 0, 0, 0, 0], floor: css['--floor'] }
    const [a, b] = [$('#hero h1 span'), $('#hero h1 em')]
    const slide = still ? 0 : out * 40
    show(a, 1 - out, `translateX(${-slide}vw)`); show(b, 1 - out, `translateX(${slide}vw)`); show($('.what'), 1 - out)
    show($('.count'), stage ? 1 - step(p, 0.3, 0.6) : 0); show(hand, stage && p < 0.3 ? 1 : 0)
    const words = STRONG && reps ? (reps >= 10 ? 'One set, one kolam' : `Each raise draws a loop: ${reps} of 10`) : mine && !STRONG ? 'That is as far as it goes today' : 'Pull his hand up, then scroll', small = $('.count')
    if (small.textContent !== words) small.textContent = words
  }
  if (P.trip! > -0.03 && P.trip! < 1.2 && !behind) {
    const p = P.trip!, s = $('#trip')
    $('.day', s).style.opacity = clamp((outside - 0.12) / 0.62).toFixed(3)
    s.style.setProperty('--town', clamp((outside - 0.42) / 0.4).toFixed(3))
    $('.road', s).style.transform = outside < 1 ? `translateY(${(1 - clamp((outside - 0.1) / 0.6)) ** 2 * 105}%)` : ''
    // For people who asked for less motion the street changes place twice and does not travel.
    const go = still ? (p < 0.31 ? 0 : p < 0.66 ? 0.46 : 1) : 0.46 * step(p, 0.12, 0.44) + 0.54 * step(p, 0.5, 0.86), vw = 320 * go
    $$('.lay', s).forEach((l) => { l.style.transform = `translate3d(${-vw * Number(l.dataset.speed) + (1 - outside) * (30 + 95 * Number(l.dataset.speed))}vw,0,0)` })
    $('.road', s).style.backgroundPositionX = `${-vw}vw`
    const rides = still ? 1 : step(p, 0.06, 0.17), leaves = still ? 0 : step(p, 0.86, 0.95)
    const bump = still ? 0 : Math.sin(vw * 1.9) * 1.4 + Math.sin(vw * 0.7)
    $('#auto').style.transform = `translate3d(${mix(m ? -98 : -70, 0, rides) + leaves * 85}vw,${bump}px,0) rotate(${bump * 0.12}deg)`
    $$('.tyre').forEach((w) => { w.style.transform = `rotate(${(vw + rides * 70 + leaves * 85) * 8}deg)` })
    s.style.setProperty('--dusk', step(p, 0.3, 0.8).toFixed(3))
    // Each title travels with the street, so the words go past like everything else.
    const pass = (el: HTMLElement, a: number, b: number, c: number, d: number) => { const i = step(p, a, b), o = step(p, c, d); show(el, i * (1 - o), still ? '' : `translateX(${(1 - i) * 30 - o * 45}vw)`) }
    pass($('.t1', s), 0.08, 0.15, 0.2, 0.3); pass($('.t2', s), 0.32, 0.42, 0.52, 0.63); pass($('.t3', s), 0.68, 0.8, 0.88, 0.95)
    // In through the front door.
    const z = still ? 0 : step(p, 0.93, 1.06)
    s.style.transformOrigin = m ? '50% 74%' : '50% 72%'
    s.style.transform = z ? `scale(${1 + z * 13})` : ''
    s.style.opacity = String(1 - step(p, 1.0, 1.09))
  }
  if (P.sheet! > -0.05 && P.sheet! < 1.4) {
    const p = P.sheet!, s = $('#sheet'), a = step(p, 0.03, 0.2), b = step(p, 0.1, 0.27), out = 0
    const folds = $$('.fold', s)
    folds[0]!.style.transform = `rotateX(${-177 * (1 - a)}deg)`; folds[2]!.style.transform = `rotateX(${177 * (1 - b)}deg)`
    folds[0]!.classList.toggle('shut', a < 0.5); folds[2]!.classList.toggle('shut', b < 0.5)
    folds[0]!.style.setProperty('--shade', String(0.32 * (1 - a))); folds[2]!.style.setProperty('--shade', String(0.32 * (1 - b)))
    const read = step(p, 0.4, 0.48)
    $('.paper', s).style.transform = `translate(${out * -70}vw,0) rotateY(${mix(26, m ? 0 : 9, b)}deg) rotateZ(${mix(-9, -2.5, b)}deg) scale(${mix(0.8, 1, a)})`
    $('.lit', s).style.backgroundSize = `${read * 100}% 100%`
    $$('.ask li', s).forEach((q, i) => { const on = step(p, 0.24 + i * 0.045, 0.3 + i * 0.045), off = step(p, 0.4 + i * 0.012, 0.455 + i * 0.012); show(q, on * (1 - off), `translate(${off * (i - 1) * 60}px,${-off * 30}px) rotate(${[-7, 5, -3][i]! + (1 - on) * 14}deg) scale(${mix(0.6, 1, on)})`) })
    const [t1, t2] = $$('h2 > span', s), sw = step(p, 0.42, 0.5)
    show(t1!, (1 - sw) * step(p, 0.02, 0.08), `rotateX(${sw * 90}deg)`); show(t2!, sw * (1 - out), `rotateX(${(1 - sw) * -90}deg)`)
    // The voice reaches him. He straightens and looks up, the sound goes round him once, and his arm rises with it.
    if (p > 0.47) heardFor = still ? TURNS : Math.max(heardFor + dt, TURNS * clamp((p - 0.47) / 0.3))
    else heardFor = still ? 0 : Math.max(0, Math.min(heardFor, TURNS) - dt * 3.2)
    const wakes = clamp(heardFor / 0.5), turn = still ? 0 : step(heardFor, WAKES, TURNS)
    // One raise during the turn, then he carries on, slowly, for as long as you stay.
    const u = heardFor < TURNS ? 0.44 * clamp((heardFor - WAKES) / (TURNS - WAKES)) : still ? 0.44 : (0.44 + (heardFor - TURNS) / 5.2) % 1
    lift += (raise(u) - lift) * (still ? 1 : 1 - Math.exp(-dt * 12))
    // Below zero he stands taller than usual: a breath in as he hears it.
    const stiff = (STRONG ? 0 : 1 - ease(wakes)) - (still ? 0 : 0.5 * Math.sin(Math.PI * clamp((heardFor - 0.2) / 1.1)))
    const high = m ? 4.9 : 2.75, x = m ? 0.5 : 0.7, feet = m ? 0.95 : 0.88
    shot = { act: 'side_arm_raise', side: 'right', who: FATHER, k: lift, stiff, smile: 0.4 * step(heardFor, 0.3, 1), az: mix(-24, 8, step(p, 0.1, 0.95)) + 360 * turn, el: 7 + 9 * Math.sin(Math.PI * turn), tall: high * (1 - (m ? 0.06 : 0.12) * Math.sin(Math.PI * turn)), x, feet, fade: step(p, 0, 0.05), floor: null }
    const say = heardFor < WAKES ? '' : u < 0.48 ? 'Raise' : u < 0.92 ? 'Lower' : ''
    const sp = $('.spoken', s); if (sp.textContent !== say) { sp.textContent = say; sp.classList.remove('pop'); void sp.offsetWidth; if (say) sp.classList.add('pop') }
    // The line of sound leaves the sheet, becomes the ring, and comes back when he has turned.
    voice(step(p, 0.42, 0.48), 1 - step(turn, 0.04, 0.3) * (1 - step(heardFor, TURNS, TURNS + 0.4)), T, m, say ? (u < 0.48 ? u / 0.45 : (u - 0.48) / 0.44) : p > 0.44 ? (T * 0.8) % 1 : -1)
    halo(still ? 0 : step(heardFor, WAKES - 0.1, WAKES + 0.2) * (1 - step(heardFor, TURNS - 0.25, TURNS + 0.35)), T, turn, x * innerWidth, feet * innerHeight, innerHeight / high)
  }
  if (P.how! > -0.05 && P.how! < 1.4) {
    const p = P.how!, s = $('#how'), into = step(p, -0.02, 0.13)
    const at = step(p, 0.3, 0.42) + step(p, 0.6, 0.72)
    $('.reel', s).style.transform = `translateX(${(-at * 100) / 3}%)`
    const tilt = Math.sin(at * Math.PI) ** 2 * (at % 1 < 0.5 ? 1 : 1)
    $('.phone', s).style.transform = `translateX(${(1 - into) * 80}vw) rotateY(${still ? 0 : mix(-16, 16, at / 2) + tilt * 14}deg) rotateZ(${mix(3, -3, at / 2)}deg)`
    $$('ol li', s).forEach((l, i) => l.classList.toggle('on', Math.round(at) === i))
    
  }
  // The fifty pictures come two scenes early, so that nobody meets empty circles.
  if (!dealt && P.sheet! > 0) { dealt = true; for (const c of cards) c.querySelector('img')!.loading = 'eager' }
  if (!fetched && P.how! > -0.2) fetchMap()
  if (P.ruko! > -0.05 && P.ruko! < 1.4) {
    const p = P.ruko!, into = step(p, 0.13, 0.22), s = $('#ruko')
    if (!stopped) {
      ran += still ? 0 : dt
      $('.spin').style.transform = `rotate(${ran * 7}deg)`
      const n = Math.floor(ran / 2.4)
      if (n !== said) { said = n; const l = $('.line', s); l.innerHTML = CUES[n % 4]!; l.classList.remove('flip'); void l.offsetWidth; l.classList.add('flip') }
    }
    if (p > 0.15) shot = { act: 'squat', side: 'both', who: FATHER, k: raise(ran / 9.6 + 0.0) , az: mix(52, 90, into), el: 5, tall: m ? 3.9 : 2.6, feet: m ? 0.715 : 0.9, fade: into * (1 - clears('wheel')), floor: null }
  } else if (stopped) stop.click()
  if (P.wheel! > -0.05 && P.wheel! < 1.4) {
    const p = P.wheel!, into = step(p, -0.02, 0.2), s = $('#wheel')
    if (!still && drag === null && picked === null) spinTo -= speed * 0.16
    if (Math.abs(speed) > 0.004) picked = null
    spin += (spinTo - spin) * (1 - Math.exp(-dt * 7))
    const mid = innerHeight * (m ? 0.575 : 0.54), title = m ? (innerHeight < 700 ? 158 : 175) : 78
    // The wheel stays below the title, or below the menu bar on a wide screen, however short the screen is.
    // On a wide screen it also leaves room for the text on both sides, and where it is large the text moves outwards.
    const text = Math.min(250, innerWidth * 0.18), half = innerWidth / 2
    const R = Math.min(m ? innerWidth * 0.84 : (half - 32 - text - 16) / 1.12, innerHeight * (m ? (innerWidth > 760 ? 0.3 : 0.335) : 0.385), (mid - title) / (m ? 1.13 : 1.2)), R2 = R * (m ? 0.74 : 0.765)
    s.style.setProperty('--side', `${Math.max(32, Math.min(half - 600, half - R * 1.15 - 24 - text)).toFixed(1)}px`)
    let near_ = 9, best = 0
    const spread = mix(0.3, 1, into)
    s.style.setProperty('--card-size', `${(R * 0.213 * BIG).toFixed(1)}px`)
    // While one card is large, the others give way: along its own ring, away from it on the other ring, and by getting a little smaller.
    const near1 = drag === null ? cards.findIndex((c, i) => i === over_ || (i !== chosen && c === document.activeElement && c.matches(':focus-visible'))) : -1
    slide(0, OUT); slide(OUT, LIST.length)
    const grown = sizes.map((z, j) => ({ j, g: (z - 1) / (BIG - 1), v: turnOf(j, spin + (1 - into) * 0.3) + slid[j]! })).filter((x) => x.g > 0.01)
    cards.forEach((c, i) => {
      const v = turnOf(i, spin + (1 - into) * 0.3)
      let push = 0
      for (const x of grown) push += x.j === i ? 0.025 * x.g : (x.j < OUT) !== (i < OUT) ? 0.06 * x.g * Math.exp(-(((top(v + slid[i]! - x.v) * 2 * Math.PI) / 0.3) ** 2)) : 0
      const a = (v + slid[i]!) * 2 * Math.PI - Math.PI / 2, r = ((i < OUT ? R : R2) + (i < OUT ? push : -push) * R) * spread
      if (i < OUT) { const d = top(v); if (d < near_) { near_ = d; best = i } }
      const look = i === near1, to = look ? BIG : (i === chosen ? 1.22 : 1) * (near1 < 0 ? 1 : 0.93)
      sizes[i]! += (to - sizes[i]!) * (still ? 1 : 1 - Math.exp(-dt * 10))
      c.style.zIndex = look ? '4' : ''
      c.style.transform = `translate3d(${(Math.cos(a) * r).toFixed(1)}px,${(Math.sin(a) * r).toFixed(1)}px,0) scale(${(sizes[i]! / BIG).toFixed(4)})`
    })
    if (picked !== null) best = picked
    if (best !== chosen) { const old = cards[chosen]!, c = cards[best]!; old.classList.remove('on'); old.tabIndex = -1; old.setAttribute('aria-pressed', 'false'); chosen = best; chosenAt = now; c.classList.add('on'); c.tabIndex = 0; c.setAttribute('aria-pressed', 'true') }
    cards[chosen]!.classList.add('on')
    // Building a moving person takes a moment, so that waits until the wheel and the page are both at rest.
    if (Math.abs(scrollY - y) > 1 || Math.abs(spinTo - spin) > 0.002 || drag !== null) busy = now
    waiting = p > 0.17 && now - Math.max(busy, chosenAt) < 260
    const c = LIST[chosen]!, D = R2 * 1.36, cx = m ? innerWidth / 2 : innerWidth / 2, cy = mid
    backs[5]!.style.setProperty('--d', `${D}px`)
    if (now - chosenAt > 180) $('.which b', s).textContent = c.name
    // The still picture of the newly chosen one is on its card already, so the big one can wait until the wheel rests.
    // The man from the scene before is gone, also while the wheel is still waiting for its own person.
    if (p > 0.17) shot = null
    if (p > 0.17 && !waiting) shot = { act: c.id as MoveId, side: c.side, who: c.who, k: still ? 1 : raise((now - chosenAt) / 4200), box: { x: cx - D / 2, y: cy - D / 2, w: D, h: D }, fade: step(p, 0.17, 0.22) * step((now - chosenAt) / 1000, 0.18, 0.5) }
  }
  // One sway for everything that hangs: it moves with the scroll and settles by itself.
  if (P.langs! > -0.05 && P.honest! < 1.4) { swaySpeed += (-sway * 34 - swaySpeed * 3.2 + clamp(speed * 60, -3, 3) * 26) * dt; sway += swaySpeed * dt }
  /** How far along the wall we have moved, from the languages at 0 to the limits at 1. */
  const pan = still ? (P.honest! < OPENS.honest! ? 0 : 1) : step(P.honest!, -0.02, OPENS.honest!)
  if (P.langs! > -0.05 && P.langs! < 1.4) {
    const p = P.langs!, into = step(p, 0.16, 0.24)
    if (!WALL && !MAP && now - tongueHeld > 6000) speakIn(clamp(Math.floor(((p - 0.08) / 0.82) * TONGUES.length), 0, TONGUES.length - 1))
    const low = innerHeight < 480
    if (WALL) {
      // The boards stop for a moment, one after the other, and pass behind him.
      const f = clamp((p - FIRST) / (LAST - FIRST)) * (TONGUES.length - 1), n = Math.round(f), at = n + 4 * (f - n) ** 3
      const W = m ? Math.min(innerWidth * 0.74, innerHeight * 0.345) : Math.min(innerWidth * 0.34, innerHeight * 0.6, 520), gap = m ? W * 1.14 : Math.max(W * 1.14, innerWidth * 0.56), b = backs[6]!
      speakIn(n)
      b.style.setProperty('--w', `${W.toFixed(1)}px`); b.style.setProperty('--pan', pan.toFixed(4))
      $('.track', b).style.transform = `translate3d(${(innerWidth * ((m ? 0.5 : 0.66) - pan * PAN) - at * gap).toFixed(1)}px,0,0)`
      boards.forEach((x, i) => { x.style.transform = `translateX(${(i * gap).toFixed(1)}px) rotate(${still ? 0 : (clamp(sway * (1 - (i % 3) * 0.2), -8, 8) + [-0.8, 0.6, -0.3][i % 3]!).toFixed(2)}deg) scale(${(1 - 0.16 * clamp(Math.abs(i - at))).toFixed(3)})` })
      $('#langs h2').style.transform = pan ? `translateX(${-pan * PAN * 100}vw)` : ''
    }
    if (MAP) {
      const b = backs[6]!, f = clamp((p - FIRST) / (LAST - FIRST)) * (STOPS.length - 1), n = Math.round(f), r = f - n, on = Math.abs(r) < 0.27, sink = ebbs ? clamp(step(P.honest!, -0.02, OPENS.honest!) / 0.62) ** 1.6 * innerHeight * 0.32 : 0
      // The map keeps its shape and takes the room that the words leave.
      const W = m ? Math.min(innerWidth * 1.02, innerHeight * 0.5) : Math.min(innerHeight * (low ? 0.92 : 0.98), innerWidth * 0.6), H = (W * 790) / 900
      const words = innerWidth - Math.max(32, innerWidth / 2 - 600) - Math.min(430, innerWidth * 0.35)
      const left = m ? (innerWidth - W) / 2 + W * 0.02 : Math.max(innerWidth * 0.015, Math.min(innerWidth / 2 - 640, words - 24 - W)), top = m ? (innerHeight < 700 ? 150 : innerWidth > 599 ? innerHeight * 0.17 : 186) : low ? innerHeight - H + 4 : (innerHeight - H) / 2 + innerHeight * 0.045
      b.style.setProperty('--mw', `${W.toFixed(1)}px`); b.style.setProperty('--mx', `${left.toFixed(1)}px`); b.style.setProperty('--my', `${top.toFixed(1)}px`)
      const up = W * 0.045
      states.forEach((e, i) => {
        const to = i === n && on ? 1 : 0
        ups[i]! += (to - ups[i]!) * (still ? 1 : 1 - Math.exp(-dt * (to > ups[i]! ? 9 : 7)))
        if (e) { raiseState(e, ups[i]!, up); e.style.zIndex = i === n ? '2' : '1' }
        if (owns[i]) owns[i]!.style.opacity = (i === n ? 1 - clamp(ups[i]! * 2) : 1).toFixed(2)
      })
      tell(n)
      const M = $('.map', b), rise = still ? 0 : 1 - step(p, 0.02, 0.2)
      // The country comes up out of the water as the tide comes in.
      M.style.transform = rise ? `translateY(${(rise * 16).toFixed(2)}vh)` : sink ? `translateY(${sink.toFixed(1)}px)` : ''
      $('.say', b).style.transform = $('#langs h2').style.transform = $('#langs .lead').style.transform = sink ? `translateY(${sink.toFixed(1)}px)` : ''
      if (WALKS && p > 0.17) {
        // He waits in a state while the page is near its stop, and walks to the next one in between.
        const i0 = r >= 0 ? n : n - 1, u = still ? Math.round(r >= 0 ? r : 1 + r) : ease(clamp(((r >= 0 ? r : 1 + r) - 0.2) / 0.6)), a = STOPS[i0]!.at, z = STOPS[Math.min(STOPS.length - 1, i0 + 1)]!.at
        const mx = mix(a[0], z[0], u), my = mix(a[1], z[1], u), dx = mx - px, dy = my - py, far = Math.hypot(dx, dy / 0.78)
        px = mx; py = my
        const tall = H * (m ? 0.225 : 0.22), moving = far > 0.02 && far < 60
        // One stride covers 0.8 of his height, so his feet do not slide.
        if (far < 200) stride += (far * (W / 900)) / (tall * 0.62)
        walks += ((moving ? 1 : 0) - walks) * (still ? 1 : 1 - Math.exp(-dt * (moving ? 10 : 6)))
        const want = moving ? Math.atan2(dx, dy / 0.78) / (Math.PI / 180) : 0, turn = ((((want - facing + 180) % 360) + 360) % 360) - 180
        facing += turn * (still ? 1 : 1 - Math.exp(-dt * 9))
        const lifted = STOPS[n]!.box ? ups[n]! * up : 0
        const X = left + (mx / 900) * W, Y = top + (my / 790) * H - lifted + sink
        shot = { act: 'side_arm_raise', side: 'right', who: FATHER, k: (still ? 1 : raise(T / 4.6)) * (1 - walks), stride, walks, glow: 0, az: facing, el: 26, tall: (1.74 * innerHeight) / tall, feet: Y / innerHeight, x: X / innerWidth, fade: into }
      }
    } else if (p > 0.17) shot = { act: 'side_arm_raise', side: 'right', who: FATHER, k: still ? 1 : raise(T / 4.6), az: mix(-10, 10, clamp(p)), el: WALL ? 4 : 6, tall: WALL ? (m ? 4.5 : low ? 3.3 : 2.95) : m ? 4.3 : low ? 3.5 : 3.15, feet: WALL ? 0.95 : m ? 0.8 : low ? 0.76 : 0.83, x: WALL ? (m ? 0.5 : 0.27) - pan * PAN : 0.5, fade: into }
  }
  if (P.honest! > -0.05 && P.honest! < 1.4) {
    const p = P.honest!, s = $('#honest')
    // The rope comes down with its garland and all three notices, as one piece, and is pulled up again before the ending.
    if (MAP) {
      const d = still ? 1 : clamp((pan - 0.4) / 0.5), off = still ? 0 : step(P.end!, -0.02, OPENS.end! * 0.62) ** 2
      const at = (-((1 - d) ** 2) * (1 + 2.4 * d) + (d < 1 ? Math.sin(d * Math.PI) * 0.035 : 0) - off) * 112
      for (const e of [$('ul', s), $('.rope', backs[7]!)]) e.style.transform = at ? `translateY(${at.toFixed(2)}vh)` : ''
      $('h2', s).style.opacity = still ? '' : (step(pan, 0.84, 1) * (1 - step(off, 0, 0.35))).toFixed(3)
      for (const e of [$('.plaster', backs[7]!), $('.props', backs[7]!)]) e.style.transform = off ? `translateY(${(off * 26).toFixed(2)}vh)` : ''
    }
    if (WALL) { const far = (1 - pan) * PAN * 100; for (const e of [$('h2', s), $('ul', s), $('.props', s)]) e.style.transform = far && !still ? `translateX(${far}vw)` : '' }
    $$('li', s).forEach((l, i) => { const on = WALL || MAP ? 1 : step(p, 0.04 + i * 0.05, 0.2 + i * 0.05), swing = MAP && !still ? 5 * Math.sin((pan - 0.4) * 17 + i * 0.7) * step(pan, 0.4, 0.55) * (1 - step(pan, 0.7, 1)) : 0; l.style.transform = `translateX(${(1 - on) * (70 + i * 20)}vw) rotate(${still ? 0 : clamp(sway * (1 - i * 0.14), -9, 9) + swing + [-1.6, 0.8, -0.7][i]!}deg)` })
  }
  if (P.end! > -0.05) {
    const p = clamp(P.end!), into = step(p, 0.05, 0.12), rise = still ? 1 : step(p, 0.16, 0.88), s = $('#end')
    if (p > 0.05) shot = { act: 'side_arm_raise', side: 'right', who: FATHER, glow: STRONG ? 1 : 0, k: STRONG ? 0 : step(p, 0.2, 0.62), az: mix(0, 34, rise), el: mix(8, 56, rise), tall: mix(m ? 3.9 : 2.8, m ? 8.8 : innerHeight < 480 ? 10.2 : 7.3, rise), feet: mix(0.86, m ? 0.53 : 0.555, rise), x: mix(0.5, m ? 0.5 : 0.5, rise), kolam: [1, step(p, 0.12, 0.36), step(p, 0.22, 0.58), step(p, 0.4, 0.76), step(p, 0.56, 0.95)], floor: css['--floor'], fade: into }
    show($('h2', s), step(p, 0.55, 0.78)); show($('p', s), step(p, 0.66, 0.86)); show($('footer', s), step(p, 0.75, 0.95))
  }

  // Once a section has fully opened, the person from the one before is gone.
  if (P.how! >= OPENS.how! && P.ruko! <= 0.15) shot = null
  if (P.honest! >= OPENS.honest! && P.end! <= 0.05) shot = null
  // Until the chosen person has loaded, the wheel's centre shows their picture.
  const there = !!stage && (shot ? stage.draw(shot, stopped ? 0 : now, still || stopped) : (stage.clear(), !waiting))
  backs[5]!.style.setProperty('--pic', (there && shot?.box && shot.fade! > 0.98) || P.wheel! < -0.05 ? 'none' : `url("${cards[chosen]!.querySelector('img')!.src}")`)
  if (stage && shot && there && P.hero! < 0.3) {
    shoulder = stage.where('upperarm01.R')
    const h = stage.where('wrist.R')
    if (h) hand.style.transform = `translate(${h.x}px,${h.y}px)`
  }
  const dark = P.ruko! > 0.1 && P.wheel! < 0.1
  document.documentElement.classList.toggle('dark', dark)
  requestAnimationFrame(frame)
}

/** A steady made-up number from 0 to 1 for every whole `n`. */
const loud = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v) }
/**
 * The voice on its way from the sheet to his ear, as upright bars, like a voice note. The bars travel towards him,
 * and swell each time a word is spoken. `word` runs from 0 to 1 through the word, and is below 0 in silence.
 */
function voice(on: number, seen: number, T: number, m: boolean, word: number) {
  const svg = $<SVGSVGElement>('.wave') as unknown as SVGSVGElement, [soft, strong] = [...svg.children] as SVGPathElement[]
  svg.style.opacity = String(on * seen)
  if (on * seen < 0.01) return
  const lit = $('.lit').getBoundingClientRect(), room = innerWidth * 0.628 - lit.right - 26, n = m ? 17 : Math.max(5, Math.min(26, Math.floor(room / 9))), gap = m ? 7.5 : Math.min(13, room / n)
  const x0 = m ? 26 : lit.right + 26, y0 = m ? innerHeight * 0.745 : lit.top + lit.height / 2, y1 = m ? y0 : y0 - innerHeight * 0.02
  const said = word < 0 ? 0 : Math.sin(Math.PI * Math.min(1, word * 1.15)) ** 0.6, tall = m ? 32 : 70
  let quiet = '', heard = ''
  for (let i = 0; i < n * on; i++) {
    const t = i / (n - 1), u = i - T * 11, a = Math.floor(u), k = u - a
    // Every third or so is tall, with short ones between, as in real speech.
    const shape = mix(loud(a), loud(a + 1), ease(k)) ** 1.5 * (0.55 + 0.45 * Math.sin(u * 0.55)), ends = Math.min(1, 0.35 + 5 * Math.min(t, 1 - t))
    const h = 2 + tall * ends * (0.09 + 0.91 * said * Math.max(0.1, shape)), x = x0 + i * gap, y = mix(y0, y1, ease(t))
    const bar = `M${x.toFixed(1)} ${(y - h).toFixed(1)}V${(y + h).toFixed(1)}`
    if (word >= 0 && t <= word * 1.5) heard += bar; else quiet += bar
  }
  soft!.setAttribute('d', quiet); strong!.setAttribute('d', heard)
}

/** The voice as a ring round him, at the height of his hand. The far half is behind him and the near half in front. `m` is one metre on the screen. */
function halo(on: number, T: number, turn: number, x: number, feet: number, m: number) {
  const halves = $$('.halo')
  for (const h of halves) h.style.opacity = String(on)
  if (on < 0.01) return
  const up = mix(0.72, 1.4, lift), r = mix(0.5, 0.86, ease(Math.min(1, turn * 2.2))) * (1 + 0.35 * (turn > 0.9 ? 1 - on : 0)), n = 60, d = ['', '']
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * Math.PI, near = Math.sin(a), u = i + T * 9, b = Math.floor(u)
    // The ring closes round him as he turns, starting from the side the voice came from.
    if (((i / n + 0.5) % 1) > turn * 2.4 + 0.08) continue
    const h = (0.012 + 0.085 * mix(loud(b % n), loud((b + 1) % n), ease(u - b)) ** 1.6) * m * (1 + 0.22 * near)
    const px = x + Math.cos(a) * r * m, py = feet - up * m + near * r * m * 0.2
    d[near < 0 ? 0 : 1] += `M${px.toFixed(1)} ${(py - h).toFixed(1)}V${(py + h).toFixed(1)}`
  }
  halves.forEach((h, i) => h.firstElementChild!.setAttribute('d', d[i]!))
}

/** The length of the page depends on the height of the screen, so after a turn or a resize we go back to the same place in the story. */
const resize = () => {
  const span = (i: number, high: number) => (i === scenes.length - 1 ? length(i) - high : length(i))
  const i = Math.max(0, starts.findLastIndex((s) => s <= y)), p = (y - starts[i]!) / span(i, h0)
  measure(); stage?.size()
  y = starts[i]! + p * span(i, innerHeight)
  scrollTo({ top: y, behavior: 'instant' })
}
measure()
let w0 = innerWidth, h0 = innerHeight
// A phone's address bar changes the height while scrolling. That must not make the page jump.
addEventListener('resize', () => { if (innerWidth === w0 && Math.abs(innerHeight - h0) < 130 && narrow()) { stage?.size(); return } resize(); w0 = innerWidth; h0 = innerHeight })
if (location.hash) requestAnimationFrame(() => goTo(location.hash.slice(1), false))
requestAnimationFrame(frame)
// For checking the page in tests.
Object.assign(window, { swasth: { at: (id: string, p: number) => { const i = scenes.findIndex((s) => s.id === id); scrollTo({ top: starts[i]! + p * (i === scenes.length - 1 ? length(i) - innerHeight : length(i)), behavior: 'instant' }) }, settled: () => Math.abs(y - scrollY) < 1 } })
