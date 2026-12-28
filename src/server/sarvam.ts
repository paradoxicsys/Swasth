import type { State } from '../shared/engine.ts'
import type { Intent, Lang, Wish } from '../shared/types.ts'

// The only file that knows Sarvam's URLs, model IDs and field names.
// Checked against docs.sarvam.ai on 25 Dec 2026. `npm run smoke` checks them live.

const BASE = 'https://api.sarvam.ai'
export const MODELS = { stt: 'saaras:v4', tts: 'bulbul:v4-flash', chat: 'sarvam-105b', talk: 'sarvam-105b-conversations', prism: 'sarvam-prism', vision: 'sarvam-vision-v1' } as const

export const VOICES: Record<Lang, string> = {
  'hi-IN': 'ritu_hi_medical',
  'en-IN': 'shubh_en_narration_gentle',
  'kn-IN': 'hamsa_kn_narration',
  'ta-IN': 'meenakshi_ta_narration', 'te-IN': 'lavanya_te_narration', 'bn-IN': 'roopa_bn_conversational', 'mr-IN': 'mrunal_mr_narration',
  'gu-IN': 'pooja_gu_conversational', 'ml-IN': 'nimisha_ml_companion', 'pa-IN': 'harpreet_pa_narration', 'od-IN': 'soumya_or_stories',
}

export const apiKey = () => process.env.SARVAM_API_KEY?.trim() ?? ''

export class SarvamError extends Error {
  constructor(public what: string, public status: number, detail = '') {
    super(`${what} failed (${status})${detail ? `: ${detail}` : ''}`)
  }
}

async function call(what: string, path: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  if (!apiKey()) throw new SarvamError(what, 503, 'SARVAM_API_KEY is not set')
  let res: Response
  try {
    res = await fetch(BASE + path, {
      ...init,
      headers: { ...(init.headers as Record<string, string>), 'api-subscription-key': apiKey() },
      signal: AbortSignal.timeout(timeoutMs),
    })
  } catch (e) {
    throw new SarvamError(what, 504, e instanceof Error ? e.name : 'network')
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: { message?: string; code?: string } } | null
    throw new SarvamError(what, res.status, (body?.error?.code ?? body?.error?.message ?? '').slice(0, 200))
  }
  return res
}
const json = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })

export async function speak(text: string, lang: Lang): Promise<Buffer> {
  const res = await call('Text to speech', '/text-to-speech/stream', json({
    text, language_code: lang, speaker: VOICES[lang], model: MODELS.tts, pace: 0.9, output_audio_codec: 'mp3', enable_preprocessing: true,
  }), 12_000)
  return Buffer.from(await res.arrayBuffer())
}

export async function chatJson(system: string, user: string, name: string, schema: object, timeoutMs = 45_000, use: { model?: string; max_tokens?: number; temperature?: number } = {}): Promise<unknown> {
  const res = await call('Sarvam 105B', '/v2/chat/completions', json({
    model: MODELS.chat, temperature: 0, reasoning_effort: 'low', max_tokens: 8000, ...use,
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    response_format: { type: 'json_schema', json_schema: { name, schema, strict: true } },
  }), timeoutMs)
  const out = (await res.json()) as { choices?: { message?: { content?: string } }[] }
  try {
    return JSON.parse(out.choices?.[0]?.message?.content ?? '')
  } catch {
    throw new SarvamError('Sarvam 105B', 502, 'the reply was not JSON')
  }
}

const INTENTS: Partial<Record<Intent, string>> = {
  pause: 'Wants to pause or wait', resume: 'Wants to start or continue', repeat: 'Wants the instruction said again',
  next: 'Wants the next exercise', previous: 'Wants the exercise before this one', skip: 'Wants to skip this exercise',
  stop: 'Wants to end the whole session', completed: 'Says they finished the exercise or set',
  pain_or_problem: 'Reports pain, discomfort, dizziness or any physical problem',
  question: 'Asks a question about the exercise or their health', other: 'Background talk or anything else',
  go_to: 'Wants to do one particular exercise: named, numbered, or left out earlier', report: 'Wants the report or summary shown, sent, saved or printed',
}
/** The user's list, so that "the one I skipped" and "the third one" can be found. Told only to the question about it. */
export interface Listed { name: string; state: State }
const STATE: Record<State, string> = { now: 'Being done now.', done: 'Finished.', left_out: 'Skipped or left out earlier.', later: 'Still to come.' }
const listed = (list: Listed[]) => ({ none: 'No particular exercise, or only the next one or the one before', ...Object.fromEntries(list.map((e, i) => [`e${i + 1}`, `Exercise ${i + 1}${i && i === list.length - 1 ? ' and the last' : ''}: ${e.name}. ${STATE[e.state]}`])) })

export interface PrismAnswer { pain: number; severe: number; unclear: number; intent: number; halt: number; to_app: number; physio: number; top: Intent; which: { index: number | null; p: number } | null }

/** It is told nothing about the session: with that, it took one "stop" in 30 for "this set is done". (Measured on 28 Dec 2026.) */
export async function classify(transcript: string, list: Listed[] = []): Promise<PrismAnswer> {
  const res = await call('Prism', '/v2/systemone', json({
    model: MODELS.prism,
    state: { situation: 'A patient is doing home exercises, guided by a voice app. This is what the microphone heard. It may be Hindi, Hinglish, English or another Indian language.', heard: transcript },
    questions: {
      intent: { type: 'choice', instructions: 'What does the speaker want the app to do?', criteria: INTENTS },
      ...(list.length > 1 && { which: { type: 'choice', instructions: 'Which exercise on their list does the speaker want to do now?', criteria: listed(list) } }),
      pain: { type: 'noul', instructions: 'Is the speaker reporting pain, discomfort, dizziness or another physical problem?' },
      severe: { type: 'noul', instructions: 'Is the speaker reporting chest pain, breathlessness, a fall, fainting, dizziness, or new numbness or weakness?' },
      unclear: { type: 'noul', instructions: 'Is it unclear what the speaker wants?' },
      to_app: { type: 'noul', instructions: 'Is the speaker talking to the voice app: greeting it, asking it something, or telling it about their exercise, body or mood? Not talk with another person in the room, a phone call or a television.' },
      physio: { type: 'noul', instructions: 'Would answering need their own physiotherapist or doctor: changing repetitions, sets, holds, weights or how often, choosing a medicine or scan, naming a condition, predicting recovery, or judging if it is safe after an injury or operation?' },
    },
  }), 4_000)
  const { answers: a } = (await res.json()) as { answers: Record<string, { noul?: number; choice?: string; probabilities?: Record<string, number> }> }
  const top = (a.intent?.choice ?? 'other') as Intent
  const p = (k: string) => a[k]?.noul
  if (p('pain') === undefined || p('severe') === undefined || !(top in INTENTS)) throw new SarvamError('Prism', 502, 'unexpected reply')
  const each = a.intent?.probabilities ?? {}, chosen = a.which?.choice
  return { pain: p('pain')!, severe: p('severe')!, unclear: p('unclear') ?? 0, intent: each[top] ?? 0, halt: (each.stop ?? 0) + (each.pause ?? 0), to_app: p('to_app') ?? 0, physio: p('physio') ?? 0, top, which: chosen ? { index: chosen === 'none' ? null : Number(chosen.slice(1)) - 1, p: a.which?.probabilities?.[chosen] ?? 0 } : null }
}

const WISHES: Record<Wish, string> = {
  read: 'Wants the report read aloud', pdf: 'Wants the report saved, downloaded or kept as a file or PDF', print: 'Wants the report printed on paper',
  send: 'Wants the report sent or shared with someone, such as the physio or doctor', note: 'Wants to add a note or tell the physio something', quiet: 'Wants the app to stop talking or stop listening',
  other: 'Background talk or anything else',
}
/** What somebody wants done with the finished report. */
export async function wishFor(transcript: string): Promise<{ wish: Wish; pain: number; severe: number }> {
  const res = await call('Prism', '/v2/systemone', json({
    model: MODELS.prism,
    state: { situation: 'A patient has finished home exercises, guided by a voice app, and the report for their physiotherapist is on the screen. This is what the microphone heard. It may be Hindi, Hinglish, English or another Indian language.', heard: transcript },
    questions: {
      wish: { type: 'choice', instructions: 'What does the speaker want the app to do with the report?', criteria: WISHES },
      pain: { type: 'noul', instructions: 'Is the speaker reporting pain, discomfort, dizziness or another physical problem?' },
      severe: { type: 'noul', instructions: 'Is the speaker reporting chest pain, breathlessness, a fall, fainting, dizziness, or new numbness or weakness?' },
    },
  }), 4_000)
  const { answers: a } = (await res.json()) as { answers: Record<string, { noul?: number; choice?: string; probabilities?: Record<string, number> }> }
  const top = (a.wish?.choice ?? 'other') as Wish
  if (!(top in WISHES)) throw new SarvamError('Prism', 502, 'unexpected reply')
  return { wish: (a.wish?.probabilities?.[top] ?? 0) >= 0.5 ? top : 'other', pain: a.pain?.noul ?? 0, severe: a.severe?.noul ?? 0 }
}

export interface Upload { data: Buffer; filename: string; mime: string }

export async function createJob(kind: 'extract' | 'parse', file: Upload, fields: Record<string, string>): Promise<string> {
  const form = new FormData()
  form.set('file', new Blob([new Uint8Array(file.data)], { type: file.mime }), file.filename)
  for (const [k, v] of Object.entries({ model: MODELS.vision, ...fields })) form.set(k, v)
  const res = await call('Document AI', `/doc-ai/v1/job/${kind}`, { method: 'POST', body: form }, 30_000)
  const out = (await res.json()) as { job_id?: string }
  if (!out.job_id) throw new SarvamError('Document AI', 502, 'no job id')
  return out.job_id
}

export async function waitForJob(jobId: string, timeoutMs = 90_000): Promise<unknown> {
  const id = encodeURIComponent(jobId)
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const { status } = (await (await call('Document AI', `/doc-ai/v1/job/${id}/status`, {}, 15_000)).json()) as { status?: string }
    if (status === 'completed' || status === 'partially_completed') return (await call('Document AI', `/doc-ai/v1/job/${id}/results`, {}, 20_000)).json()
    if (status === 'failed' || status === 'rejected') throw new SarvamError('Document AI', 422, status)
    await new Promise((r) => setTimeout(r, 1200))
  }
  throw new SarvamError('Document AI', 504, 'timed out')
}

export function sttUrl(lang: Lang): string {
  const q = new URLSearchParams({
    // Odia is `or-IN` here and `od-IN` in the other services.
    model: MODELS.stt, language_code: lang === 'od-IN' ? 'or-IN' : lang, stream_type: 'fast', mode: 'transcribe', endpointing: 'vad',
    encoding: 'linear16', sample_rate: '16000', silence_duration_ms: '500',
  })
  return `wss://api.sarvam.ai/speech-to-text-realtime/ws?${q}`
}
