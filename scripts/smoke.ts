// Live check of every Sarvam endpoint, through our own server. Needs SARVAM_API_KEY.
// Uses only the made-up sample sheet and synthetic speech.
import { readFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { WebSocket } from 'ws'
import { buildApp } from '../src/server/app.ts'
import { apiKey, MODELS, VOICES } from '../src/server/sarvam.ts'
import { contextOf, NO_PROFILE } from '../src/shared/context.ts'
import { createSession, reduce } from '../src/shared/engine.ts'
import { confirmPlan } from '../src/shared/plan.ts'
import { samplePlan } from '../src/shared/sample.ts'
import type { ExtractStatus, Lang, SttMessage } from '../src/shared/types.ts'

if (!apiKey()) { console.error('Set SARVAM_API_KEY in .env first.'); process.exit(1) }
const app = await buildApp()
await app.listen({ port: 0, host: '127.0.0.1' })
const base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`
const post = async (path: string, body: unknown) => {
  const r = await fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  if (!r.ok) throw new Error(`${r.status} ${await r.text()}`)
  return r
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function pcm(text: string, lang: Lang): Promise<Buffer> {
  const r = await fetch('https://api.sarvam.ai/text-to-speech/stream', {
    method: 'POST', headers: { 'content-type': 'application/json', 'api-subscription-key': apiKey() },
    body: JSON.stringify({ text, language_code: lang, speaker: VOICES[lang], model: MODELS.tts, speech_sample_rate: 16000, output_audio_codec: 'linear16' }),
  })
  if (!r.ok) throw new Error(`speech for the test: ${r.status}`)
  const b = Buffer.from(await r.arrayBuffer())
  return b.subarray(0, 4).toString() === 'RIFF' ? b.subarray(44) : b
}

async function hear(text: string, lang: Lang): Promise<string> {
  const speech = await pcm(text, lang)
  const audio = Buffer.concat([Buffer.alloc(16_000), speech, Buffer.alloc(48_000)])
  const ws = new WebSocket(`${base.replace('http', 'ws')}/api/stt?lang=${lang}`)
  const got: string[] = []
  let speechEnds = 0
  return new Promise((res, rej) => {
    const t = setTimeout(() => { ws.close(); rej(new Error(`no final transcript. Got: ${got.join(' / ') || 'nothing'}`)) }, 20_000)
    ws.on('error', rej)
    ws.on('message', async (d) => {
      const m = JSON.parse(String(d)) as SttMessage
      if (m.type === 'error') { clearTimeout(t); rej(new Error(m.message)) }
      if (m.type === 'ready') {
        for (let i = 0; i < audio.length; i += 3200) {
          ws.send(audio.subarray(i, i + 3200))
          if (!speechEnds && i >= 16_000 + speech.length) speechEnds = performance.now()
          await sleep(100)
        }
      }
      if (m.type === 'partial' || m.type === 'final') got.push(`${m.type} "${m.text}"${speechEnds ? ` ${Math.round(performance.now() - speechEnds)} ms after speech` : ' during speech'}`)
      if (m.type === 'final') { clearTimeout(t); ws.close(); res(got.join(' / ')) }
    })
  })
}

async function extract(): Promise<string> {
  const body = new FormData()
  body.set('file', new Blob([readFileSync('samples/sheet-1-knee.png')], { type: 'image/png' }), 'sheet.png')
  const { token } = (await (await fetch(`${base}/api/extract`, { method: 'POST', body })).json()) as { token: string }
  for (;;) {
    const s = (await (await fetch(`${base}/api/extract/${token}`)).json()) as ExtractStatus
    if (s.state === 'failed') throw new Error(s.message)
    if (s.state === 'done') {
      const e = s.plan.exercises
      return `${e.length} exercises, first "${e[0]?.name}", confidence ${e[0]?.confidence ?? 'NOT RETURNED (check annotation nesting)'}`
    }
    await sleep(1000)
  }
}

const checks: [string, () => Promise<string>][] = [
  ...(Object.keys(VOICES) as Lang[]).map((lang): [string, () => Promise<string>] => [`${MODELS.tts} ${lang}`, async () => `${(await (await post('/api/tts', { text: '1.', lang })).arrayBuffer()).byteLength} bytes`]),
  [MODELS.prism, async () => JSON.stringify(await (await post('/api/classify', { text: 'ghutne mein kuch ajeeb sa lag raha hai' })).json())],
  [MODELS.chat, async () => JSON.stringify(await (await post('/api/wording', { texts: ['Bend your knee to 90 degrees.'], lang: 'hi-IN' })).json())],
  ...(['en-IN', 'hi-IN'] as const).map((lang): [string, () => Promise<string>] => [`${MODELS.talk} ${lang}`, async () => {
    process.env.CHAT = 'on'
    const s = reduce(createSession(confirmPlan(samplePlan(), 0)), { type: 'START' }, 0)
    return JSON.stringify(await (await post('/api/chat', { text: lang === 'hi-IN' ? 'यह वाली क्यों कर रहे हैं?' : 'why am I doing this one?', lang, context: contextOf(s, lang), profile: NO_PROFILE, turns: [], refer: false })).json())
  }]),
  [`${MODELS.stt} hi-IN`, () => hear('रुको', 'hi-IN')],
  [`${MODELS.stt} en-IN`, () => hear('It hurts, stop', 'en-IN')],
  [`${MODELS.stt} kn-IN`, () => hear('ನಿಲ್ಲಿಸಿ', 'kn-IN')],
  [`Document AI (${process.env.EXTRACT_PATH || 'extract'})`, extract],
]
let failed = 0
await Promise.all(checks.map(async ([name, run]) => {
  const t = performance.now()
  try { const out = await run(); console.log(`PASS  ${name}  ${Math.round(performance.now() - t)} ms\n      ${out}`) }
  catch (e) { failed++; console.log(`FAIL  ${name}  ${Math.round(performance.now() - t)} ms\n      ${(e as Error).message}`) }
}))
await app.close()
process.exit(failed ? 1 : 0)
