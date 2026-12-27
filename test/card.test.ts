import { expect, it } from 'vitest'
import { wrap } from '../src/web/card.ts'

const measure = (s: string) => s.length
it('wraps long names and notes without losing a letter', () => {
  expect(wrap('Straight leg raise', 9, measure)).toEqual(['Straight', 'leg raise'])
  const long = 'दर्दहोरहाहैबहुतज़्यादा'
  const lines = wrap(`ab ${long} cd`, 6, measure)
  expect(lines.join('').replace(/ /g, '')).toBe(`ab${long}cd`)
  for (const l of lines) expect(l).not.toMatch(/^\p{M}/u)
})
it('keeps the lines the user typed', () => { expect(wrap('one\ntwo', 20, measure)).toEqual(['one', 'two']) })
