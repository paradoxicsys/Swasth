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
