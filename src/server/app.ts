import { askMeant, ASKS, feelsMeant, type AskReply, type FeelsReply } from '../shared/asks.ts'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import multipart from '@fastify/multipart'
import fastifyStatic from '@fastify/static'
import websocket from '@fastify/websocket'
import Fastify from 'fastify'
import { z } from 'zod'
import { byTouch, fixedPrompts, promptsFor } from '../shared/lines.ts'
import { moveFor } from '../shared/moves.ts'
import { samplePlan, workoutPlan } from '../shared/sample.ts'
import { learnAll } from './tongues.ts'
import { aim, decide, forTheRoom, painMeant, THRESHOLDS, type PainReply } from '../shared/safety.ts'
import type { Classification, ExtractStatus, Lang } from '../shared/types.ts'
import { accountRoutes, accounts } from './account.ts'
import { plainWording, viaExtract, viaParse } from './extract.ts'
import { meantFor } from '../shared/reply.ts'
import { chatOn, chatRequest, converse } from './converse.ts'
import { LimitError, spend, usage } from './guard.ts'
import { TRIAL } from '../shared/trial.ts'
import { inTurn } from './queue.ts'
import { apiKey, classify, askReply, feelsReply, painReply, SarvamError, speak, wishFor } from './sarvam.ts'
import { relay } from './stt.ts'

const langSchema = z.enum(['hi-IN', 'en-IN', 'kn-IN', ...TRIAL])
const LANGS: Lang[] = [...langSchema.options]
const JOB_TTL_MS = 15 * 60_000

/** Trust the file's own first bytes, not the name or type the browser sends. */
export function sniff(b: Buffer): { mime: string; ext: string } | null {
  if (b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return { mime: 'image/jpeg', ext: 'jpg' }
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', ext: 'png' }
  if (b.subarray(0, 5).toString('latin1') === '%PDF-') return { mime: 'application/pdf', ext: 'pdf' }
  return null
}

export async function buildApp() {
  // No request log: URLs and bodies here can describe someone's treatment.
  const app = Fastify({ logger: false, trustProxy: (_addr, hop) => hop < 1, bodyLimit: 64 * 1024 })
  await app.register(multipart, { limits: { files: 1, fileSize: 12 * 1024 * 1024, fields: 0 } })
  await app.register(websocket, { options: { maxPayload: 32 * 1024 } })

  app.addHook('onSend', async (req, reply) => {
    reply.header('x-content-type-options', 'nosniff').header('referrer-policy', 'no-referrer')
    if (req.url.startsWith('/api/')) reply.header('cache-control', 'no-store')
    // The page's own rule about where it may connect does not hold in a worker, so the camera's worker gets it from here.
    if (/^\/assets\/[^?]*\.js/.test(req.url)) reply.header('content-security-policy', "connect-src 'self' blob: data:")
  })
  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof z.ZodError) return reply.code(400).send({ message: 'That request was not valid.' })
    if (err instanceof SarvamError) {
      console.warn(JSON.stringify({ sarvam: err.what, status: err.status, detail: err.message }))
      return reply.code(502).send({ message: 'The Sarvam service did not respond as expected.' })
    }
    const status = (err as { statusCode?: number }).statusCode ?? 500
    if (status >= 500) console.error(err)
    return reply.code(status).send({ message: err instanceof LimitError ? err.message : status === 413 ? 'That file is too large. The limit is 12 MB.' : 'Something went wrong.' })
  })

  app.get('/api/health', async () => ({ ok: true, sarvam: !!apiKey(), chat: !!apiKey() && chatOn(), accounts: accounts(), usage: usage() }))

  const jobs = new Map<string, ExtractStatus>()
  app.post('/api/extract', async (req, reply) => {
    if (!apiKey()) return reply.code(503).send({ message: 'Sheet reading is not set up on this server.' })
    const part = await req.file()
    if (!part) return reply.code(400).send({ message: 'Choose a photo or PDF of the sheet.' })
    const data = await part.toBuffer()
    const kind = sniff(data)
    if (!kind) return reply.code(415).send({ message: 'Use a JPG, PNG or PDF file.' })
    spend('extract', req.ip)

    const token = randomUUID()
    const started = Date.now()
    jobs.set(token, { state: 'processing' })
    setTimeout(() => jobs.delete(token), JOB_TTL_MS).unref()
    const file = { data, filename: `sheet.${kind.ext}`, mime: kind.mime }
    const path = process.env.EXTRACT_PATH === 'parse' ? 'parse' : 'extract'
    const finish = (s: ExtractStatus) => jobs.has(token) && jobs.set(token, s)
    ;(path === 'parse' ? viaParse(file) : viaExtract(file)).then(
      (plan) => finish({ state: 'done', plan, path, took_ms: Date.now() - started }),
      (e: Error) => {
        console.warn(JSON.stringify({ extract_failed: e instanceof SarvamError ? e.message : e.name, path }))
        const ours = !(e instanceof SarvamError) && !(e instanceof z.ZodError)
        const timedOut = e instanceof SarvamError && e.status === 504
        finish({ state: 'failed', retryable: true, message: ours ? `${e.message}.` : timedOut ? 'Reading took too long.' : 'The sheet could not be read.' })
      },
    )
    return { token }
  })
  app.get<{ Params: { token: string } }>('/api/extract/:token', async (req, reply) =>
    jobs.get(req.params.token) ?? reply.code(404).send({ message: 'That reading has expired. Upload the sheet again.' }))
  app.delete<{ Params: { token: string } }>('/api/extract/:token', async (req, reply) => {
    jobs.delete(req.params.token)
    return reply.code(204).send()
  })

  learnAll()
  // Our own demo plans hold nobody's details, so their sentences are kept too, and the next visitor hears them at once.
  const demos = [...samplePlan().exercises, ...workoutPlan().exercises]
  const demoPrompts = (l: Lang) => demos.flatMap((e) => [false, true].flatMap((first) => (moveFor(e) ? [false, true] : [false]).flatMap((teach) => promptsFor(e, l, { teach, watched: true, first }))))
  const fixed = new Map(LANGS.map((l) => [l, new Set([...fixedPrompts(l), ...demoPrompts(l).flatMap((t) => [t, byTouch(t)])])]))
  const audio = new Map<string, Promise<Buffer>>()
  app.post('/api/tts', async (req, reply) => {
    const { text, lang, who, ahead } = z.object({ text: z.string().trim().min(1).max(900), lang: langSchema, who: z.enum(['man', 'woman']).default('woman'), ahead: z.boolean().default(false) }).parse(req.body)
    const cacheable = fixed.get(lang)!.has(text)
    const key = `${who}:${lang}:${text}`
    let mp3 = audio.get(key)
    if (!mp3) {
      spend('tts', req.ip)
      mp3 = inTurn(() => speak(text, lang, who), ahead)
      if (cacheable) {
        audio.set(key, mp3)
        mp3.catch(() => audio.delete(key))
      }
    }
    return reply.type('audio/mpeg').send(await mp3)
  })

  app.post('/api/classify', async (req): Promise<Classification> => {
    const { text, exercises, moment } = z.object({ text: z.string().trim().min(1).max(300), exercises: z.array(z.object({ name: z.string().max(200), state: z.enum(['now', 'done', 'left_out', 'later']) })).max(40).default([]), moment: z.enum(['moving', 'waiting', 'paused', 'offered', 'resting']).default('moving') }).parse(req.body)
    spend('model', req.ip)
    const { top, which, topic, minutes, ...probabilities } = await classify(text, exercises, moment)
    return { topic, minutes, aside: forTheRoom(probabilities, top), ...aim(decide(probabilities, top), top, which, { now: exercises.findIndex((e) => e.state === 'now'), to_app: probabilities.to_app }), probabilities, thresholds: THRESHOLDS, ...meantFor(probabilities, top, topic) }
  })

  app.post('/api/pain-reply', async (req): Promise<{ answer: PainReply }> => {
    const { text } = z.object({ text: z.string().trim().min(1).max(300) }).parse(req.body)
    spend('model', req.ip)
    return { answer: painMeant(await painReply(text)) }
  })

  app.post('/api/ask-reply', async (req): Promise<{ answer: AskReply; minutes: number | null }> => {
    const { text, ask } = z.object({ text: z.string().trim().min(1).max(300), ask: z.enum(ASKS) }).parse(req.body)
    spend('model', req.ip)
    const odds = await askReply(ask, text)
    return { answer: askMeant(ask, odds), minutes: odds.minutes }
  })

  app.post('/api/feels', async (req): Promise<{ answer: FeelsReply }> => {
    const { text } = z.object({ text: z.string().trim().min(1).max(300) }).parse(req.body)
    spend('model', req.ip)
    return { answer: feelsMeant(await feelsReply(text)) }
  })

  app.post('/api/wish', async (req) => {
    const { text } = z.object({ text: z.string().trim().min(1).max(300) }).parse(req.body)
    spend('model', req.ip)
    return wishFor(text)
  })

  app.post('/api/chat', async (req, reply) => {
    if (!chatOn()) return reply.code(404).send({ message: 'Conversation is not turned on.' })
    const ask = chatRequest.parse(req.body)
    spend('chat', req.ip)
    return converse(ask)
  })

  app.post('/api/wording', async (req) => {
    const { texts, lang } = z.object({ texts: z.array(z.string().trim().min(1).max(600)).min(1).max(40), lang: langSchema }).parse(req.body)
    spend('model', req.ip)
    return { texts: await plainWording(texts, lang) }
  })

  // Its own scope, so that its errors never carry a password into a log.
  await app.register(accountRoutes)

  app.register(async (scope) => {
    scope.get('/api/stt', { websocket: true }, (socket, req) => {
      const origin = req.headers.origin
      const lang = langSchema.safeParse((req.query as { lang?: string }).lang)
      const local = process.env.NODE_ENV !== 'production'
      let host = ''
      try { host = origin ? new URL(origin).host : '' } catch { /* stays empty, so it is refused */ }
      if (!lang.success || (host !== req.headers.host && !local)) return socket.close(1008)
      relay(socket, lang.data, req.ip)
    })
  })

  await app.register(fastifyStatic, { root: resolve('samples'), prefix: '/samples/', decorateReply: false, allowedPath: (p) => p.endsWith('.png') })
  // Addresses from before the introducing page moved to / and the app to /app.
  const moved = (from: string, to: string) => app.get(from, (req, reply) => reply.redirect(to + (/\?.*/.exec(req.url)?.[0] ?? '')))
  moved('/welcome', '/'); moved('/welcome.html', '/'); moved('/app/', '/app')
  if (existsSync('dist')) await app.register(fastifyStatic, { root: resolve('dist'), preCompressed: true, extensions: ['html'] })
  return app
}
