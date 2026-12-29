// Spending guardrails and usage counts. Counts only: no text, audio or file names.
const cap = (name: string, fallback: number) => {
  const n = Number(process.env[name])
  return Number.isFinite(n) && n > 0 ? n : fallback
}
const CAPS = {
  extract: cap('MAX_EXTRACT_PER_DAY', 300),
  tts: cap('MAX_TTS_PER_DAY', 8000),
  chat: cap('MAX_CHAT_PER_DAY', 3000),
  model: cap('MAX_MODEL_CALLS_PER_DAY', 4000),
  stt_minutes: cap('MAX_STT_MINUTES_PER_DAY', 1200),
}
export type Kind = keyof typeof CAPS
const PER_MINUTE: Record<Kind, number> = { extract: 6, /** Everybody on one Wi-Fi shares this, and a session starts with about 60. */ tts: 400, chat: 20, model: 40, stt_minutes: 20 }

let day = ''
let used: Record<Kind, number> = { extract: 0, tts: 0, chat: 0, model: 0, stt_minutes: 0 }
let recent = new Map<string, number>()
setInterval(() => recent.clear(), 60_000).unref()

export class LimitError extends Error {
  statusCode = 429
}

export function spend(kind: Kind, ip: string): void {
  const today = new Date().toISOString().slice(0, 10)
  if (today !== day) {
    if (day) console.log(JSON.stringify({ usage: day, ...used }))
    day = today
    used = { extract: 0, tts: 0, chat: 0, model: 0, stt_minutes: 0 }
  }
  const key = `${kind}:${ip}`
  const n = (recent.get(key) ?? 0) + 1
  if (n > PER_MINUTE[kind]) throw new LimitError('Too many requests. Wait a minute and try again.')
  if (used[kind] >= CAPS[kind]) throw new LimitError('Today’s limit for this demo has been reached.')
  recent.set(key, n)
  used[kind]++
}
export const usage = () => ({ day, used: { ...used }, caps: CAPS })
