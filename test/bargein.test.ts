import { expect, it } from 'vitest'
import { BargeIn, loudness } from '../src/shared/bargein.ts'

const feed = (b: BargeIn, levels: number[], prompt: string | null = 'p') => levels.map((l) => b.frame(l, prompt))
const flat = (l: number, n: number) => Array<number>(n).fill(l)
const learned = () => { const b = new BargeIn(); feed(b, flat(400, 10)); return b }

it('goes quiet as soon as someone is louder than our own echo, then carries on', () => {
  const b = learned()
  expect(b.frame(1500, 'p')).toBe('hold')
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
  expect(echo.frame(900, 'p')).toBeNull()
  const voice = learned()
  feed(voice, [900, ...flat(900, 5), ...flat(20, 12)])
  expect(voice.frame(900, 'p')).toBe('hold')
})
it('cannot stutter one prompt for ever, or stay quiet for ever', () => {
  const b = learned()
  const acts = feed(b, flat(5000, 400))
  expect(acts.filter((a) => a === 'hold').length).toBeLessThanOrEqual(3)
  expect(acts.indexOf('release') - acts.indexOf('hold')).toBeLessThanOrEqual(40)
})
it('measures loudness', () => { expect(loudness(new Int16Array([300, -300]))).toBe(300); expect(loudness(new Int16Array())).toBe(0) })
