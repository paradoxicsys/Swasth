import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { BargeIn } from '../src/shared/bargein.ts'
import { Mic, Speaker } from '../src/web/audio.ts'

/** Follows the browser rule that matters here: pausing before sound starts rejects play(). */
class FakeAudio {
  static last: FakeAudio
  static delay = 0
  onended: (() => void) | null = null
  onerror: (() => void) | null = null
  currentTime = 0
  private pending: ((e: Error) => void) | null = null
  constructor() { FakeAudio.last = this }
  set src(_: string) { this.currentTime = 0 }
  play() {
    return new Promise<void>((res, rej) => {
      this.pending = rej
      setTimeout(() => { if (this.pending === rej) { this.pending = null; res() } }, FakeAudio.delay)
    })
  }
  pause() { const rej = this.pending; this.pending = null; if (rej) setTimeout(() => rej(new Error('AbortError')), 0) }
}
class FakeSocket {
  static OPEN = 1; static CLOSING = 2
  static all: FakeSocket[] = []
  readyState = 1
  bufferedAmount = 0
  constructor() { FakeSocket.all.push(this) }
  send() {}
  close() { this.readyState = 3 }
}
/** A controlled clock, so a busy computer cannot change the order of events. */
const nap = (ms = 15) => vi.advanceTimersByTimeAsync(ms)

beforeEach(() => {
  vi.useFakeTimers()
  FakeAudio.delay = 0
  FakeSocket.all = []
  vi.stubGlobal('Audio', FakeAudio)
  vi.stubGlobal('window', {})
  vi.stubGlobal('WebSocket', FakeSocket)
  vi.stubGlobal('location', { protocol: 'https:', host: 'test' })
  vi.stubGlobal('fetch', async () => new Response('x'))
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

const setup = () => {
  const sp = new Speaker('hi-IN', true)
  const onFallback = vi.fn()
  sp.onFallback = onFallback
  const b = new BargeIn()
  const frame = (level: number, mayHold = true) => {
    const act = b.frame(level, sp.playing, mayHold)
    if (act === 'hold') sp.hold()
    if (act === 'release') sp.release()
    return act
  }
  return { sp, frame, onFallback }
}

it('a repeated prompt plays from its start, even if the first one was being held', async () => {
  const { sp, frame } = setup()
  void sp.say('instruction')
  await nap()
  for (let i = 0; i < 10; i++) frame(400)
  FakeAudio.last.currentTime = 6
  expect(frame(3000)).toBe('hold')
  void sp.say('instruction')
  await nap()
  for (let i = 0; i < 60; i++) frame(20)
  expect(FakeAudio.last.currentTime).toBe(0)
})
it('a held prompt carries on from just before it stopped', async () => {
  const { sp, frame } = setup()
  void sp.say('instruction')
  await nap()
  for (let i = 0; i < 10; i++) frame(400)
  FakeAudio.last.currentTime = 6
  frame(3000)
  for (let i = 0; i < 12; i++) frame(20)
  expect(FakeAudio.last.currentTime).toBeCloseTo(5.7)
})
it('talking as a prompt starts, or as it carries on, does not switch to the phone’s voice', async () => {
  const { sp, frame, onFallback } = setup()
  void sp.say('first')
  await nap()
  for (let i = 0; i < 10; i++) frame(400)
  FakeAudio.delay = 40
  void sp.say('second')
  await nap()
  expect(frame(3000)).toBeNull()
  await nap(60)
  expect(frame(3000)).toBe('hold')
  for (let i = 0; i < 12; i++) frame(20)
  frame(3000)
  await nap(60)
  expect(onFallback).not.toHaveBeenCalled()
})
it('a cut-off restart does not fail the next prompt', async () => {
  const { sp, frame, onFallback } = setup()
  void sp.say('first')
  await nap()
  for (let i = 0; i < 10; i++) frame(400)
  frame(3000)
  FakeAudio.delay = 30
  for (let i = 0; i < 12; i++) frame(20)
  void sp.say('second')
  await nap(60)
  expect(onFallback).not.toHaveBeenCalled()
  expect(sp.playing).not.toBeNull()
})
it('never holds an urgent message, and does not mistake the noise for our echo', async () => {
  const b = new BargeIn()
  for (let i = 0; i < 10; i++) b.frame(400, 1)
  for (let i = 0; i < 100; i++) expect(b.frame(3000, 2, false)).toBeNull()
  expect(b.frame(3000, 3)).toBe('hold')
})
it('a tap while the microphone starts opens one connection, not two', async () => {
  let loaded = () => {}
  const track = { readyState: 'live', muted: false, stop() {} }
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async () => ({ getAudioTracks: () => [track], getTracks: () => [track] }) } })
  vi.stubGlobal('AudioContext', class {
    state = 'running'
    audioWorklet = { addModule: () => new Promise<void>((r) => { loaded = r }) }
    async resume() {}
    async close() {}
    createMediaStreamSource() { return { connect() {} } }
  })
  vi.stubGlobal('AudioWorkletNode', class { port = {} })
  const mic = new Mic('hi-IN', () => {}, () => {}, () => {})
  const started = mic.start()
  await nap()
  await mic.wake()
  loaded()
  await started
  expect(FakeSocket.all.length).toBe(1)
  FakeSocket.all[0]!.readyState = 3
  await mic.wake()
  expect(FakeSocket.all.length).toBe(2)
  mic.stop()
})

it('remembers a prompt for a moment after it ends, because its echo arrives late', async () => {
  const now = vi.spyOn(performance, 'now')
  now.mockReturnValue(1000)
  const { sp } = setup()
  const first = sp.say('first')
  await vi.waitFor(() => expect(sp.text).toBe('first'))
  FakeAudio.last.onended?.()
  await first
  expect([sp.text, sp.echo, sp.before]).toEqual([null, 'first', null])
  void sp.say('second')
  await vi.waitFor(() => expect(sp.text).toBe('second'))
  expect([sp.echo, sp.before]).toEqual(['second', 'first'])
  sp.stop()
  now.mockReturnValue(1400)
  expect(sp.echo).toBe('second')
  now.mockReturnValue(1750) // a quick answer from the user
  expect([sp.echo, sp.before]).toEqual([null, null])
  now.mockRestore()
})
it('moves to another language without losing the sentence being spoken', async () => {
  const track = { readyState: 'live', muted: false, stop() {} }
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async () => ({ getAudioTracks: () => [track], getTracks: () => [track] }) } })
  vi.stubGlobal('AudioContext', class { state = 'running'; audioWorklet = { addModule: async () => {} }; async resume() {} async close() {} createMediaStreamSource() { return { connect() {} } } })
  vi.stubGlobal('AudioWorkletNode', class { port = {} })
  FakeSocket.all.length = 0
  const heard: string[] = []
  const mic = new Mic('en-IN', (m) => heard.push('text' in m ? m.text : m.type), () => {}, () => {})
  await mic.start()
  const tell = (i: number, m: object) => (FakeSocket.all[i] as unknown as WebSocket).onmessage?.({ data: JSON.stringify(m) } as MessageEvent)
  FakeSocket.all[0]!.readyState = 1
  tell(0, { type: 'ready' })
  tell(0, { type: 'speech_start', utterance: 0 })
  mic.listenIn('hi-IN')
  expect(FakeSocket.all.length).toBe(2)
  tell(1, { type: 'ready' })
  tell(1, { type: 'final', text: 'half a sentence', utterance: 0 })
  tell(0, { type: 'final', text: 'dard ho raha hai', utterance: 0 })
  tell(1, { type: 'final', text: 'रुको', utterance: 1 })
  tell(0, { type: 'final', text: 'late', utterance: 1 })
  expect(heard).toEqual(['ready', 'speech_start', 'dard ho raha hai', 'ready', 'रुको'])
  mic.stop()
})

it('the soft sound is known to be ours, has no words, and is never taken for a person', async () => {
  const { sp } = setup()
  FakeAudio.delay = 0
  void sp.soft()
  await nap()
  expect(sp).toMatchObject({ tone: true, text: null, echo: null })
  expect(sp.playing).not.toBeNull()
  // Loud in the microphone, and two more frames while it dies away.
  const b = new BargeIn()
  for (let i = 0; i < 2; i++) expect(b.frame(3000, sp.playing, !sp.tone)).toBeNull()
  FakeAudio.last.onended?.()
  expect(sp).toMatchObject({ tone: false, playing: null })
  for (let i = 0; i < 2; i++) b.frame(1500, sp.playing)
  expect(b.someone).toBe(false)
  // A real voice after it is still heard.
  for (let i = 0; i < 4; i++) b.frame(3000, null)
  expect(b.someone).toBe(true)
})
it('the soft sound never cuts a sentence short, and a sentence at once takes its place', async () => {
  const { sp } = setup()
  const first = sp.say('एक')
  await nap()
  void sp.soft()
  await nap()
  expect(sp).toMatchObject({ tone: false, text: 'एक' })
  FakeAudio.last.onended?.()
  expect(await first).toBe(true)
  void sp.soft()
  await nap()
  void sp.say('दर्द')
  await nap()
  expect(sp).toMatchObject({ tone: false, text: 'दर्द' })
})
