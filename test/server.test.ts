import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { confidencesFor, withSheetConfidence, withSheetWarning } from '../src/server/extract.ts'
import { buildApp, sniff } from '../src/server/app.ts'
import landing from '../vite.landing.ts'

const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0])
const upload = (data: Buffer) => {
  const b = 'xxboundaryxx'
  return {
    method: 'POST' as const, url: '/api/extract', headers: { 'content-type': `multipart/form-data; boundary=${b}` },
    payload: Buffer.concat([Buffer.from(`--${b}\r\ncontent-disposition: form-data; name="file"; filename="a.png"\r\ncontent-type: image/png\r\n\r\n`), data, Buffer.from(`\r\n--${b}--\r\n`)]),
  }
}
const reply = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })

beforeEach(() => { process.env.SARVAM_API_KEY = 'test-key' })
afterEach(() => { vi.unstubAllGlobals(); delete process.env.SARVAM_API_KEY })

describe('server, with Sarvam faked from its documented replies', () => {
  it('reads a sheet and flags what has no confidence', async () => {
    const seen: string[] = []
    vi.stubGlobal('fetch', async (url: string) => {
      seen.push(url.replace('https://api.sarvam.ai', ''))
      if (url.endsWith('/extract')) return reply({ job_id: 'j1', status: 'pending' })
      if (url.endsWith('/status')) return reply({ status: 'completed' })
      return reply({
        result: { exercises: [{ name: 'Heel slides', repetitions: 10, hold_seconds: 5, source_text: 'Heel slides 10 reps' }] },
        annotations: { exercises: [{ name: { confidence: 0.97 }, repetitions: { confidence: 0.95 }, hold_seconds: { confidence: 0.99 } }] },
      })
    })
    const app = await buildApp()
    const { token } = (await app.inject(upload(png))).json()
    await vi.waitFor(async () => expect((await app.inject(`/api/extract/${token}`)).json().state).toBe('done'))
    const { plan } = (await app.inject(`/api/extract/${token}`)).json()
    expect(plan.confirmed_at).toBeNull()
    expect(plan.exercises[0].fields.repetitions.status).toBe('read')
    expect(plan.exercises[0].fields.hold_seconds.status).toBe('uncertain')
    expect(seen).toEqual(['/doc-ai/v1/job/extract', '/doc-ai/v1/job/j1/status', '/doc-ai/v1/job/j1/results'])
    expect((await app.inject({ method: 'DELETE', url: `/api/extract/${token}` })).statusCode).toBe(204)
    expect((await app.inject(`/api/extract/${token}`)).statusCode).toBe(404)
  })

  it('refuses files that are not a photo or PDF', async () => {
    expect((await (await buildApp()).inject(upload(Buffer.from('<html>')))).statusCode).toBe(415)
    expect(sniff(Buffer.from('%PDF-1.7'))?.ext).toBe('pdf')
  })

  it('caches only fixed prompts, never sheet text', async () => {
    let calls = 0
    vi.stubGlobal('fetch', async () => { calls++; return new Response(new Uint8Array([1])) })
    const app = await buildApp()
    const say = (text: string) => app.inject({ method: 'POST', url: '/api/tts', payload: { text, lang: 'en-IN' } })
    await say('Hold.'); await say('Hold.')
    expect(calls).toBe(1)
    await say('My private exercise.'); await say('My private exercise.')
    expect(calls).toBe(3)
  })

  it('lets pain outrank the top intent from Prism', async () => {
    vi.stubGlobal('fetch', async () => reply({ answers: { intent: { choice: 'next', probabilities: { next: 0.9 } }, pain: { noul: 0.7 }, severe: { noul: 0.1 }, unclear: { noul: 0 } } }))
    const r = await (await buildApp()).inject({ method: 'POST', url: '/api/classify', payload: { text: 'kuch ajeeb lag raha hai' } })
    expect(r.json().intent).toBe('pain_or_problem')
  })

  it('drops a translation that changes a number', async () => {
    vi.stubGlobal('fetch', async () => reply({ choices: [{ message: { content: JSON.stringify({ texts: ['घुटना 45 डिग्री मोड़िए', 'लेटिए'] }) } }] }))
    const r = await (await buildApp()).inject({ method: 'POST', url: '/api/wording', payload: { texts: ['Bend knee 90 degrees', 'Lie down'], lang: 'hi-IN' } })
    expect(r.json().texts).toEqual([null, 'लेटिए'])
  })

  it('drops a wording that names a side the sheet does not, and keeps one that was there', async () => {
    vi.stubGlobal('fetch', async () => reply({ choices: [{ message: { content: JSON.stringify({ texts: ['Raise the other arm and your right leg', 'Slide your left heel towards you'] }) } }] }))
    const r = await (await buildApp()).inject({ method: 'POST', url: '/api/wording', payload: { texts: ['Raise arm and leg of opposite sides', 'Left heel: slide to body'], lang: 'en-IN' } })
    expect(r.json().texts).toEqual([null, 'Slide your left heel towards you'])
  })

  it('English handed back is no translation', async () => {
    vi.stubGlobal('fetch', async () => reply({ choices: [{ message: { content: JSON.stringify({ texts: ['Roll your shoulders back', 'ଧୀରେ ବସ'] }) } }] }))
    const r = await (await buildApp()).inject({ method: 'POST', url: '/api/wording', payload: { texts: ['Roll your shoulders back', 'Sit down slowly'], lang: 'od-IN' } })
    expect(r.json().texts).toEqual([null, 'ଧୀରେ ବସ'])
  })

  it('a bad answer while the sheet is being read does not lose the reading', async () => {
    let asked = 0
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.endsWith('/extract')) return reply({ job_id: 'j2' })
      if (url.endsWith('/status')) return ++asked === 1 ? new Response('busy', { status: 429 }) : reply({ status: 'completed' })
      return reply({ result: { exercises: [{ name: 'Wall push', repetitions: 6, source_text: 'Wall push 6 reps' }] } })
    })
    const app = await buildApp(), { token } = (await app.inject(upload(png))).json()
    await vi.waitFor(async () => expect((await app.inject(`/api/extract/${token}`)).json().state).toBe('done'), 5000)
    expect(asked).toBe(2)
  })

  it('never returns the key or upstream detail in an error', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ error: { message: 'bad test-key' } }), { status: 403 }))
    const r = await (await buildApp()).inject({ method: 'POST', url: '/api/tts', payload: { text: 'Hi', lang: 'en-IN' } })
    expect(r.statusCode).toBe(502)
    expect(r.body).not.toContain('test-key')
  })
})

it('treats an unknown annotation shape as no confidence', () => {
  expect(confidencesFor({ exercises: 'odd' }, 0).name).toBeNull()
  expect(confidencesFor(null, 0).name).toBeNull()
})

it('puts a warning for the whole sheet on every exercise, and keeps an exercise\'s own', () => {
  const raw = { sheet_warning_text: '* No lifting *', exercises: [
    { name: 'Chin tuck', source_text: '1. Chin tuck x10', precautions_text: null },
    { name: 'Side bend', source_text: '2. Side bend, go slow', precautions_text: 'go slow' },
    { name: 'Shrugs', source_text: '3. Shrugs. No lifting', precautions_text: 'No lifting.' },
    { name: 'Bridge', source_text: null, precautions_text: null },
  ] }
  const out = (withSheetWarning(raw) as { exercises: { precautions_text: string; source_text: string | null }[] }).exercises
  expect(out.map((e) => e.precautions_text)).toEqual(['No lifting', 'go slow; No lifting', 'No lifting.', 'No lifting'])
  expect(out.map((e) => e.source_text)).toEqual(['1. Chin tuck x10\nNo lifting', '2. Side bend, go slow\nNo lifting', '3. Shrugs. No lifting', null])
  for (const none of [null, '', ' ** ', 7]) expect(withSheetWarning({ ...raw, sheet_warning_text: none })).toEqual({ ...raw, sheet_warning_text: none })
  expect(withSheetWarning(null)).toBeNull()
})

it('is only as sure of a joined warning as of its less sure line', () => {
  const raw = { sheet_warning_text: 'No lifting', exercises: [{ precautions_text: null }, { precautions_text: 'go slow' }] }
  const notes = { sheet_warning_text: { confidence: 0.9 }, exercises: [{ precautions_text: { confidence: 0 } }, { precautions_text: { confidence: 0.5 } }] }
  expect(withSheetConfidence(raw, notes, 0).precautions_text).toBe(0.9)
  expect(withSheetConfidence(raw, notes, 1).precautions_text).toBe(0.5)
  expect(withSheetConfidence(raw, {}, 0).precautions_text).toBeNull()
})

it('opens the introducing page at / and the app at /app, and passes on the old addresses', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'swasth-')), files = landing.build!.assetsDir!
  for (const d of ['samples', join('dist', files)]) mkdirSync(join(dir, d), { recursive: true })
  writeFileSync(join(dir, 'dist/index.html'), 'introduction')
  writeFileSync(join(dir, 'dist/app.html'), 'app')
  writeFileSync(join(dir, 'dist', files, 'a.js'), '1')
  const here = process.cwd()
  process.chdir(dir)
  try {
    const app = await buildApp()
    for (const [url, body] of [['/', 'introduction'], ['/?look=studio', 'introduction'], ['/app', 'app'], ['/app?debug=1', 'app']] as const) expect((await app.inject(url)).body, url).toBe(body)
    for (const [url, to] of [['/welcome', '/'], ['/welcome.html?look=studio', '/?look=studio'], ['/app/', '/app'], ['/app/?debug=1', '/app?debug=1']] as const) expect((await app.inject(url)).headers.location, url).toBe(to)
    expect((await app.inject(`/${files}/a.js`)).statusCode).toBe(200)
  } finally { process.chdir(here); rmSync(dir, { recursive: true }) }
})
