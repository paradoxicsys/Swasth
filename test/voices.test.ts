import { afterEach, beforeAll, expect, test, vi } from 'vitest'
import { buildApp } from '../src/server/app.ts'
import { MAN, VOICES, voiceFor } from '../src/server/sarvam.ts'
import { learnAll } from '../src/server/tongues.ts'
import { fixedPrompts, promptsFor } from '../src/shared/lines.ts'
import { moveFor } from '../src/shared/moves.ts'
import { samplePlan, workoutPlan } from '../src/shared/sample.ts'
import { stageIn } from '../src/web/stage.ts'
import { words } from '../src/web/words.ts'
import type { Lang } from '../src/shared/types.ts'

beforeAll(async () => { await learnAll() })
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })

test('the voice follows the figure in every language', () => {
  for (const id of Object.keys(VOICES) as Lang[]) {
    expect(voiceFor(id, 'man').speaker).toBe(MAN)
    expect(voiceFor(id, 'woman').speaker).toBe(VOICES[id])
  }
})

test('the man and the woman never share a saved clip', async () => {
  vi.stubEnv('SARVAM_API_KEY', 'test')
  const asked: string[] = []
  vi.stubGlobal('fetch', vi.fn(async (_: string, init: RequestInit) => { asked.push(JSON.parse(String(init.body)).speaker); return new Response('mp3') }))
  const app = await buildApp(), text = fixedPrompts('hi-IN')[0]!
  for (const who of ['man', 'woman', 'man', 'woman']) expect((await app.inject({ method: 'POST', url: '/api/tts', payload: { text, lang: 'hi-IN', who } })).statusCode).toBe(200)
  expect(asked).toEqual([MAN, VOICES['hi-IN']])
  expect((await app.inject({ method: 'POST', url: '/api/tts', payload: { text, lang: 'hi-IN', who: 'robot' } })).statusCode).toBe(400)
})

test('no spoken line says whether the voice is a man or a woman', () => {
  // "I count", "I can" and "I am looking" end differently for a man and a woman in these languages.
  const shows: Record<string, RegExp> = {
    'hi-IN': /ूँग[ाी]|[तह][ाी] हूँ|रह[ाी] हूँ|मैं [^।?]*(?:रह[ाी] था|रही थी)/u, 'pa-IN': /ਾਂਗ[ਾੀ]|ਦ[ਾੀ] ਹਾਂ|ਰਹੀ ਹਾਂ|ਰਿਹਾ ਹਾਂ|ਮੈਂ [^।?]*(?:ਰਿਹਾ|ਰਹੀ) ਸੀ/u,
    'gu-IN': /રહ્યો છું|રહી છું|હું [^.?]*(?:ગયો|ગઈ|ધીમો|ધીમી)/u, 'mr-IN': /मी [^.?]*(?:शकतो|शकते|होतो|होते|मोजतो|मोजते|पाहतो|पाहते)(?![\u0900-\u097f])/u,
  }
  for (const [lang, re] of Object.entries(shows)) {
    const l = lang as Lang, all = [...fixedPrompts(l), ...[...samplePlan().exercises, ...workoutPlan().exercises].flatMap((e) => promptsFor(e, l, { teach: !!moveFor(e), watched: true, first: true }))]
    expect(all.length).toBeGreaterThan(50)
    expect(all.filter((t) => re.test(t)), lang).toEqual([])
    // The labels on the screen speak for the same voice. “Why am I doing this one?” is what the user would say.
    const labels = [stageIn(l), ...['Listening. Tell your physio how it went.', 'Listening. Ask me to read the report, save it as a PDF, write a note or send it.'].map((t) => words(l)(t))]
    expect(JSON.stringify(labels).match(re), `${lang} labels`).toBeNull()
  }
})
