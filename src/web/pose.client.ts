import type { Ask, Told } from './pose.worker.ts'
import { Finder, guess, stayHome, type By, type Found } from './pose.ts'

// Asks the worker for body points, and does the work on the main thread where the worker cannot.

/** Turns a picture of the video into points. One at a time. */
export interface Reader {
  /** Not on the main thread, so the screen does not wait for it. */
  readonly away: boolean
  /** It will never answer again. */
  readonly broken: boolean
  read(video: HTMLVideoElement, at: number): Promise<Found>
}

/** Patience is counted in ticks, because a phone that slept wakes to a clock that has run on. */
const TICK = 500
/** Silence before it counts as hung. A cheap phone may be busy this long with one step of starting, or with the first picture. */
const START_TICKS = 40
const PICTURE_TICKS = 6
/** Loaded, and no camera needs it: after this long the two ways are timed. */
const COMPARE_AFTER = 2000
const KEY = 'swasth:pose'

/** Which way was faster on this phone. Private windows may refuse to keep it. */
function remembered(): { by: By; key: string } | null {
  try {
    const was = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    return was && (was.by === 'GPU' || was.by === 'CPU') && typeof was.key === 'string' ? was : null
  } catch { return null }
}
function remember(was: { by: By; key: string } | null) {
  try { if (was) localStorage.setItem(KEY, JSON.stringify(was)); else localStorage.removeItem(KEY) } catch { /* It is timed again next time. */ }
}

export class Away implements Reader {
  readonly away = true
  broken = false
  private waiting: { done: (t: Told) => void; fail: (e: Error) => void; left: number; ticks: number } | null = null
  private clock: ReturnType<typeof setInterval> | undefined
  private before: Promise<unknown> = Promise.resolve()
  private later: ReturnType<typeof setTimeout> | undefined
  private by: By | null = null
  private first = true
  private constructor(private worker: Worker) {
    worker.onmessage = ({ data }: MessageEvent<Told>) => {
      if (!this.waiting) return
      if ('alive' in data) { this.waiting.left = this.waiting.ticks; return }
      const { done, fail } = this.waiting
      this.rest()
      if ('failed' in data) fail(new Error(data.failed)); else done(data)
    }
    worker.onerror = worker.onmessageerror = () => this.end()
  }

  static async open(): Promise<Away> {
    const me = new Away(new Worker(new URL('./pose.worker.ts', import.meta.url), { type: 'module' }))
    const was = remembered()
    try {
      const told = await me.ask({ start: was }, START_TICKS)
      if (!('ready' in told)) throw new Error('pose')
      me.by = told.ready.by
      // It was made for another runtime or browser, or it does not work any more.
      if (was && (was.key !== told.ready.key || was.by !== me.by)) remember(null)
      return me
    } catch (e) { me.end(); throw e }
  }

  private rest() { clearInterval(this.clock); this.waiting = null }
  end() {
    if (this.broken) return
    this.broken = true
    clearTimeout(this.later)
    this.worker.terminate()
    const waiting = this.waiting
    this.rest()
    waiting?.fail(new Error('pose worker'))
  }

  private ask(ask: Ask, ticks: number, send: Transferable[] = []): Promise<Told> {
    return new Promise((done, fail) => {
      if (this.broken) return fail(new Error('pose worker'))
      this.waiting = { done, fail, left: ticks, ticks }
      this.clock = setInterval(() => { if (this.waiting && --this.waiting.left < 0) this.end() }, TICK)
      this.worker.postMessage(ask, send)
    })
  }
  /** Never two questions at once, even when one camera closes while the next one opens. */
  private turn<T>(job: () => Promise<T>): Promise<T> {
    const mine = this.before.then(job)
    this.before = mine.catch(() => {})
    return mine
  }

  read(video: HTMLVideoElement, at: number): Promise<Found> {
    return this.turn(async () => {
      const picture = await createImageBitmap(video)
      try {
        const told = await this.ask({ picture, at }, this.first ? START_TICKS : PICTURE_TICKS, [picture])
        if (!('found' in told)) throw new Error('pose')
        this.first = false
        // The graphics chip failed and it went on without. Next time both are timed again.
        if (told.by !== this.by) { this.by = told.by; remember(null) }
        return told.found
      } finally { picture.close() /* Does nothing once it has been sent. */ }
    })
  }

  /** Awake for a new camera: not in the middle of timing. */
  async wake(): Promise<void> {
    clearTimeout(this.later)
    if (this.waiting && !this.broken) this.worker.postMessage({ hurry: true } satisfies Ask)
    await this.before
  }
  /** No camera is on, so nobody waits for a picture. Only now is there time to try the other way. */
  sleep() {
    clearTimeout(this.later)
    if (this.broken) return
    this.later = setTimeout(() => void this.turn(async () => {
      const told = await this.ask({ compare: true }, START_TICKS)
      if (!('chosen' in told) || !told.chosen) return
      this.by = told.chosen.by
      remember({ by: told.chosen.by, key: told.chosen.key })
    }).catch(() => {}), COMPARE_AFTER)
  }
}

let home = false
/** Today's way: on the main thread. */
class Here implements Reader {
  readonly away = false
  readonly broken = false
  private constructor(private finder: Finder) {}
  static async open(): Promise<Here> {
    const library = await import('@mediapipe/tasks-vision')
    if (!home) { home = true; stayHome() }
    const was = remembered()
    return new Here(await Finder.open(library, () => library.FilesetResolver.forVisionTasks('/mediapipe'), was?.key.endsWith(navigator.userAgent) ? was.by : guess()))
  }
  read(video: HTMLVideoElement, at: number) { return this.finder.find(video, at) }
}

let model: Promise<Reader> | null = null
const keep = (m: Promise<Reader>) => {
  model = m
  m.catch(() => { if (model === m) model = null })
  return m
}
/** A camera is on, or about to be. */
let used = false
const open = () => model ?? keep(Away.open().catch(() => Here.open()))
/** About 20 MB the first time, so it is fetched only when someone turns the camera on. Kept for the next session. */
export async function loadPose(): Promise<void> {
  const reader = await open()
  if (!used && reader instanceof Away) reader.sleep()
}
/** For a camera that is on. */
export async function wakePose(): Promise<Reader> {
  used = true
  const reader = await open()
  if (reader instanceof Away) await reader.wake()
  return reader.broken ? withoutWorker(reader) : reader
}
/** The worker let us down. The main thread takes over, until the page is loaded again. */
export async function withoutWorker(old: Reader): Promise<Reader> {
  if (old instanceof Away) old.end()
  const now = await model
  return now && now !== old ? now : keep(Here.open())
}
/** The camera is off. */
export function restPose() {
  used = false
  void model?.then((r) => { if (!used && r instanceof Away) r.sleep() }, () => {})
}
