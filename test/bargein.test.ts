import { expect, it } from 'vitest'
import { BargeIn, loudness } from '../src/shared/bargein.ts'

const feed = (b: BargeIn, levels: number[], prompt: number | null = 1) => levels.map((l) => b.frame(l, prompt))
const flat = (l: number, n: number) => Array<number>(n).fill(l)
const learned = () => { const b = new BargeIn(); feed(b, flat(400, 10)); return b }

it('goes quiet as soon as someone is louder than our own echo, then carries on', () => {
  const b = learned()
  expect(b.frame(1500, 1)).toBe('hold')
  const after = feed(b, [...flat(1500, 5), ...flat(20, 20)])
  expect(after.indexOf('release')).toBe(16)
})
it('ignores its own steady echo, and a quiet room', () => {
  expect(feed(learned(), flat(500, 100)).some(Boolean)).toBe(false)
  expect(feed(new BargeIn(), flat(100, 100)).some(Boolean)).toBe(false)
})
it('does nothing while the app is silent', () => {
  expect(feed(learned(), flat(3000, 20), null).some(Boolean)).toBe(false)
})
it('learns from a needless pause, but not from a real voice', () => {
  const echo = learned()
  feed(echo, [900, ...flat(20, 12)])
  expect(echo.frame(900, 1)).toBeNull()
  const voice = learned()
  feed(voice, [900, ...flat(900, 5), ...flat(20, 12)])
  expect(voice.frame(900, 1)).toBe('hold')
})
it('cannot stutter one prompt for ever, or stay quiet for ever', () => {
  const b = learned()
  const acts = feed(b, flat(5000, 400))
  expect(acts.filter((a) => a === 'hold').length).toBeLessThanOrEqual(3)
  expect(acts.indexOf('release') - acts.indexOf('hold')).toBeLessThanOrEqual(40)
})
it('measures loudness', () => { expect(loudness(new Int16Array([300, -300]))).toBe(300); expect(loudness(new Int16Array())).toBe(0) })
it('a knock turns it down only for a moment, a voice until the voice is over', () => {
  const back = (loud: number) => { const b = learned(); return feed(b, [...flat(3000, loud), ...flat(20, 30)]).indexOf('release') - loud }
  expect(back(1)).toBeLessThan(5)
  expect(back(8)).toBeGreaterThan(9)
})
it('where it can only fall silent, a knock does not stop it, and a voice does', () => {
  const b = learned()
  expect([...flat(3000, 2), ...flat(20, 5), 3000, 20, 3000, 20].map((l) => b.frame(l, 1, true, 3)).some(Boolean)).toBe(false)
  expect(flat(3000, 3).map((l) => b.frame(l, 1, true, 3))).toEqual([null, null, 'hold'])
})
it('one bang does not make it deaf to a voice', () => {
  const b = learned()
  feed(b, [20_000, ...flat(20, 10)])
  expect(b.frame(1500, 1)).toBe('hold')
})
it('a television turns it down once in a sentence, not again and again', () => {
  const b = learned()
  expect(feed(b, flat(3000, 200)).filter((a) => a === 'hold').length).toBe(1)
  expect(feed(b, flat(3000, 20), 2).filter((a) => a === 'hold').length).toBe(1)
})
it('turns down again for a voice once a long noise has stopped, also in the same sentence', () => {
  const b = learned()
  expect(feed(b, flat(3000, 60)).filter((a) => a === 'hold').length).toBe(1)
  feed(b, flat(400, 15))
  expect(b.frame(3000, 1)).toBe('hold')
})
it('several knocks in one sentence do not use up its hearing', () => {
  const b = learned()
  for (let i = 0; i < 6; i++) feed(b, [3000, ...flat(20, 10)])
  expect(b.frame(3000, 1)).toBe('hold')
})
it('our own voice, turned down, is not taken for somebody else, and is learned', () => {
  const b = learned()
  // The phone's volume was turned up, so our echo is five times as loud. Turned down, it is 0.3 of that.
  let down = false, holds = 0
  for (let i = 0; i < 120; i++) {
    const act = b.frame(down ? 600 : 2000, 1)
    if (act === 'hold') { down = true; holds++ }
    if (act === 'release') down = false
    expect(b.someone).toBe(false)
  }
  expect(holds).toBe(1)
  expect(b.frame(6000, 1)).toBe('hold')
  feed(b, flat(6000, 6))
  expect(b.someone).toBe(true)
})

/** A room nobody has chosen: other echo, noise and voices each time the tests run. The seed is in the message, to run a failure again. */
it('holds in random rooms', () => {
  const seed = Date.now() % 1e6
  const random = (a: number) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const rooms = 600
  let mistaken = 0, heard = 0, heardAfterTv = 0
  for (let k = 0; k < rooms * 3; k++) {
    const r = random(seed + k * 7919), b = new BargeIn(), kind = k % 3
    const echo = 50 + r() * r() * 3000, louder = r() < 0.3 ? 1.5 + r() * 4 : 1, from = 20 + r() * 60, voice = echo * louder * (1.8 + r() * 3) + 450
    const tv = 50 + Math.floor(r() * 20), at = kind === 0 ? Infinity : kind === 1 ? 40 + Math.floor(r() * 60) : tv + 16 + Math.floor(r() * 20)
    let down = false, someone = false, inTime = false
    for (let i = 0; i < 140; i++) {
      const ours = echo * (i > from ? louder : 1) * (0.35 + 0.65 * r()) * (down ? 0.3 : 1)
      const speaks = i >= at && i < at + 6, others = 100 * r() + (speaks ? voice * (0.7 + 0.3 * r()) : 0) + (kind === 2 && i >= 25 && i < tv ? voice * (0.5 + 0.5 * r()) : 0)
      const act = b.frame(Math.hypot(ours, others), 1)
      if (act) down = act === 'hold'
      if (speaks && i <= at + 2 && down) inTime = true
      someone ||= b.someone
    }
    if (kind === 0) mistaken += Number(someone)
    if (kind === 1) heard += Number(inTime)
    if (kind === 2) heardAfterTv += Number(inTime)
  }
  expect(mistaken / rooms, `our own voice taken for a person, seed ${seed}`).toBeLessThan(0.03)
  expect(heard / rooms, `a voice noticed in time, seed ${seed}`).toBeGreaterThan(0.95)
  expect(heardAfterTv / rooms, `a voice noticed after a television, seed ${seed}`).toBeGreaterThan(0.7)
})
it('a word as short as "start" over our prompt is somebody, and a knock or our own echo is not', () => {
  const after = (loud: number) => { const b = learned(); feed(b, [...flat(3000, loud), ...flat(20, 5)]); return b.someone }
  expect([1, 2, 3].map(after)).toEqual([false, false, false])
  expect([4, 5, 6].map(after)).toEqual([true, true, true])
})
