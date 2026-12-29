import { loudness } from '../shared/bargein.ts'
import type { Lang, Sounds, SttMessage } from '../shared/types.ts'

const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA='

// Measured with real speech, 27 Dec 2026: our echo is reported as a prompt ends, a quick "shuru" no sooner than 780 ms after.
const ECHO_MS = 500
const BEFORE_MS = 2500
/** How loud it goes on speaking while somebody else talks. */
const HUSHED = 0.3
/** Longest wait for Sarvam's voice before the phone's own takes over. A pain message cannot wait. */
const LATE_MS = { urgent: 2500, usual: 6000 }
/** After the voice service has failed, the phone's voice stays for this long. Two voices taking turns sound like two people. */
const PHONE_MS = 30_000
/** Clips fetched ahead at the same time. More than this and Sarvam refuses some. */
const AHEAD = 3

/** A clip to fetch before it is needed. */
interface Ahead { text: string; lang: Lang; urgent: boolean; batch: number; n: number; done: () => void }

/** Plays one prompt at a time through a single element, which iOS unlocks on the first tap. */
/** A soft, short tone (0.16 s at 520 Hz), made here so that nothing has to be fetched. */
const TONE = (() => {
  const rate = 8000, n = Math.round(rate * 0.16), bytes = new Uint8Array(44 + n), v = new DataView(bytes.buffer)
  const put = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)))
  put(0, 'RIFF'); v.setUint32(4, 36 + n, true); put(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); put(36, 'data'); v.setUint32(40, n, true)
  for (let i = 0; i < n; i++) v.setUint8(44 + i, Math.round(128 + 22 * Math.sin((Math.PI * i) / n) * Math.sin((2 * Math.PI * 520 * i) / rate)))
  return `data:audio/wav;base64,${btoa(String.fromCharCode(...bytes))}`
})()

export class Speaker {
  /** The one that may be heard. Another page or a slow answer must never speak over it. */
  private static sole: Speaker | null = null
  private el = new Audio()
  private clips = new Map<string, Promise<string>>()
  private cut: (() => void) | null = null
  private heldAt = 0
  private id = 0
  private sounding = false
  /** The soft tone is playing. It has no words, so nothing can be its echo. */
  private toning = false
  private gone = false
  private phoneUntil = 0
  private fetching = 0
  private queue: Ahead[] = []
  private batch = 0
  /** Clips that are here, so that they can be played at once. */
  private here = new Set<string>()
  private rate = 1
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

  /** `lang` changes when the user changes language. */
  constructor(public lang: Lang, private useSarvam: boolean, private who: Sounds = 'woman') {
    this.el.volume = HUSHED
    this.ducks = this.el.volume < 1
    this.el.volume = 1
  }
  /** iPhones do not let a page change the volume. There it can only fall silent. */
  readonly ducks: boolean

  /** 1 is the usual speed. `pace` 1.5, 2 and 2.5 are clearly slower, and still sound like speech. */
  pace(pace: number) { this.rate = 1 / (1 + (pace - 1) * 0.25) }

  unlock() {
    this.el.src = SILENCE
    void this.el.play().catch(() => {})
    if ('speechSynthesis' in window) speechSynthesis.getVoices()
  }

  private clip(text: string, lang: Lang, ahead = false): Promise<string> {
    const key = `${lang}:${text}`
    let c = this.clips.get(key)
    if (!c) {
      c = fetch('/api/tts', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, lang, who: this.who, ...(ahead && { ahead }) }), signal: AbortSignal.timeout(9000),
      }).then(async (r) => {
        if (!r.ok) throw new Error('tts')
        const url = URL.createObjectURL(await r.blob())
        this.here.add(key)
        return url
      })
      this.clips.set(key, c)
      c.catch(() => this.clips.delete(key))
    }
    return c
  }

  private get onPhone() { return performance.now() < this.phoneUntil }
  private phoneVoice(lang: Lang) {
    return 'speechSynthesis' in window ? speechSynthesis.getVoices().find((v) => v.lang.replace('_', '-') === lang) : undefined
  }

  /** Tries a second time when it is refused, but never waits past the limit. */
  private async clipSoon(text: string, lang: Lang, urgent: boolean, wanted: () => boolean): Promise<string> {
    let timer: ReturnType<typeof setTimeout> | undefined
    const late = new Promise<never>((_, rej) => { timer = setTimeout(() => rej(new Error('late')), LATE_MS[urgent || this.onPhone ? 'urgent' : 'usual']) })
    const again = async () => { await new Promise((r) => setTimeout(r, 300)); return this.clip(text, lang) }
    try {
      return await Promise.race([this.clip(text, lang).catch(again), late])
    } catch (e) {
      // A line that was cut off says nothing about the next one.
      if (wanted()) this.phoneUntil = performance.now() + PHONE_MS
      throw e
    } finally { clearTimeout(timer) }
  }

  /** Fetches ahead, a few at a time: safety messages first, then whatever was asked for last. Failures are retried when the prompt is needed. */
  async prepare(texts: string[], lang = this.lang, urgent = false) {
    if (!this.useSarvam) return
    const batch = ++this.batch
    const all = [...new Set(texts)].filter((t) => !this.clips.has(`${lang}:${t}`)).map((text, n) => new Promise<void>((done) => { this.queue.push({ text, lang, urgent, batch, n, done }) }))
    this.pump()
    await Promise.all(all)
  }
  private pump() {
    const first = (a: Ahead, b: Ahead) => Number(b.urgent) - Number(a.urgent) || (a.urgent ? a.batch - b.batch : b.batch - a.batch) || a.n - b.n
    while (this.fetching < AHEAD && this.queue.length) {
      const job = this.queue.sort(first).shift()!
      this.fetching++
      void (this.gone ? Promise.resolve() : this.clip(job.text, job.lang, !job.urgent)).catch(() => {}).then(() => { this.fetching--; job.done(); this.pump() })
    }
  }

  /** Resolves true when the prompt was finished, false when it was interrupted. */
  async say(text: string, urgent = false): Promise<boolean> {
    if (this.gone) return false
    if (Speaker.sole !== this) Speaker.sole?.stop()
    Speaker.sole = this
    const lang = this.lang
    this.stop()
    let live = true
    const cut = new Promise<false>((res) => { this.cut = () => { live = false; res(false) } })
    const play = async (): Promise<true> => {
      // A pain message that is here is never given to the phone, and nothing is given to a phone that cannot speak the language.
      const keepsPhone = this.onPhone && !!this.phoneVoice(lang) && !(urgent && this.here.has(`${lang}:${text}`))
      if (this.useSarvam && !keepsPhone) {
        try {
          const url = await this.clipSoon(text, lang, urgent, () => live)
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
      // A new clip starts at the default speed, so both are set.
      this.el.defaultPlaybackRate = this.el.playbackRate = this.rate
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
      u.rate = 0.9 * this.rate
      const voice = this.phoneVoice(this.lang)
      if (voice) u.voice = voice
      u.onstart = () => { this.text = text }
      u.onend = () => { clearTimeout(wait); res() }
      speechSynthesis.speak(u)
    })
  }

  /** A number for the clip that is sounding now. The phone's own backup voice cannot be paused reliably, so it does not count. */
  get playing(): number | null { return (this.text !== null || this.toning) && this.sounding ? this.id : null }
  /** The tone is too short to go quiet for. */
  get tone() { return this.toning }
  /** False while it is holding its breath for someone else. */
  get speaking() { return this.text !== null && !(this.sounding && this.el.paused) }
  /** Somebody else is talking: go on more softly. Where that cannot be done, fall silent and carry on from just before that point. */
  hold() {
    if (this.ducks) { this.el.volume = HUSHED; return }
    this.heldAt = this.el.currentTime
    this.el.pause()
  }
  release() {
    if (this.ducks) { this.el.volume = 1; return }
    if (this.playing === null) return
    const id = this.id
    // Step back a little: browsers can lose the last part of a word when they pause.
    this.el.currentTime = Math.max(0, this.heldAt - 0.3)
    void this.play().catch(() => { if (id === this.id) this.el.onerror?.(new Event('error')) })
  }

  /** For somebody who cannot see the screen. Never over a sentence, and through the same player, so the microphone knows it is ours. */
  async soft() {
    if (this.text !== null || this.cut || this.toning) return
    this.stop()
    const id = this.id
    this.toning = true
    const over = () => { if (id === this.id) { this.toning = this.sounding = false } }
    this.el.onended = this.el.onerror = over
    this.el.src = TONE
    await this.play().catch(over)
  }

  stop() {
    this.toning = false
    this.cut?.()
    this.cut = null
    this.text = null
    this.id++
    this.sounding = false
    this.el.onended = this.el.onerror = null
    this.el.pause()
    if (this.ducks) this.el.volume = 1
    if ('speechSynthesis' in window) speechSynthesis.cancel()
  }

  /** For good: an answer that comes after the page has gone is not spoken. */
  dispose() {
    this.gone = true
    this.stop()
    if (Speaker.sole === this) Speaker.sole = null
    for (const c of this.clips.values()) c.then((u) => URL.revokeObjectURL(u), () => {})
    this.clips.clear()
  }
}

export type MicStatus = 'off' | 'starting' | 'listening' | 'denied' | 'lost'

export const MIC_SOUND = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }

/** Longest wait between two tries to be heard again, and once it has failed for a while. Each try can cost a minute of the daily limit. */
const RETRY_MS = 5000, RETRY_LATER_MS = 15_000

export class Mic {
  private stream: MediaStream | null = null
  private ctx: AudioContext | null = null
  private ws: WebSocket | null = null
  private retries = 0
  private stopped = false
  private ready = false
  private worked = false
  private retry: ReturnType<typeof setTimeout> | undefined

  private next: WebSocket | null = null
  private midSentence = false
  private sentenceOver: (() => void) | null = null

  constructor(private lang: Lang, private onMessage: (m: SttMessage) => void, private onStatus: (s: MicStatus) => void, private onLevel: (level: number) => void) {}

  get alive() { return !this.stopped && !!this.stream }
  /** The page changes, but the microphone stays open: from now on it reports to somebody else. */
  hand(onMessage: (m: SttMessage) => void, onStatus: (s: MicStatus) => void, onLevel: (level: number) => void) {
    this.onMessage = onMessage; this.onStatus = onStatus; this.onLevel = onLevel
    this.report()
  }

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
        for (const ws of [this.ws, this.next]) if (ws?.readyState === WebSocket.OPEN && ws.bufferedAmount < 64_000) ws.send(e.data)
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

  private open(): WebSocket {
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/stt?lang=${this.lang}`)
    ws.binaryType = 'arraybuffer'
    return ws
  }

  private connect() {
    if (this.stopped) return
    this.ready = false
    this.use(this.open())
  }

  private use(ws: WebSocket) {
    this.ws = ws
    this.midSentence = false
    ws.onmessage = (e) => {
      if (ws !== this.ws) return
      const m = JSON.parse(e.data as string) as SttMessage
      if (m.type === 'ready') { this.retries = 0; this.ready = this.worked = true; this.report() }
      if (m.type === 'speech_start') this.midSentence = true
      this.onMessage(m)
      if (m.type === 'final') { this.midSentence = false; this.sentenceOver?.() }
    }
    ws.onclose = () => {
      if (this.stopped || ws !== this.ws) return
      this.ready = false
      // Somebody across the room cannot tap, so once it has worked it is tried again for as long as the session lasts.
      if (this.retries++ < 4 || this.worked) this.retry = setTimeout(() => this.connect(), this.retries > 8 ? RETRY_LATER_MS : Math.min(RETRY_MS, 250 * 2 ** this.retries))
      this.report()
    }
  }

  /** Listen in another language. The old connection stays until the new one is ready and the sentence is over, so nothing goes unheard. */
  listenIn(lang: Lang) {
    if (this.stopped || lang === this.lang) return
    this.lang = lang
    this.next?.close()
    this.sentenceOver = null
    if (this.ws?.readyState !== WebSocket.OPEN) return // the next connection will use it
    const ws = (this.next = this.open())
    const move = () => {
      if (this.stopped || ws !== this.next) return
      this.next = this.sentenceOver = null
      const old = this.ws
      this.use(ws)
      old?.close()
      this.retries = 0
      this.ready = true
      this.onMessage({ type: 'ready' })
      this.report()
    }
    ws.onmessage = (e) => {
      if ((JSON.parse(e.data as string) as SttMessage).type !== 'ready') return
      if (!this.midSentence) return move()
      this.sentenceOver = move
      setTimeout(move, 3000)
    }
    // If it cannot connect, the old one goes on listening.
    ws.onclose = () => { if (ws === this.next) this.next = this.sentenceOver = null }
  }

  stop() {
    this.stopped = true
    clearTimeout(this.retry)
    this.next?.close()
    this.ws?.close()
    this.stream?.getTracks().forEach((t) => t.stop())
    if (this.ctx && this.ctx.state !== 'closed') void this.ctx.close()
  }
}
