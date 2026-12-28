import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { firstAnswer } from '../src/server/hedge.ts'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

const after = (ms: number, value: string | Error) => () => new Promise<string>((ok, no) => setTimeout(() => (value instanceof Error ? no(value) : ok(value)), ms))
/** Runs the given readings in order, and says how many were started and when the answer came. */
async function run(...readings: (() => Promise<string>)[]) {
  const t = Date.now()
  let started = 0
  const got = firstAnswer(() => readings[started++]!(), [20, 40]).then((v) => v, (e: Error) => e.message).then((v) => ({ v, at: Date.now() - t }))
  await vi.advanceTimersByTimeAsync(1000)
  return { ...(await got), started }
}

it('reads once when the answer is quick', async () => {
  expect(await run(after(15, 'a'))).toEqual({ v: 'a', at: 15, started: 1 })
})

it('starts again when a reading is stuck, and takes whichever answers first', async () => {
  expect(await run(after(100, 'a'), after(15, 'b'))).toEqual({ v: 'b', at: 35, started: 2 })
  expect(await run(after(25, 'a'), after(15, 'b'))).toEqual({ v: 'a', at: 25, started: 2 })
  expect(await run(after(100, 'a'), after(100, 'b'), after(15, 'c'))).toEqual({ v: 'c', at: 55, started: 3 })
})

it('does not repeat a sheet that was refused', async () => {
  expect(await run(after(5, new Error('refused')))).toEqual({ v: 'refused', at: 5, started: 1 })
})

it('keeps waiting for a reading that is still going when another fails', async () => {
  expect(await run(after(50, 'a'), after(1, new Error('busy')))).toEqual({ v: 'a', at: 50, started: 2 })
  expect(await run(after(50, new Error('first')), after(5, new Error('second')))).toEqual({ v: 'first', at: 50, started: 2 })
})
