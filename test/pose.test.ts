import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import type { Ask, Told } from '../src/web/pose.worker.ts'
import { faster, Finder, stayHome, type By } from '../src/web/pose.ts'

// The worker itself needs a browser. Here a made-up one answers, so that dropping, falling back and
// remembering can be tested.

const KEY = 'swasth:pose'
const nobody = { points: null, world: null }
class FakeWorker {
  static all: FakeWorker[] = []
  /** What it does with a question. Without an answer it hangs. */
  static reply: (ask: Ask, w: FakeWorker) => Told | null
  onmessage: ((e: { data: Told }) => void) | null = null
  onerror: (() => void) | null = null
  onmessageerror: (() => void) | null = null
  asked: Ask[] = []
  ended = false
  constructor() { FakeWorker.all.push(this) }
  postMessage(ask: Ask) {
    this.asked.push(ask)
    const told = FakeWorker.reply(ask, this)
    if (told) queueMicrotask(() => { if (!this.ended) this.onmessage?.({ data: told }) })
  }
  terminate() { this.ended = true }
}
const works = (by: By = 'GPU') => (ask: Ask): Told | null =>
  'start' in ask ? { ready: { by, key: 'now' } } : 'picture' in ask ? { found: nobody, by } : 'compare' in ask ? { chosen: { by: 'CPU', key: 'now', ms: { GPU: 40, CPU: 20 } } } : null

let store: Record<string, string>, pictures: { close: ReturnType<typeof vi.fn> }[], models: { delegate: By; pose: { detectForVideo: ReturnType<typeof vi.fn>; close: ReturnType<typeof vi.fn> } }[], broken: Set<By>
const video = {} as HTMLVideoElement
vi.mock('@mediapipe/tasks-vision', () => ({
  FilesetResolver: { forVisionTasks: async () => ({}) },
  PoseLandmarker: {
    createFromOptions: async (_: unknown, o: { baseOptions: { delegate: By } }) => {
      const { delegate } = o.baseOptions
      if (broken.has(delegate)) throw new Error(delegate)
      const pose = { detectForVideo: vi.fn(() => ({ landmarks: [], worldLandmarks: [] })), close: vi.fn() }
      models.push({ delegate, pose })
      return pose
    },
  },
}))
beforeEach(() => {
  vi.useFakeTimers()
  vi.resetModules()
  store = {}; pictures = []; models = []; broken = new Set()
  FakeWorker.all = []
  FakeWorker.reply = works()
  vi.stubGlobal('Worker', FakeWorker)
  vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v }, removeItem: (k: string) => { delete store[k] } })
  vi.stubGlobal('location', { origin: 'http://ours' })
  vi.stubGlobal('fetch', vi.fn(async () => 'real'))
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ({ fillRect() {}, getExtension: () => null }) }) })
  vi.stubGlobal('createImageBitmap', async () => { const p = { close: vi.fn() }; pictures.push(p); return p })
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })
const client = () => import('../src/web/pose.client.ts')
const last = () => FakeWorker.all.at(-1)!

describe('the worker', () => {
  it('answers a picture, and the picture is closed', async () => {
    const reader = await (await client()).wakePose()
    expect(reader.away).toBe(true)
    expect(await reader.read(video, 5)).toEqual(nobody)
    expect(last().asked.at(-1)).toMatchObject({ at: 5 })
    expect(pictures[0]!.close).toHaveBeenCalled()
    expect(models).toHaveLength(0)
  })
  it('gets one picture at a time', async () => {
    const reader = await (await client()).wakePose()
    FakeWorker.reply = () => null
    const first = reader.read(video, 1), second = reader.read(video, 2)
    await vi.advanceTimersByTimeAsync(10)
    expect(last().asked.filter((a) => 'picture' in a)).toHaveLength(1)
    last().onmessage!({ data: { found: nobody, by: 'GPU' } })
    await first
    await vi.advanceTimersByTimeAsync(10)
    expect(last().asked.filter((a) => 'picture' in a)).toHaveLength(2)
    last().onmessage!({ data: { found: nobody, by: 'GPU' } })
    await second
  })
  it('one failed picture does not break it', async () => {
    const reader = await (await client()).wakePose()
    FakeWorker.reply = () => ({ failed: 'x' })
    await expect(reader.read(video, 1)).rejects.toThrow()
    expect(reader.broken).toBe(false)
    FakeWorker.reply = works()
    await expect(reader.read(video, 2)).resolves.toEqual(nobody)
  })
})

describe('the main thread takes over', () => {
  it.each([
    ['there are no workers', () => vi.stubGlobal('Worker', undefined)],
    ['it cannot start', () => { FakeWorker.reply = () => ({ failed: 'no importScripts' }) }],
    ['its file does not load', () => { FakeWorker.reply = (_, w) => { queueMicrotask(() => w.onerror?.()); return null } }],
  ])('when %s', async (_, spoil) => {
    spoil()
    const reader = await (await client()).wakePose()
    expect(reader.away).toBe(false)
    expect(await reader.read(video, 1)).toEqual(nobody)
  })
  it('when it says nothing for too long, but not while it is still loading', async () => {
    FakeWorker.reply = () => null
    let reader: { away: boolean } | null = null
    void (await client()).wakePose().then((r) => { reader = r })
    for (let i = 0; i < 60; i++) { await vi.advanceTimersByTimeAsync(1000); last().onmessage!({ data: { alive: true } }) }
    expect(reader).toBeNull()
    await vi.advanceTimersByTimeAsync(21_000)
    expect(reader!.away).toBe(false)
    expect(last().ended).toBe(true)
  })
  it('when it dies in the middle', async () => {
    const { wakePose, withoutWorker } = await client()
    const reader = await wakePose()
    await reader.read(video, 1)
    FakeWorker.reply = () => null
    const lost = expect(reader.read(video, 2)).rejects.toThrow()
    await vi.advanceTimersByTimeAsync(5000)
    await lost
    expect(reader.broken).toBe(true)
    const next = await withoutWorker(reader)
    expect(next.away).toBe(false)
    expect(await wakePose()).toBe(next)
  })
  it('with the processor when the graphics chip does not work', async () => {
    vi.stubGlobal('Worker', undefined)
    vi.stubGlobal('OffscreenCanvas', class { getContext() { return { fillRect() {}, getExtension: () => null } } addEventListener() {} })
    broken.add('GPU')
    expect((await (await client()).wakePose()).away).toBe(false)
    expect(models.map((m) => m.delegate)).toEqual(['CPU'])
  })
  it('fails when nothing works, and can be tried again', async () => {
    vi.stubGlobal('Worker', undefined)
    broken = new Set(['GPU', 'CPU'])
    const { wakePose } = await client()
    await expect(wakePose()).rejects.toThrow()
    broken.clear()
    expect((await wakePose()).away).toBe(false)
  })
})

describe('the faster way', () => {
  it('is timed while no camera is on, and remembered', async () => {
    await (await client()).loadPose()
    expect(store[KEY]).toBeUndefined()
    await vi.advanceTimersByTimeAsync(3000)
    expect(JSON.parse(store[KEY]!)).toEqual({ by: 'CPU', key: 'now' })
    vi.resetModules()
    await (await client()).loadPose()
    expect(last().asked[0]).toEqual({ start: { by: 'CPU', key: 'now' } })
  })
  it('is never timed while a camera is on, only after it', async () => {
    const { loadPose, wakePose, restPose } = await client()
    await loadPose(); await wakePose(); await loadPose()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(last().asked.some((a) => 'compare' in a)).toBe(false)
    restPose()
    await vi.advanceTimersByTimeAsync(3000)
    expect(last().asked.some((a) => 'compare' in a)).toBe(true)
  })
  it('asks the worker to hurry when a camera opens during the timing', async () => {
    const { loadPose, wakePose } = await client()
    FakeWorker.reply = (ask) => ('compare' in ask ? null : works()(ask))
    await loadPose()
    await vi.advanceTimersByTimeAsync(2500)
    const soon = wakePose()
    await vi.advanceTimersByTimeAsync(10)
    expect(last().asked.at(-1)).toEqual({ hurry: true })
    last().onmessage!({ data: { chosen: null } })
    expect((await soon).away).toBe(true)
    expect(store[KEY]).toBeUndefined()
  })
  it('is forgotten after an update, or when it no longer works', async () => {
    store[KEY] = JSON.stringify({ by: 'GPU', key: 'an older runtime' })
    await (await client()).wakePose()
    expect(store[KEY]).toBeUndefined()
    vi.resetModules()
    store[KEY] = JSON.stringify({ by: 'GPU', key: 'now' })
    FakeWorker.reply = works('CPU')
    await (await client()).wakePose()
    expect(store[KEY]).toBeUndefined()
  })
  it('does without a memory: a private window, or nonsense in it', async () => {
    store[KEY] = '{{{'
    expect((await (await client()).wakePose()).away).toBe(true)
    vi.resetModules()
    vi.stubGlobal('localStorage', { getItem() { throw new Error('private') }, setItem() { throw new Error('private') } })
    const { loadPose, wakePose } = await client()
    await loadPose()
    await vi.advanceTimersByTimeAsync(3000)
    expect((await wakePose()).away).toBe(true)
  })
  it('between equals, leaves the graphics chip free', () => {
    expect(faster({ GPU: 20, CPU: 30 })).toBe('GPU')
    expect(faster({ GPU: 30, CPU: 20 })).toBe('CPU')
    expect(faster({ GPU: 29, CPU: 30 })).toBe('CPU')
    expect(faster({ GPU: null, CPU: 300 })).toBe('CPU')
    expect(faster({ GPU: 300, CPU: null })).toBe('GPU')
  })
})

describe('the camera', () => {
  const g = { clearRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {} }
  let film: { currentTime: number }
  async function camera(seen: number[], said: string[]) {
    vi.stubGlobal('document', { createElement: (what: string) => (what === 'video' ? (film = Object.assign({ play: async () => {}, readyState: 4, videoWidth: 640, videoHeight: 480, currentTime: 1 })) : { getContext: () => ({ ...g, fillRect() {}, getExtension: () => null }) }) })
    vi.stubGlobal('MediaStream', class { constructor(private t: unknown[]) {} getTracks() { return this.t } getVideoTracks() { return this.t } })
    const { Camera } = await import('../src/web/camera.ts')
    const c = new Camera((_p, _aspect, at) => seen.push(at), (s) => said.push(s))
    await c.start(Promise.resolve({ getVideoTracks: () => [{ stop() {}, enabled: true }] } as unknown as MediaStream))
    c.look(true, true)
    return c
  }
  const run = async (ms: number) => { for (let i = 0; i < ms; i += 25) { film.currentTime += 0.025; await vi.advanceTimersByTimeAsync(25) } }
  it('goes on when the worker dies, and never says that it is lost', async () => {
    const seen: number[] = [], said: string[] = []
    const c = await camera(seen, said)
    await run(500)
    const before = seen.length
    expect(before).toBeGreaterThan(3)
    FakeWorker.reply = () => null
    await run(6000)
    expect(seen.length).toBeGreaterThan(before + 10)
    expect([...seen].sort((a, b) => a - b)).toEqual(seen)
    expect(said).toEqual(['starting', 'on'])
    c.stop()
  })
  it('throws away an answer that comes after it was closed or hidden', async () => {
    const seen: number[] = [], c = await camera(seen, [])
    FakeWorker.reply = () => null
    await run(200)
    const before = seen.length
    c.look(true, false)
    last().onmessage!({ data: { found: nobody, by: 'GPU' } })
    await run(100)
    expect(seen).toHaveLength(before)
    c.look(true, true)
    await run(200)
    c.stop()
    last().onmessage!({ data: { found: nobody, by: 'GPU' } })
    await run(100)
    expect(seen).toHaveLength(before)
  })
  it('is lost only when the main thread fails too', async () => {
    FakeWorker.reply = (ask) => ('picture' in ask ? { failed: 'x' } : works()(ask))
    const said: string[] = []
    await camera([], said)
    await run(1500)
    expect(models.length).toBeGreaterThan(0)
    expect(said).toEqual(['starting', 'on'])
    broken = new Set(['GPU', 'CPU'])
    models.forEach((m) => m.pose.detectForVideo.mockImplementation(() => { throw new Error('gl') }))
    await run(3000)
    expect(said).toEqual(['starting', 'on', 'lost'])
  })
})

describe('what finds the points', () => {
  const open = async (first: By) => Finder.open(await import('@mediapipe/tasks-vision'), () => ({}) as never, first)
  it('goes on with the processor when the graphics chip keeps failing', async () => {
    const finder = await open('GPU')
    models[0]!.pose.detectForVideo.mockImplementation(() => { throw new Error('gl') })
    for (let i = 1; i <= 3; i++) await expect(finder.find({} as ImageBitmap, i)).rejects.toThrow()
    expect(await finder.find({} as ImageBitmap, 4)).toEqual(nobody)
    expect(finder.by).toBe('CPU')
    expect(models[0]!.pose.close).toHaveBeenCalled()
  })
  it('never gives the model a time that stands still or runs back', async () => {
    const finder = await open('CPU')
    for (const at of [100, 100, 90, 200]) await finder.find({} as ImageBitmap, at)
    const times = models[0]!.pose.detectForVideo.mock.calls.map((c) => (c as unknown[])[1] as number)
    expect(times).toEqual([...new Set(times)].sort((a, b) => a - b))
    expect(times.at(-1)).toBe(200)
  })
})

it('nothing leaves for another server, not even MediaPipe\'s own counts', async () => {
  const real = globalThis.fetch
  stayHome()
  await expect(fetch('https://odml.pa.googleapis.com/v1/log', { method: 'POST' })).rejects.toThrow()
  expect(real).not.toHaveBeenCalled()
  await fetch('/mediapipe/vision_wasm_internal.js')
  await fetch('http://ours/api/health')
  expect(real).toHaveBeenCalledTimes(2)
})
it('the worker is held to that before anything else runs in it', () => {
  const code = readFileSync('src/web/pose.worker.ts', 'utf8')
  expect(code.indexOf('stayHome()')).toBeGreaterThan(0)
  expect(code.indexOf('stayHome()')).toBeLessThan(code.indexOf('async function runtime'))
})
