import { loudness } from '../shared/bargein.ts'
import type { Lang, SttMessage } from '../shared/types.ts'

const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA='

// Measured with real speech, 27 Dec 2026: our echo is reported as a prompt ends, a quick "shuru" no sooner than 780 ms after.
const ECHO_MS = 500
const BEFORE_MS = 2500

/** Plays one prompt at a time through a single element, which iOS unlocks on the first tap. */
export class Speaker {
  private el = new Audio()
  private clips = new Map<string, Promise<string>>()
  private cut: (() => void) | null = null
  private heldAt = 0
  private id = 0
  private sounding = false
  private slow = false
  private words: string | null = null
  private last: { words: string; at: number } | null = null
  /** The words being spoken right now. */
  get text(): string | null { return this.words }
  private set text(words: string | null) {
    if (words === null && this.words !== null) this.last = { words: this.words, at: performance.now() }
    this.words = words
  }
  private lately(ms: number) { return this.last && performance.now() - this.last.at < ms ? this.last.words : null }
  /** What our own echo could be saying. The end of a prompt can reach us just after it has finished. */
  get echo(): string | null { return this.words ?? this.lately(ECHO_MS) }
  /** The prompt before this one, if it has only just finished. */
  get before(): string | null { return this.words && this.lately(BEFORE_MS) }
  onFallback: (() => void) | null = null

  constructor(private lang: Lang, private useSarvam: boolean) {}

  unlock() {
    this.el.src = SILENCE
    void this.el.play().catch(() => {})
    if ('speechSynthesis' in window) speechSynthesis.getVoices()
  }

  private clip(text: string): Promise<string> {
    let c = this.clips.get(text)
    if (!c) {
      c = fetch('/api/tts', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, lang: this.lang }), signal: AbortSignal.timeout(9000),
      }).then(async (r) => {
        if (!r.ok) throw new Error('tts')
        return URL.createObjectURL(await r.blob())
      })
      this.clips.set(text, c)
      c.catch(() => this.clips.delete(text))
    }
    return c
  }

  /** A late voice is worse than the phone's own, above all for a pain message. Once it has been late, hardly wait. */
  private async clipSoon(text: string): Promise<string> {
    let timer: ReturnType<typeof setTimeout> | undefined
    const late = new Promise<never>((_, rej) => {
      timer = setTimeout(() => { this.slow = true; rej(new Error('late')) }, this.slow ? 300 : 3500)
    })
    try {
      const url = await Promise.race([this.clip(text), late])
      this.slow = false
      return url
    } finally { clearTimeout(timer) }
  }

  /** Fetches ahead, a few at a time. Failures are retried when the prompt is needed. */
  async prepare(texts: string[]) {
    if (!this.useSarvam) return
    const queue = [...new Set(texts)].filter((t) => !this.clips.has(t))
    await Promise.all([0, 1, 2, 3].map(async () => { for (let t = queue.shift(); t; t = queue.shift()) await this.clip(t).catch(() => {}) }))
  }

  /** Resolves true when the prompt was finished, false when it was interrupted. */
  async say(text: string): Promise<boolean> {
    this.stop()
    let live = true
    const cut = new Promise<false>((res) => { this.cut = () => { live = false; res(false) } })
    const play = async (): Promise<true> => {
      if (this.useSarvam) {
        try {
          const url = await this.clipSoon(text)
          if (live) await this.playClip(url, text)
          return true
        } catch { this.sounding = false; if (live) this.onFallback?.() }
      }
      if (live) await this.browserVoice(text)
      return true
    }
    const done = await Promise.race([play(), cut])
    if (live) { this.text = null; this.cut = null }
    return done
  }

  private playClip(url: string, text: string) {
    return new Promise<void>((res, rej) => {
      this.el.onended = () => res()
      this.el.onerror = () => rej(new Error('playback'))
      this.el.src = url
      this.text = text
      this.play().catch(rej)
    })
  }

  /** Pausing before sound has started looks like a playback failure, so note when it really starts. */
  private async play() {
    const id = this.id
    this.sounding = false
    await this.el.play()
    if (id === this.id) this.sounding = true
  }

  private browserVoice(text: string) {
    return new Promise<void>((res) => {
      // With no voice at all, leave the words on screen long enough to read.
      const wait = setTimeout(res, Math.max(1500, text.length * 110))
      if (!('speechSynthesis' in window)) return
      const u = new SpeechSynthesisUtterance(text)
      u.lang = this.lang
      u.rate = 0.9
      const voice = speechSynthesis.getVoices().find((v) => v.lang.replace('_', '-') === this.lang)
      if (voice) u.voice = voice
      u.onstart = () => { this.text = text }
      u.onend = () => { clearTimeout(wait); res() }
      speechSynthesis.speak(u)
    })
  }

  /** A number for the clip that is sounding now. The phone's own backup voice cannot be paused reliably, so it does not count. */
  get playing(): number | null { return this.text !== null && this.sounding ? this.id : null }
  /** False while it is holding its breath for someone else. */
  get speaking() { return this.text !== null && !(this.sounding && this.el.paused) }
  /** Go quiet for a moment, then carry on from just before that point. */
  hold() {
    this.heldAt = this.el.currentTime
    this.el.pause()
  }
  release() {
    if (this.playing === null) return
    const id = this.id
    // Step back a little: browsers can lose the last part of a word when they pause.
    this.el.currentTime = Math.max(0, this.heldAt - 0.3)
    void this.play().catch(() => { if (id === this.id) this.el.onerror?.(new Event('error')) })
  }

  stop() {
    this.cut?.()
    this.cut = null
    this.text = null
    this.id++
    this.sounding = false
    this.el.onended = this.el.onerror = null
    this.el.pause()
    if ('speechSynthesis' in window) speechSynthesis.cancel()
  }

  dispose() {
    this.stop()
    for (const c of this.clips.values()) c.then((u) => URL.revokeObjectURL(u), () => {})
    this.clips.clear()
  }
}

export type MicStatus = 'off' | 'starting' | 'listening' | 'denied' | 'lost'

export const MIC_SOUND = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }

export class Mic {
  private stream: MediaStream | null = null
  private ctx: AudioContext | null = null
  private ws: WebSocket | null = null
  private retries = 0
  private stopped = false
  private ready = false
  private retry: ReturnType<typeof setTimeout> | undefined

  constructor(private lang: Lang, private onMessage: (m: SttMessage) => void, private onStatus: (s: MicStatus) => void, private onLevel: (level: number) => void) {}

  /** Says "listening" only when sound is really reaching the server. */
  private report() {
    if (this.stopped) return
    const track = this.stream?.getAudioTracks()[0]
    if (!track || track.readyState === 'ended' || track.muted || this.ctx?.state !== 'running') return this.onStatus('lost')
    this.onStatus(this.ready ? 'listening' : this.retries > 4 ? 'lost' : 'starting')
  }

  /** After a lock, a phone call or a lost connection: pick the microphone up again if the phone allows it. */
  async wake() {
    if (this.stopped || !this.stream) return
    if (this.ctx && this.ctx.state !== 'running') await this.ctx.resume().catch(() => {})
    if (this.stopped) return
    // Until start() has made the first connection, there is nothing to pick up.
    if (this.ws && this.ws.readyState >= WebSocket.CLOSING) { clearTimeout(this.retry); this.retries = 0; this.connect() }
    this.report()
  }

  /** Call from a tap, so the browser allows the microphone and audio. `asked` is a request that also covers the camera. */
  async start(asked?: Promise<MediaStream>) {
    this.onStatus('starting')
    try {
      const ctx = (this.ctx = new AudioContext())
      const resumed = ctx.resume()
      const alone = () => navigator.mediaDevices.getUserMedia({ audio: MIC_SOUND })
      // Without a camera the microphone still matters, so ask again for it alone.
      this.stream = asked ? await asked.then((s) => new MediaStream(s.getAudioTracks()), alone) : await alone()
      if (this.stopped) return this.stop()
      await resumed
      await ctx.audioWorklet.addModule('/pcm-worklet.js')
      const node = new AudioWorkletNode(ctx, 'pcm', { numberOfOutputs: 0 })
      node.port.onmessage = (e: MessageEvent<ArrayBuffer>) => {
        this.onLevel(loudness(new Int16Array(e.data)))
        if (this.ws?.readyState === WebSocket.OPEN && this.ws.bufferedAmount < 64_000) this.ws.send(e.data)
      }
      ctx.createMediaStreamSource(this.stream).connect(node)
      // A phone call or another app can take the microphone away.
      const track = this.stream.getAudioTracks()[0]!
      track.onended = track.onmute = track.onunmute = ctx.onstatechange = () => this.report()
    } catch {
      this.stop()
      return this.onStatus('denied')
    }
    this.connect()
  }

  private connect() {
    if (this.stopped) return
    this.ready = false
    const ws = (this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/stt?lang=${this.lang}`))
    ws.binaryType = 'arraybuffer'
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data as string) as SttMessage
      if (m.type === 'ready') { this.retries = 0; this.ready = true; this.report() }
      this.onMessage(m)
    }
    ws.onclose = () => {
      if (this.stopped || ws !== this.ws) return
      this.ready = false
      if (this.retries++ < 4) this.retry = setTimeout(() => this.connect(), 250 * 2 ** this.retries)
      this.report()
    }
  }

  stop() {
    this.stopped = true
    clearTimeout(this.retry)
    this.ws?.close()
    this.stream?.getTracks().forEach((t) => t.stop())
    if (this.ctx && this.ctx.state !== 'closed') void this.ctx.close()
  }
}
