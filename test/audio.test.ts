import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { BargeIn } from '../src/shared/bargein.ts'
import { render, urgentPrompts } from '../src/shared/lines.ts'
import type { Exercise } from '../src/shared/types.ts'
import { Mic, Speaker } from '../src/web/audio.ts'

/** Follows the browser rule that matters here: pausing before sound starts rejects play(). */
class FakeAudio {
  static last: FakeAudio
  static delay = 0
  /** iPhones ignore a page that sets the volume. */
  static fixedVolume = false
  private loud = 1
  get volume() { return this.loud }
  set volume(v: number) { if (!FakeAudio.fixedVolume) this.loud = v }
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
  FakeAudio.fixedVolume = false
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
  FakeAudio.fixedVolume = true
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
  FakeAudio.fixedVolume = true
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
  FakeAudio.fixedVolume = true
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
  FakeAudio.fixedVolume = true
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
it('speaks more softly while somebody talks, and never stops', async () => {
  const { sp, frame } = setup()
  void sp.say('instruction')
  await nap()
  for (let i = 0; i < 10; i++) frame(400)
  FakeAudio.last.currentTime = 6
  expect(frame(3000)).toBe('hold')
  expect(FakeAudio.last.volume).toBeLessThan(0.5)
  expect(sp.speaking).toBe(true)
  for (let i = 0; i < 6; i++) frame(20)
  expect(FakeAudio.last.volume).toBe(1)
  expect(FakeAudio.last.currentTime).toBe(6)
  frame(3000)
  void sp.say('next')
  await nap()
  expect(FakeAudio.last.volume).toBe(1)
})
it('only one of two speakers is ever heard, and one whose page has gone stays silent', async () => {
  const a = new Speaker('hi-IN', true), b = new Speaker('hi-IN', true)
  const first = a.say('from the old page')
  await nap()
  void b.say('from the new page')
  await nap()
  expect(await first).toBe(false)
  expect([a.playing, b.playing !== null]).toEqual([null, true])
  a.dispose()
  expect(await a.say('a late answer')).toBe(false)
  expect(b.playing).not.toBeNull()
})
it('asks Sarvam a second time before the phone’s voice is used, and then keeps to one voice for a while', async () => {
  let refuse = 1, calls = 0
  vi.stubGlobal('fetch', async () => { calls++; return refuse-- > 0 ? new Response('', { status: 502 }) : new Response('x') })
  const spoken: string[] = []
  phoneVoice(spoken)
  const { sp, onFallback } = setup()
  void sp.say('one')
  await nap(400)
  expect([calls, sp.playing !== null]).toEqual([2, true])
  expect(onFallback).not.toHaveBeenCalled()
  refuse = 2
  void sp.say('two')
  await nap(400)
  expect(onFallback).toHaveBeenCalledTimes(1)
  void sp.say('one')
  await nap(100)
  expect(sp.playing).toBeNull()
  await nap(31_000)
  void sp.say('one')
  await nap(100)
  expect(sp.playing).not.toBeNull()
})
it('never fetches more than three clips ahead at the same time, and what was asked for last comes first', async () => {
  let open = 0, most = 0
  const order: string[] = []
  vi.stubGlobal('fetch', async (_: string, o: { body: string }) => { order.push(JSON.parse(o.body).text); most = Math.max(most, ++open); await new Promise((r) => setTimeout(r, 50)); open--; return new Response('x') })
  const { sp } = setup()
  void sp.prepare(['a', 'b', 'c', 'd', 'e', 'f'])
  void sp.prepare(['now'])
  await nap(1000)
  expect(most).toBe(3)
  expect(order.length).toBe(7)
  expect(order.indexOf('now')).toBe(3)
})

/** A phone with a voice of its own for these languages. */
function phoneVoice(spoken: string[], langs = ['hi-IN']) {
  const speechSynthesis = { getVoices: () => langs.map((lang) => ({ lang })), cancel() {}, speak: (u: { text: string }) => { spoken.push(u.text) } }
  vi.stubGlobal('speechSynthesis', speechSynthesis)
  vi.stubGlobal('window', { speechSynthesis })
  vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} })
}
const failing = (bad: (text: string) => boolean) => vi.stubGlobal('fetch', async (_: string, o: { body: string }) => new Response('x', { status: bad(JSON.parse(o.body).text) ? 502 : 200 }))

it('a pain message that is already here is always in Sarvam’s voice, also after another line has failed', async () => {
  const spoken: string[] = []
  phoneVoice(spoken)
  failing((t) => t === 'ordinary')
  const { sp } = setup()
  void sp.prepare(['pain'], 'hi-IN', true)
  await nap(50)
  void sp.say('ordinary')
  await nap(400)
  expect(spoken).toEqual(['ordinary'])
  void sp.say('pain', true)
  await nap(50)
  expect(sp.playing).not.toBeNull()
  expect(spoken).toEqual(['ordinary'])
})
it('a phone with no voice for the language is never preferred to a clip that is here', async () => {
  const spoken: string[] = []
  phoneVoice(spoken, ['en-US'])
  failing((t) => t === 'ordinary')
  const { sp } = setup()
  void sp.prepare(['next line'])
  await nap(50)
  void sp.say('ordinary')
  await nap(400)
  void sp.say('next line')
  await nap(50)
  expect(sp.playing).not.toBeNull()
})
it('a line that was cut off and then fails does not bring in the phone’s voice', async () => {
  const spoken: string[] = []
  phoneVoice(spoken)
  vi.stubGlobal('fetch', async (_: string, o: { body: string }) => { if (JSON.parse(o.body).text === 'slow') await new Promise((r) => setTimeout(r, 60_000)); return new Response('x') })
  const { sp, onFallback } = setup()
  void sp.say('slow')
  await nap(100)
  void sp.say('second')
  await nap(7000)
  void sp.say('third')
  await nap(50)
  expect(sp.playing).not.toBeNull()
  expect([spoken, onFallback.mock.calls.length]).toEqual([[], 0])
})
it('safety messages are fetched before everything else, in their own order', async () => {
  const order: string[] = []
  vi.stubGlobal('fetch', async (_: string, o: { body: string }) => { order.push(JSON.parse(o.body).text); await new Promise((r) => setTimeout(r, 20)); return new Response('x') })
  const { sp } = setup()
  void sp.prepare(Array.from({ length: 5 }, (_, i) => `safety ${i}`), 'hi-IN', true)
  void sp.prepare(Array.from({ length: 30 }, (_, i) => `line ${i}`))
  await nap(2000)
  expect(order.slice(0, 7)).toEqual(['safety 0', 'safety 1', 'safety 2', 'safety 3', 'safety 4', 'line 0', 'line 1'])
  expect(order.length).toBe(35)
  expect(urgentPrompts('hi-IN').slice(0, 2)).toEqual([render({ kind: 'severe' }, {} as Exercise, 'hi-IN'), render({ kind: 'pain' }, {} as Exercise, 'hi-IN')])
})
