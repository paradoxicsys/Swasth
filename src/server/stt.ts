import { WebSocket } from 'ws'
import type { Lang, SttMessage } from '../shared/types.ts'
import { spend } from './guard.ts'
import { apiKey, sttUrl } from './sarvam.ts'

const MAX_SESSION_MS = 40 * 60_000
const MAX_OPEN = 20
let open = 0

/** Browser sends raw 16 kHz PCM frames; Saaras gets base64 JSON. Audio is passed on, never kept. */
export function relay(browser: WebSocket, lang: Lang, ip: string): void {
  const send = (m: SttMessage) => browser.readyState === WebSocket.OPEN && browser.send(JSON.stringify(m))
  const refuse = (message: string) => { send({ type: 'error', message, fatal: true }); browser.close(1013) }

  if (!apiKey()) return refuse('Voice control is not set up on this server.')
  if (open >= MAX_OPEN) return refuse('Too many people are using voice control right now.')
  try { spend('stt_minutes', ip) } catch (e) { return refuse((e as Error).message) }

  open++
  const saaras = new WebSocket(sttUrl(lang), { headers: { 'api-subscription-key': apiKey() }, handshakeTimeout: 8000 })
  let bytesThisSecond = 0
  const perSecond = setInterval(() => { bytesThisSecond = 0 }, 1000)
  const perMinute = setInterval(() => { try { spend('stt_minutes', ip) } catch (e) { refuse((e as Error).message) } }, 60_000)
  const limit = setTimeout(() => refuse('This voice session reached its time limit.'), MAX_SESSION_MS)
  let closed = false
  const close = () => {
    if (closed) return
    closed = true
    open--
    clearInterval(perSecond); clearInterval(perMinute); clearTimeout(limit)
    if (saaras.readyState === WebSocket.OPEN) saaras.send(JSON.stringify({ event: 'end' }))
    saaras.close()
    browser.close()
  }

  browser.on('message', (data, isBinary) => {
    if (!isBinary || saaras.readyState !== WebSocket.OPEN) return
    const frame = data as Buffer
    bytesThisSecond += frame.length
    if (bytesThisSecond > 96_000) return // three times real time: not a microphone
    saaras.send(JSON.stringify({ event: 'audio_input', audio: frame.toString('base64') }))
  })
  browser.on('close', close)
  browser.on('error', close)

  saaras.on('message', (data) => {
    let m: { event?: string; text?: string; utterance_idx?: number; is_fatal?: boolean; code?: string | number }
    // Anything that is not an object must not take the server down with it.
    try { m = JSON.parse(String(data)) ?? {} } catch { return }
    const utterance = m.utterance_idx ?? 0
    if (m.event === 'session.begin') send({ type: 'ready' })
    else if (m.event === 'vad.speech_start') send({ type: 'speech_start', utterance })
    else if (m.event === 'transcript.partial') send({ type: 'partial', text: m.text ?? '', utterance })
    else if (m.event === 'transcript.final') send({ type: 'final', text: m.text ?? '', utterance })
    else if (m.event === 'error') {
      console.warn(JSON.stringify({ stt_error: m.code, fatal: !!m.is_fatal }))
      send({ type: 'error', message: 'Voice control had a problem.', fatal: !!m.is_fatal })
    }
  })
  saaras.on('error', (e) => { console.warn(JSON.stringify({ stt_socket: e.message })); send({ type: 'error', message: 'Voice control could not connect.', fatal: true }) })
  saaras.on('close', close)
}
