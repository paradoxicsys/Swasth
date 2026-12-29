import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildApp } from '../src/server/app.ts'
import { contextOf, NO_PROFILE } from '../src/shared/context.ts'
import { createSession, reduce, summarise, type Session, type SessionEvent } from '../src/shared/engine.ts'
import { fixedPrompts, render } from '../src/shared/lines.ts'
import { confirmPlan } from '../src/shared/plan.ts'
import { choose, clearlyTheirs, faultIn, meantFor, stillWanted } from '../src/shared/reply.ts'
import { VoiceRouter } from '../src/shared/router.ts'
import { samplePlan } from '../src/shared/sample.ts'
import type { Intent } from '../src/shared/types.ts'

const run = (s: Session, ...evs: SessionEvent[]) => evs.reduce((x, ev) => reduce(x, ev, 1), s)
const say = (intent: Intent): SessionEvent => ({ type: 'INTENT', intent, via: 'model' })
const REPLY: SessionEvent = { type: 'REPLY', text: 'It keeps your knee moving well', refer: false }
const started = () => run(createSession(confirmPlan(samplePlan(), 0)), { type: 'START' })
/** In the middle of an exercise that the app counts. */
const counting = () => {
  const s = started()
  const index = s.exercises.findIndex((e) => e.repetitions && e.hold_seconds && !e.duration_seconds)
  expect(index).toBeGreaterThanOrEqual(0)
  const told = run({ ...s, index, phase: 'ready' }, say('resume'))
  return run(told, { type: 'SPEECH_DONE', seq: told.seq })
}
const read = (intent: Intent, x: { talk?: boolean; refer?: boolean } = {}) => ({ intent, talk: true, refer: false, ...x })

describe('who decides', () => {
  it('lets safety and clear commands win over any conversation', () => {
    for (const m of ['severe_symptom', 'pain_or_problem', 'possible_pain', 'stop', 'pause', 'next'] as const) expect(choose(read(m), true, false)).toEqual({ intent: m })
  })
  it('answers what is meant for the app, and stays silent for talk in the room', () => {
    expect(choose(read('question', { refer: true }), true, false)).toEqual({ fixed: 'ask_physio' })
    expect(choose(read('other'), true, false)).toEqual({ talk: true, otherwise: null })
    expect(choose(read('other', { talk: false }), true, false)).toBeNull()
  })
  it('never talks to its own voice, or when nobody could check the sentence for pain', () => {
    expect(choose(read('question'), true, true)).toBeNull()
    expect(choose(read('stop'), true, true)).toEqual({ intent: 'pause' })
    expect(choose(null, true, false)).toBeNull()
    expect(choose(null, true, false, 'next')).toEqual({ intent: 'pause' })
  })
  it('answers a question asked over its own counting, but takes no command from it', () => {
    expect(choose(read('question'), true, true, undefined, true)).toEqual({ talk: true, otherwise: 'question' })
    for (const m of ['next', 'skip', 'resume', 'completed'] as const) expect(choose(read(m), true, true, undefined, true)).toBeNull()
    expect(choose(read('pain_or_problem'), true, true, undefined, true)).toEqual({ intent: 'pain_or_problem' })
    expect(clearlyTheirs('why am I doing this one', ['2.', 'Hold.'])).toBe(true)
    expect(clearlyTheirs('can I do 20 instead', ['You can do it on your bed, but the chair is better.'])).toBe(true)
    expect(clearlyTheirs('you can do it on your bed', ['You can do it on your bed, but the chair is better.'])).toBe(false)
    expect(clearlyTheirs('यह वाली क्यों कर रहे हैं', ['2.', 'होल्ड।'])).toBe(true)
  })
  it('does not take its own sentences for a question', () => {
    const s = started(), e = s.exercises[0]!
    for (const lang of ['en-IN', 'hi-IN'] as const) for (const p of [...fixedPrompts(lang), render({ kind: 'instruction' }, e, lang)]) {
      const words = p.split(' ')
      for (let n = 1; n <= words.length; n++) for (const piece of [words.slice(0, n), words.slice(-n)]) expect(clearlyTheirs(piece.join(' '), ['2.', p]), piece.join(' ')).toBe(false)
    }
  })
  it('does what it did before when conversation is off, or no reply can be spoken', () => {
    expect(choose(read('question'), false, false)).toEqual({ intent: 'question' })
    expect(choose(read('other'), false, false)).toBeNull()
    expect(choose(read('other'), false, false, 'completed')).toEqual({ intent: 'pause' })
    expect(choose(read('other'), true, false, 'completed')).toEqual({ talk: true, otherwise: 'pause' })
  })
  it('counts a medicine question as meant for the app, though Prism doubts it', () => {
    expect(meantFor({ to_app: 0.04, physio: 0.97 }, 'other')).toMatchObject({ talk: true, refer: true })
    expect(meantFor({ to_app: 0.05, physio: 0.11 }, 'other')).toEqual({ talk: false, refer: false })
    expect(meantFor({ to_app: 0.1, physio: 0.1 }, 'question').talk).toBe(true)
  })
})

describe('a slow answer', () => {
  it('still counts when only the counting has gone on', () => {
    const s = counting(), then = { turn: 1, index: s.index, set: s.set }
    const later = run(s, { type: 'TICK', ms: 3000 }, { type: 'TICK', ms: 1000 })
    expect(later.seq).toBeGreaterThan(s.seq)
    expect(stillWanted(then, 1, later)).toBe(true)
  })
  it('is dropped after a newer word, another exercise, another set or a report of pain', () => {
    const s = counting(), then = { turn: 1, index: s.index, set: s.set }
    expect(stillWanted(then, 2, s)).toBe(false)
    for (const i of ['skip', 'possible_pain', 'pain_or_problem', 'stop'] as const) expect(stillWanted(then, 1, run(s, say(i))), i).toBe(false)
    expect(stillWanted(then, 1, { ...s, set: s.set + 1 })).toBe(false)
  })
})

describe('speaking a reply', () => {
  it('pauses an exercise, says how to go on once, and can be carried on', () => {
    const s = run(counting(), REPLY)
    expect(s.phase).toBe('paused')
    expect(render(s.line!, s.exercises[s.index]!, 'en-IN')).toBe('It keeps your knee moving well. Say start to go on.')
    const again = run(s, REPLY)
    expect(render(again.line!, again.exercises[again.index]!, 'en-IN')).toBe('It keeps your knee moving well.')
    expect(run(again, say('resume')).phase).toBe('exercising')
  })
  it('never speaks before the start, over the pain question, or after a stop', () => {
    const fresh = createSession(confirmPlan(samplePlan(), 0))
    for (const s of [fresh, ...(['possible_pain', 'pain_or_problem', 'severe_symptom', 'stop'] as const).map((i) => run(counting(), say(i)))]) expect(run(s, REPLY)).toBe(s)
  })
  it('keeps a question for the physio in the summary', () => {
    const s = run(counting(), { ...REPLY, refer: true } as SessionEvent)
    expect(summarise(s)[s.index]!.unanswered).toEqual([null])
  })
  it('halts for pain said over a reply, and does not take the reply for the user', () => {
    const s = run(counting(), REPLY), words = render(s.line!, s.exercises[s.index]!, 'en-IN')
    const hear = (text: string, someone: boolean) => new VoiceRouter().route({ type: 'final', text, utterance: 1 }, words, s, someone)
    for (const text of ['dard ho raha hai', 'my knee hurts', 'keeps your knee moving dard ho raha hai']) {
      const out = hear(text, true)
      expect(out && 'event' in out && out.event.type === 'INTENT' && out.event.intent, text).toBe('pain_or_problem')
    }
    expect(hear('it keeps your knee moving well', false)).toBeNull()
  })
})

describe('slower and louder', () => {
  it('always answers, and does not claim to count slower when nothing is counted', () => {
    const s = counting()
    const slow = run(s, say('slower'))
    expect([slow.line?.kind, slow.phase, slow.pace]).toEqual(['slower', 'exercising', 1.5])
    expect(run(s, say('louder')).line).toEqual({ kind: 'volume' })
    const own = s.exercises.findIndex((e) => !e.hold_seconds)
    if (own >= 0) expect(run({ ...s, index: own, phase: 'ready' }, say('slower')).line?.kind).toBe('own_pace')
  })
  it('gives the whole instruction again if it was cut off', () => {
    const s = run(started(), say('louder'))
    expect([s.phase, run(s, say('resume')).line?.kind]).toEqual(['paused', 'instruction'])
  })
  it('has every sentence ready in the cache', () => {
    const s = started(), e = s.exercises[0]!
    for (const lang of ['en-IN', 'hi-IN', 'kn-IN', 'ta-IN'] as const) for (const kind of ['slower', 'own_pace', 'volume'] as const) for (const go of [undefined, true] as const) expect(fixedPrompts(lang)).toContain(render({ kind, go }, e, lang))
  })
})

describe('checks on a reply', () => {
  const base = contextOf(counting(), 'en-IN')
  const c = { ...base, exercise: { ...base.exercise, name: 'Quad set', instruction: null, warning: null, frequency: null, repetitions: 10, hold_seconds: 5, sets: 2, rest_seconds: null, duration_seconds: null }, set: 1, reps_left: 4, seconds_left: null }
  const en = (t: string) => faultIn(t, 'en-IN', c), hi = (t: string) => faultIn(t, 'hi-IN', c)
  it('lets good ones through', () => {
    for (const t of ['It helps your knee bend more easily.', 'I cannot see you, so I cannot say. Shall I repeat the instruction?', 'Your sheet says 10 repetitions, and you have 4 left.', 'This one is good for the front of your thigh.', 'Hold each one for five seconds.', 'You can take a break and drink some water.']) expect(en(t), t).toBeNull()
    for (const t of ['इससे आपका घुटना आसानी से मुड़ता है।', 'आप आराम कर लीजिए और थोड़ा पानी पी लीजिए।', 'आपकी शीट पर दस बार लिखा है।', 'एक गहरी साँस लीजिए और आराम से कीजिए।']) expect(hi(t), t).toBeNull()
  })
  it('refuses amounts that are not on the sheet', () => {
    for (const t of ['Try 15 today.', 'Do twenty repetitions.', 'Do 5 sets.', 'Do two more.', 'You can double it.', 'Hold for 10 seconds.', 'Do it for ३० seconds.', 'Walk for 45 minutes.']) expect(en(t), t).toBe(t.includes('३') ? 'language' : 'number')
    for (const t of ['पंद्रह बार कीजिए।', 'आप ३० बार कर सकते हैं।', 'दो बार और कर लीजिए।', 'इसे दोगुना कर दीजिए।', 'बीस तक कीजिए।']) expect(hi(t), t).toBe('number')
  })
  it('refuses praise for something it cannot see', () => {
    for (const t of ['You are doing well, keep going.', "You're doing it correctly.", 'Your form looks good.']) expect(en(t), t).toBe('claim')
    for (const t of ['जी, आप सही कर रहे हैं।', 'आप इसे आराम से कर रहे हैं।']) expect(hi(t), t).toBe('claim')
  })
  it('refuses words that would halt the session, another language, and long or empty ones', () => {
    for (const t of ['Stop if you feel pain.', 'It may hurt a little.', 'Just wait a moment.']) expect(en(t), t).toBe('safety_word')
    for (const t of ['दर्द हो तो बताइए।', 'थोड़ा रुक जाइए।']) expect(hi(t), t).toBe('safety_word')
    expect(en('इससे घुटना ठीक रहता है।')).toBe('language')
    expect(en('Isse aapka ghutna theek rahega.')).toBe('language')
    expect(hi('It helps your knee.')).toBe('language')
    expect([en(' '), en('Good. '.repeat(80))]).toEqual(['empty', 'long'])
  })
})

describe('/api/chat', () => {
  const body = (x: object = {}) => ({ text: 'why this one?', lang: 'en-IN', context: contextOf(counting(), 'en-IN'), profile: NO_PROFILE, turns: [], ...x })
  const send = async (payload: object) => (await buildApp()).inject({ method: 'POST', url: '/api/chat', payload })
  /** `risk`: what the second model says about the reply. null: it cannot be reached. */
  const fake = (...answers: object[]) => reading({ advice: 0.1, safe: 0.1, allows: 0.1, astray: 0.1 }, ...answers)
  const reading = (risk: { advice: number; safe: number; allows: number; astray: number; health?: number } | null, ...answers: object[]) => {
    const asked: { model: string; messages: { content: string }[] }[] = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      if (String(url).includes('systemone')) return risk ? new Response(JSON.stringify({ answers: Object.fromEntries(Object.entries(risk).map(([k, noul]) => [k, { noul }])) })) : new Response('', { status: 500 })
      asked.push(JSON.parse(init.body as string))
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answers[Math.min(asked.length, answers.length) - 1]) } }] }), { status: 200 })
    })
    return asked
  }
  beforeEach(() => { process.env.SARVAM_API_KEY = 'test-key'; process.env.CHAT = 'on' })
  afterEach(() => { vi.unstubAllGlobals(); delete process.env.SARVAM_API_KEY; delete process.env.CHAT })

  it('is off unless it is turned on, and says so', async () => {
    delete process.env.CHAT
    expect((await send(body())).statusCode).toBe(404)
    expect((await (await buildApp()).inject('/api/health')).json().chat).toBe(false)
  })
  const good = { reply: 'It helps your knee.' }, bad = { reply: 'Do 99 more.' }
  it('tells the model what they wish for, and nothing about their health', async () => {
    const goalTold = async (health: number | undefined, goal: string) => {
      const asked = reading({ advice: 0, safe: 0, allows: 0, astray: 0, ...(health !== undefined && { health }) }, good)
      expect((await send(body({ profile: { name: 'Asha', goal, feeling: null } }))).json().reply).toBe(good.reply)
      expect(asked[0]!.messages[0]!.content).not.toContain(goal)
      return JSON.parse(asked[0]!.messages[1]!.content).about_them
    }
    expect(await goalTold(0.03, 'climb stairs')).toEqual({ name: 'Asha', goal: 'climb stairs' })
    expect(await goalTold(0.9, 'I am pregnant')).toEqual({ name: 'Asha' })
    // Nobody could tell what the note is about, so it is left out.
    expect(await goalTold(undefined, 'I am pregnant')).toEqual({ name: 'Asha' })
  })
  it('tells the model about the session, the user and what was said before', async () => {
    const asked = fake(good)
    expect((await send(body({ profile: { name: 'Asha', goal: 'climb stairs', feeling: 'tired' }, turns: [{ who: 'user', text: 'hello' }] }))).json()).toEqual({ ...good, refer: false })
    const told = JSON.parse(asked[0]!.messages[1]!.content)
    expect([told.about_them.name, told.said_before[0].text, told.heard, told.session.phase]).toEqual(['Asha', 'hello', 'why this one?', 'exercising'])
    expect(told.session.exercise.name).toBeTruthy()
  })
  it('does not mention a name nobody gave, which made the model invent one', async () => {
    const asked = fake(good)
    await send(body())
    expect(JSON.parse(asked[0]!.messages[1]!.content)).not.toHaveProperty('about_them')
    expect(asked[0]!.messages[0]!.content).toContain('Never call them by any name')
  })
  it('tries once more when a reply is refused, and never passes a refused one on', async () => {
    fake(bad, good)
    expect((await send(body())).json()).toEqual({ ...good, refer: false })
    const asked = fake(bad)
    expect((await send(body())).json()).toEqual({ reply: null, refer: false, fault: 'number' })
    expect(asked.length).toBe(2)
  })
  it('never passes on advice, or that something is safe for them, and sends that question to the physio', async () => {
    for (const risk of [{ advice: 0.4, safe: 0, allows: 0, astray: 0 }, { advice: 0, safe: 0.4, allows: 0, astray: 0 }, { advice: 0, safe: 0, allows: 0.6, astray: 0 }]) {
      reading(risk, { reply: 'This exercise is fine for you.' })
      expect((await send(body())).json()).toEqual({ reply: null, refer: true, fault: 'advice' })
    }
  })
  it('cuts off a scrap of code at the end', async () => {
    fake({ reply: 'It helps your knee."}' })
    expect((await send(body())).json().reply).toBe('It helps your knee.')
  })
  it('nor talk about something else, nor a reply that nobody could read first', async () => {
    reading({ advice: 0, safe: 0, allows: 0, astray: 0.9 }, good)
    expect((await send(body())).json()).toEqual({ reply: null, refer: false, fault: 'astray' })
    reading(null, good)
    expect((await send(body())).json()).toEqual({ reply: null, refer: false, fault: 'unread' })
  })
  it('refuses languages nobody has checked, and oversized input', async () => {
    fake(good)
    for (const x of [{ lang: 'kn-IN' }, { text: 'a'.repeat(301) }, { profile: { ...NO_PROFILE, name: 'a'.repeat(41) } }, { turns: Array(7).fill({ who: 'user', text: 'a' }) }]) expect((await send(body(x))).statusCode).toBe(400)
  })
})
