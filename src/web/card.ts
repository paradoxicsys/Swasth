import type { SummaryRow } from '../shared/engine.ts'

/** What goes on the picture. The words are already in the user's language. */
export interface Card { title: string; when: string; tally: string; of: string; pain: string | null; rows: { name: string; outcome: SummaryRow['outcome']; result: string; detail: string }[]; notes: string | null; foot: string }

const W = 1080, PAD = 72, INNER = W - PAD * 2
const FAR_FONTS = "'Noto Sans Kannada Variable', 'Noto Sans Tamil Variable', 'Noto Sans Telugu Variable', 'Noto Sans Bengali Variable', 'Noto Sans Gujarati Variable', 'Noto Sans Malayalam Variable', 'Noto Sans Gurmukhi Variable', 'Noto Sans Oriya Variable'"
export const SANS = `-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Noto Sans Devanagari Variable', ${FAR_FONTS}, sans-serif`, SERIF = `'Instrument Serif', 'Tiro Devanagari Hindi', ${FAR_FONTS}, serif`
export const INK = '#331426', QUIET = '#664d5b', PLUM = '#7b2460', RED = '#8f1a24'

/** Breaks text into lines, and a word that is wider than a line into pieces, so nothing is ever cut off. */
export function wrap(text: string, width: number, measure: (s: string) => number): string[] {
  const lines: string[] = []
  for (const para of text.split('\n')) {
    let line = ''
    for (let word of para.split(/\s+/).filter(Boolean)) {
      if (measure(line ? `${line} ${word}` : word) <= width) { line = line ? `${line} ${word}` : word; continue }
      if (line) lines.push(line)
      while (measure(word) > width) {
        // Whole letters only: a Hindi vowel sign must stay with its consonant.
        const letters = [...new Intl.Segmenter('hi', { granularity: 'grapheme' }).segment(word)].map((s) => s.segment)
        let n = 1
        while (n < letters.length && measure(letters.slice(0, n + 1).join('')) <= width) n++
        if (n >= letters.length) break
        lines.push(letters.slice(0, n).join(''))
        word = letters.slice(n).join('')
      }
      line = word
    }
    if (line) lines.push(line)
  }
  return lines
}

/** Draws the summary as a PNG on this phone. Nothing is sent anywhere. */
export async function cardPicture(card: Card): Promise<Blob> {
  const canvas = document.createElement('canvas')
  const c = canvas.getContext('2d')!
  const all = JSON.stringify(card)
  await Promise.all([`400 80px ${SERIF}`, `400 32px ${SANS}`, `700 40px ${SANS}`].map((f) => document.fonts.load(f, all)))

  const text = (s: string, font: string, colour: string, x: number, y: number, width: number, step: number, draw: boolean) => {
    c.font = font
    const lines = wrap(s, width, (t) => c.measureText(t).width)
    if (draw) { c.fillStyle = colour; lines.forEach((l, i) => c.fillText(l, x, y + step * (i + 0.76))) }
    return y + step * lines.length
  }
  const box = (x: number, y: number, w: number, h: number, colour: string, r = 36) => { c.fillStyle = colour; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill() }

  // Laid out twice: once to learn how tall the picture is, then for real.
  const lay = (draw: boolean): number => {
    let y = PAD
    y = text('Swasth', `700 34px ${SANS}`, PLUM, PAD, y, INNER, 46, draw) + 22
    y = text(card.title, `400 84px ${SERIF}`, INK, PAD, y, INNER, 92, draw) + 8
    y = text(card.when, `500 32px ${SANS}`, QUIET, PAD, y, INNER, 46, draw) + 30
    if (card.pain) {
      const h = text(card.pain, `600 34px ${SANS}`, RED, 0, 0, INNER - 64, 48, false) + 52
      if (draw) { box(PAD, y, INNER, h, '#fbe4e4'); text(card.pain, `600 34px ${SANS}`, RED, PAD + 32, y + 26, INNER - 64, 48, true) }
      y += h + 30
    }
    c.font = `700 116px ${SANS}`
    const wide = c.measureText(card.tally).width
    if (draw) { c.fillStyle = PLUM; c.fillText(card.tally, PAD, y + 100); c.font = `600 38px ${SANS}`; c.fillStyle = INK; c.fillText(card.of, PAD + wide + 20, y + 100) }
    y += 146
    for (const r of card.rows) {
      const inside = (top: number, go: boolean) => {
        const x = PAD + 118, w = INNER - 150
        let to = text(r.name, `700 38px ${SANS}`, INK, x, top, w, 50, go)
        to = text(r.result, `600 32px ${SANS}`, r.outcome === 'stopped_pain' ? RED : r.outcome === 'completed' ? PLUM : QUIET, x, to, w, 44, go)
        return r.detail ? text(r.detail, `400 28px ${SANS}`, QUIET, x, to + 4, w, 40, go) : to
      }
      const h = inside(0, false) + 60
      if (draw) {
        box(PAD, y, INNER, h, '#ffffff')
        const at = { x: PAD + 62, y: y + 66 }
        c.fillStyle = r.outcome === 'stopped_pain' ? '#b8232f' : r.outcome === 'completed' ? PLUM : '#f0d6c0'
        c.beginPath(); c.arc(at.x, at.y, 30, 0, Math.PI * 2); c.fill()
        c.strokeStyle = r.outcome === 'stopped_pain' || r.outcome === 'completed' ? '#ffffff' : INK
        c.lineWidth = 6; c.lineCap = c.lineJoin = 'round'; c.beginPath()
        if (r.outcome === 'completed') { c.moveTo(at.x - 13, at.y + 1); c.lineTo(at.x - 3, at.y + 11); c.lineTo(at.x + 14, at.y - 10) }
        else if (r.outcome === 'stopped_pain') { c.moveTo(at.x, at.y - 14); c.lineTo(at.x, at.y + 3); c.moveTo(at.x, at.y + 14); c.lineTo(at.x, at.y + 14.1) }
        else { c.moveTo(at.x - 11, at.y); c.lineTo(at.x + 11, at.y) }
        c.stroke()
        inside(y + 30, true)
      }
      y += h + 20
    }
    if (card.notes) y = text(card.notes, `500 32px ${SANS}`, INK, PAD, y + 16, INNER, 46, draw)
    return text(card.foot, `400 27px ${SANS}`, QUIET, PAD, y + 26, INNER, 38, draw) + PAD
  }
  const height = Math.ceil(lay(false))
  canvas.width = W
  canvas.height = height
  const air = c.createLinearGradient(0, 0, 0, height)
  air.addColorStop(0, '#ffdcc0'); air.addColorStop(0.45, '#ffeddd'); air.addColorStop(1, '#fff8f1')
  c.fillStyle = air
  c.fillRect(0, 0, W, height)
  lay(true)
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('no picture'))), 'image/png'))
}
