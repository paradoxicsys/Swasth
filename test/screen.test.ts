import { describe, expect, test } from 'vitest'
import type { Phase } from '../src/shared/engine.ts'
import { ASK_TAP_MS, correctionLeads, isDoubleTap, isSecondTap, SECOND_TAP_MS } from '../src/shared/screen.ts'

describe('a quick second tap on the large button', () => {
  test('is ignored just after Start has become Done', () => {
    expect(isSecondTap(5000, 5000)).toBe(true)
    expect(isSecondTap(5000, 5000 + SECOND_TAP_MS - 1)).toBe(true)
  })
  test('counts again after a second, and on a button that never changed', () => {
    expect(isSecondTap(5000, 5000 + SECOND_TAP_MS)).toBe(false)
    expect(isSecondTap(null, 5000)).toBe(false)
  })
})

describe('a camera correction in place of the main word', () => {
  test('only while moving', () => {
    const all: Phase[] = ['instructing', 'ready', 'exercising', 'holding', 'resting', 'paused', 'pain_stopped', 'completed', 'summary']
    expect(all.filter((p) => correctionLeads(p, false))).toEqual(['exercising', 'holding'])
  })
  test('never over the question about pain', () => {
    for (const p of ['paused', 'exercising', 'holding'] as Phase[]) expect(correctionLeads(p, true)).toBe(false)
  })
})

test('answers a question at once, and stops only a double tap', () => {
  expect(isDoubleTap(5000, 5000 + ASK_TAP_MS - 1)).toBe(true)
  expect(isDoubleTap(5000, 5000 + ASK_TAP_MS)).toBe(false)
  expect(isDoubleTap(null, 5000)).toBe(false)
  expect(ASK_TAP_MS).toBeLessThan(500)
})
