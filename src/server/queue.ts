import { SarvamError } from './sarvam.ts'

// Sarvam refuses voice requests when too many come at once, and a refused sentence is spoken in the phone's own voice.

const AT_ONCE = 4
const WAITS_MS = [400, 1200]
let running = 0
const now: (() => void)[] = []
const later: (() => void)[] = []

/** `ahead`: nobody is waiting to hear it yet, so everything else goes first. A refusal is tried again. */
export async function inTurn<T>(job: () => Promise<T>, ahead = false): Promise<T> {
  if (running >= AT_ONCE) await new Promise<void>((r) => { (ahead ? later : now).push(r) })
  else running++
  try {
    for (const wait of WAITS_MS) {
      try { return await job() } catch (e) { if (!(e instanceof SarvamError) || e.status !== 429) throw e }
      await new Promise((r) => setTimeout(r, wait))
    }
    return await job()
  } finally {
    const next = now.shift() ?? later.shift()
    if (next) next()
    else running--
  }
}
