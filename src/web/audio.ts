import type { Lang, SttMessage } from '../shared/types.ts'

const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA='

/** Plays one prompt at a time through a single element, which iOS unlocks on the first tap. */
export class Speaker {
  private el = new Audio()
  private clips = new Map<string, Promise<string>>()
  private cut: (() => void) | null = null
  /** The words being spoken right now, used to recognise our own echo. */
  text: string | null = null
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
          const url = await this.clip(text)
          if (live) await this.playClip(url, text)
          return true
        } catch { if (live) this.onFallback?.() }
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
      this.el.play().catch(rej)
    })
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

  stop() {
    this.cut?.()
    this.cut = null
    this.text = null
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

export class Mic {
  private stream: MediaStream | null = null
  private ctx: AudioContext | null = null
  private ws: WebSocket | null = null
  private retries = 0
  private stopped = false

  constructor(private lang: Lang, private onMessage: (m: SttMessage) => void, private onStatus: (s: MicStatus) => void) {}

  /** Call from a tap, so the browser allows the microphone and audio. */
  async start() {
    this.onStatus('starting')
    try {
      const ctx = (this.ctx = new AudioContext())
      const resumed = ctx.resume()
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } })
      if (this.stopped) return this.stop()
      await resumed
      await ctx.audioWorklet.addModule('/pcm-worklet.js')
      const node = new AudioWorkletNode(ctx, 'pcm', { numberOfOutputs: 0 })
      node.port.onmessage = (e: MessageEvent<ArrayBuffer>) => {
        if (this.ws?.readyState === WebSocket.OPEN && this.ws.bufferedAmount < 64_000) this.ws.send(e.data)
      }
      ctx.createMediaStreamSource(this.stream).connect(node)
      // A phone call or another app can take the microphone away.
      this.stream.getAudioTracks()[0]!.onended = () => { if (!this.stopped) this.onStatus('lost') }
    } catch {
      this.stop()
      return this.onStatus('denied')
    }
    this.connect()
  }

  private connect() {
    if (this.stopped) return
    const ws = (this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/stt?lang=${this.lang}`))
    ws.binaryType = 'arraybuffer'
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data as string) as SttMessage
      if (m.type === 'ready') { this.retries = 0; this.onStatus('listening') }
      this.onMessage(m)
    }
    ws.onclose = () => {
      if (this.stopped) return
      if (this.retries >= 4) return this.onStatus('lost')
      this.onStatus('starting')
      setTimeout(() => this.connect(), 500 * 2 ** this.retries++)
    }
  }

  stop() {
    this.stopped = true
    this.ws?.close()
    this.stream?.getTracks().forEach((t) => t.stop())
    if (this.ctx && this.ctx.state !== 'closed') void this.ctx.close()
  }
}
