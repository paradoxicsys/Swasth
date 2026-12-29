import { QUIET, INK, PLUM, RED, SANS, SERIF, wrap } from './card.ts'
import type { DayState } from './days.ts'

/** A report of many days. The words are already in the user's language. */
export interface PlanCard {
  title: string; when: string
  counts: { is: DayState; n: number; name: string }[]
  weekdays: string[]
  months: { name: string; days: ({ n: number; is: DayState | null; share: number; planned: boolean } | null)[] }[]
  /** Each day somebody stopped for pain, with the exercise. */
  pain: string[]
  rows: { name: string; amounts: string; result: string; share: number }[]
  foot: string
}

const W = 1080, PAD = 72, INNER = W - PAD * 2, CELL = (INNER - 48) / 7, TALL = 104

/** Draws the calendar and the exercises as a PNG on this phone. Nothing is sent anywhere. */
export async function planPicture(card: PlanCard): Promise<Blob> {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d')!, all = JSON.stringify(card)
  await Promise.all([`400 80px ${SERIF}`, `400 32px ${SANS}`, `700 40px ${SANS}`].map((f) => document.fonts.load(f, all)))
  const text = (s: string, font: string, colour: string, x: number, y: number, width: number, step: number, draw: boolean) => {
    c.font = font
    const lines = wrap(s, width, (t) => c.measureText(t).width)
    if (draw) { c.fillStyle = colour; lines.forEach((l, i) => c.fillText(l, x, y + step * (i + .76))) }
    return y + step * lines.length
  }
  const box = (x: number, y: number, w: number, h: number, colour: string, r: number | number[] = 36) => { c.fillStyle = colour; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill() }
  const disc = (x: number, y: number, r: number, colour: string) => { c.fillStyle = colour; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill() }
  /** The same rounds as on the screen: each state has its own shape, so it can be told in a black and white print. */
  const round = (x: number, y: number, r: number, is: DayState | null, share: number, planned: boolean) => {
    if (is === 'done') disc(x, y, r, '#ffc69c'); else if (is === 'hurt') disc(x, y, r, '#ffc3d0'); else if (is === 'part') disc(x, y, r, '#fff3e8'); else if (planned) disc(x, y, r, '#fde6d3')
    c.lineCap = c.lineJoin = 'round'
    if (is === 'part') { c.lineWidth = r * .14; for (const [colour, to] of [['#f0c8a8', 1], ['#e07a35', share]] as const) { if (!to) continue; c.strokeStyle = colour; c.beginPath(); c.arc(x, y, r * .93, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * to); c.stroke() } }
    if (is === 'done' || is === 'hurt') {
      const mx = x + r * .75, my = y + r * .72, s = r * .4
      disc(mx, my, s, is === 'done' ? '#1d6b4a' : '#b8232f'); c.strokeStyle = '#fff'; c.lineWidth = s * .24; c.beginPath()
      if (is === 'done') { c.moveTo(mx - s * .42, my + s * .04); c.lineTo(mx - s * .1, my + s * .36); c.lineTo(mx + s * .46, my - s * .32) } else { c.moveTo(mx, my - s * .5); c.lineTo(mx, my + s * .1); c.moveTo(mx, my + s * .5); c.lineTo(mx, my + s * .51) }
      c.stroke()
    }
  }
  const middle = (s: string, font: string, colour: string, x: number, y: number) => { c.font = font; c.fillStyle = colour; c.textAlign = 'center'; c.fillText(s, x, y); c.textAlign = 'left' }

  // Laid out twice: once to learn how tall the picture is, then for real.
  const lay = (draw: boolean): number => {
    let y = PAD
    y = text('Swasth', `700 34px ${SANS}`, PLUM, PAD, y, INNER, 46, draw) + 18
    y = text(card.title, `400 80px ${SERIF}`, INK, PAD, y, INNER, 90, draw) + 6
    y = text(card.when, `500 32px ${SANS}`, QUIET, PAD, y, INNER, 46, draw) + 30
    const third = (INNER - 40) / 3, tall = Math.max(...card.counts.map((k) => text(k.name, `600 28px ${SANS}`, QUIET, 0, 0, third - 48, 38, false))) + 126
    card.counts.forEach((k, i) => {
      const x = PAD + i * (third + 20)
      if (draw) { box(x, y, third, tall, '#ffffff', 30); c.font = `700 68px ${SANS}`; c.fillStyle = k.is === 'hurt' && k.n ? RED : INK; c.fillText(String(k.n), x + 24, y + 80); round(x + third - 60, y + 58, 26, k.is, .5, false); text(k.name, `600 28px ${SANS}`, QUIET, x + 24, y + 100, third - 48, 38, true) }
    })
    y += tall + 28
    for (const m of card.months) {
      const weeks = Math.ceil(m.days.length / 7), h = 92 + 64 + weeks * TALL + 20
      if (draw) {
        box(PAD, y, INNER, h, '#ffffff'); box(PAD, y, INNER, 92, '#b14a27', [36, 36, 0, 0]); text(m.name, `400 48px ${SERIF}`, '#ffffff', PAD + 36, y + 18, INNER - 72, 56, true)
        const at = (i: number) => PAD + 24 + CELL * (i % 7 + .5)
        card.weekdays.forEach((d, i) => middle(d, `600 27px ${SANS}`, '#b14a27', at(i), y + 92 + 44))
        for (let w = 0; w < weeks; w++) { c.fillStyle = '#f0d6c0'; c.fillRect(PAD + 24, y + 156 + w * TALL, INNER - 48, 2) }
        m.days.forEach((d, i) => { if (!d) return; const cy = y + 156 + TALL * (Math.floor(i / 7) + .5); round(at(i), cy, 38, d.is, d.share, d.planned); middle(String(d.n), `${d.is ? 700 : 400} 32px ${SANS}`, d.is === 'hurt' ? RED : d.is || d.planned ? INK : '#7d6470', at(i), cy + 11) })
      }
      y += h + 24
    }
    if (card.pain.length) {
      const s = card.pain.join('\n'), h = text(s, `600 32px ${SANS}`, RED, 0, 0, INNER - 64, 46, false) + 48
      if (draw) { box(PAD, y, INNER, h, '#fbe4e4'); text(s, `600 32px ${SANS}`, RED, PAD + 32, y + 24, INNER - 64, 46, true) }
      y += h + 24
    }
    for (const r of card.rows) {
      const inside = (top: number, go: boolean) => {
        let to = text(r.name, `700 36px ${SANS}`, INK, PAD + 32, top, INNER - 64, 48, go)
        if (r.amounts) to = text(r.amounts, `400 28px ${SANS}`, QUIET, PAD + 32, to, INNER - 64, 40, go)
        return text(r.result, `600 30px ${SANS}`, PLUM, PAD + 32, to, INNER - 64, 42, go)
      }
      const h = inside(0, false) + 72
      if (draw) { box(PAD, y, INNER, h, '#ffffff'); inside(y + 24, true); box(PAD + 32, y + h - 34, INNER - 64, 12, '#f8dfcb', 6); if (r.share) box(PAD + 32, y + h - 34, Math.max(12, (INNER - 64) * r.share), 12, '#e07a35', 6) }
      y += h + 18
    }
    return text(card.foot, `400 27px ${SANS}`, QUIET, PAD, y + 20, INNER, 38, draw) + PAD
  }
  const height = Math.ceil(lay(false))
  canvas.width = W; canvas.height = height
  const air = c.createLinearGradient(0, 0, 0, height)
  air.addColorStop(0, '#ffdcc0'); air.addColorStop(.45, '#ffeddd'); air.addColorStop(1, '#fff8f1')
  c.fillStyle = air; c.fillRect(0, 0, W, height)
  lay(true)
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('no picture'))), 'image/png'))
}
