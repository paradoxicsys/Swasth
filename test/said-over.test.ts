import { expect, it } from 'vitest'
import { awaitsStart, createSession, current, reduce, type Session, type SessionEvent } from '../src/shared/engine.ts'
import { render } from '../src/shared/lines.ts'
import { confirmPlan } from '../src/shared/plan.ts'
import { choose, stillHalts, stillWanted } from '../src/shared/reply.ts'
import { VoiceRouter } from '../src/shared/router.ts'
import { workoutPlan } from '../src/shared/sample.ts'

const run = (s: Session, ...e: SessionEvent[]) => e.reduce((x, v) => reduce(x, v, 0), s)
const say = (intent: 'resume' | 'pause' | 'completed', via: 'voice' | 'touch' = 'voice'): SessionEvent => ({ type: 'INTENT', intent, via })
const plan = (rest: number | null = null) => { const p = workoutPlan(); p.exercises = p.exercises.slice(0, 2).map((e) => ({ ...e, sets: 3, repetitions: 5, hold_seconds: null, duration_seconds: null, rest_seconds: rest })); return p }
const begin = (rest: number | null = null, teach = false) => { const p = plan(rest); return run(createSession(confirmPlan(p, 1), teach ? p.exercises.map((e) => e.id) : []), { type: 'START' }) }

it('a wish to finish, said while everything is paused, goes to the model and is never dropped', () => {
  const paused = run(begin(), say('resume'), say('pause'))
  for (const early of [false, true]) {
    const r = new VoiceRouter(), text = 'That is enough for today'
    if (early) expect(r.route({ type: 'partial', text, utterance: 1 }, null, paused, true)).toBeNull()
    expect(r.route({ type: 'final', text, utterance: 1 }, null, paused, true)).toMatchObject({ classify: text, word: 'pause', halted: true })
  }
})
it('the "wait" that made the pause is not read a second time', () => {
  const moving = run(begin(), say('resume')), r = new VoiceRouter()
  expect(r.route({ type: 'partial', text: 'wait', utterance: 1 }, null, moving, true)).toMatchObject({ event: { intent: 'pause' } })
  expect(r.route({ type: 'final', text: 'wait', utterance: 1 }, null, run(moving, say('pause')), true)).toBeNull()
})
it('after a question during the explanation, "start" starts, and nothing is explained again', () => {
  let s = begin(null, true)
  s = run(s, { type: 'SPEECH_DONE', seq: s.seq }, { type: 'REPLY', text: 'It wakes up your thigh.', refer: false })
  expect(s).toMatchObject({ phase: 'paused', resume_to: 'instructing' })
  expect(run(s, say('resume')).phase).toBe('exercising')
})
it('a second "done" does not cut a timed rest short, and the button does', () => {
  const s = run(begin(30), say('resume'), say('completed'))
  expect(s).toMatchObject({ phase: 'resting', set: 2, remaining_ms: 30_000 })
  expect(run(s, say('completed'))).toBe(s)
  expect(run(s, say('completed', 'touch')).phase).toBe('exercising')
})
it('hurting, and silent when asked how long to rest: it ends after a minute, like the question about the pain', () => {
  const asked = run(begin(), say('resume'), { type: 'INTENT', intent: 'pain_or_problem', via: 'voice' }, { type: 'ANSWER', to: 'feel', answer: 'stay', via: 'voice' })
  expect(asked).toMatchObject({ ask: 'later', hurting: true })
  expect(run(asked, { type: 'TICK', ms: 59_000 }).phase).toBe('paused')
  expect(run(asked, { type: 'TICK', ms: 59_000 }, { type: 'TICK', ms: 1000 }).phase).toBe('pain_stopped')
  const rest = run(begin(), say('resume'), { type: 'INTENT', intent: 'later', via: 'voice' })
  expect(run(rest, { type: 'TICK', ms: 90_000 }).phase).toBe('paused')
})
it('talk in the room does not make an open question repeat itself without end, and the minute still runs', () => {
  const hurt = run(begin(), say('resume'), { type: 'INTENT', intent: 'pain_or_problem', via: 'voice' })
  const again: SessionEvent = { type: 'INTENT', intent: 'repeat', via: 'model' }
  let s = run(hurt, again, again)
  expect(s.seq).toBe(hurt.seq + 2)
  expect(run(s, again, again, again)).toBe(s)
  expect(run(s, { ...again, via: 'touch' } as SessionEvent).seq).toBe(s.seq + 1)
  expect(reduce(s, again, 30_000).seq).toBe(s.seq + 1)
  s = run(s, { type: 'TICK', ms: 59_000 }, again, { type: 'TICK', ms: 1000 })
  expect(s.phase).toBe('pain_stopped')
})
it('an answer is late only when something newer was obeyed', () => {
  const s = run(begin(), say('resume')), then = { turn: 4, index: 0, set: 1 }
  expect([3, 4, 5].map((obeyed) => stillWanted(then, obeyed, s))).toEqual([true, true, false])
  expect([3, 4, 5].map((obeyed) => stillHalts(4, obeyed, s))).toEqual([true, true, false])
})
it('an answer to "how are you feeling?" that begins with a halting word is heard out', () => {
  const p = plan(), hello = run(createSession(confirmPlan(p, 1)), { type: 'START', greet: true }), r = new VoiceRouter()
  expect(r.route({ type: 'partial', text: 'बस', utterance: 1 }, null, hello, true)).toBeNull()
  const out = r.route({ type: 'final', text: 'बस थोड़ी नींद आ रही है', utterance: 1 }, null, hello, true)
  expect(out).toMatchObject({ classify: 'बस थोड़ी नींद आ रही है' })
  expect(out).not.toHaveProperty('word')
  expect(r.route({ type: 'partial', text: 'बस', utterance: 2 }, null, hello, true)).toBeNull()
  expect(r.route({ type: 'final', text: 'बस', utterance: 2 }, null, hello, true)).toMatchObject({ event: { intent: 'pause' } })
  expect(r.route({ type: 'partial', text: 'मेरे घुटने में दर्द', utterance: 3 }, null, hello, true)).toMatchObject({ event: { type: 'INTENT' } })
})
it('our own pause prompt, heard back, is nothing they said', () => {
  const paused = run(begin(), say('resume'), say('pause'), say('resume'), say('pause'))
  expect(paused.line?.kind).toBe('paused')
  for (const lang of ['en-IN', 'hi-IN', 'kn-IN', 'ta-IN'] as const) for (const someone of [false, true]) {
    const prompt = render(paused.line!, current(paused), lang), r = new VoiceRouter()
    r.route({ type: 'speech_start', utterance: 1 }, prompt, paused)
    expect(r.route({ type: 'final', text: prompt, utterance: 1 }, prompt, paused, someone), `${lang} ${someone}`).toBeNull()
  }
})
it('a yes begins the exercise once only their start is missing', () => {
  const s = begin(), ready = run(s, { type: 'SPEECH_DONE', seq: s.seq })
  expect([s, ready, run(ready, say('resume')), run(ready, say('resume'), say('completed'))].map(awaitsStart)).toEqual([false, true, false, true])
  const timed = run(begin(30), say('resume'), say('completed'))
  expect(awaitsStart(timed)).toBe(false)
  expect(awaitsStart(run(ready, say('resume'), say('completed'), { type: 'CHECK_IN' }))).toBe(false)
})
it('a yes to "if you want a longer rest, tell me" does not start the next set', () => {
  const rest = run(begin(), say('resume'), say('completed'), { type: 'CHECK_IN' })
  for (const how of ['tired', 'hard'] as const) expect(awaitsStart(run(rest, { type: 'FEELS', how })), how).toBe(false)
  expect(awaitsStart(run(rest, { type: 'FEELS', how: 'good' }))).toBe(true)
})
it('"stop" and then "go on" during the explanation explains it again, because nobody has asked about it', () => {
  const s = begin(null, true), brief = run(s, { type: 'SPEECH_DONE', seq: s.seq })
  for (const intent of ['stop', 'later'] as const) expect(run(brief, { type: 'INTENT', intent, via: 'voice' }, say('resume')).phase, intent).toBe('instructing')
})
it('an answer with a halting word in it pauses when it cannot be read', () => {
  const p = plan(), hello = run(createSession(confirmPlan(p, 1)), { type: 'START', greet: true })
  const out = new VoiceRouter().route({ type: 'final', text: 'wait, let me find my glasses', utterance: 1 }, null, hello, true)
  expect(out).toMatchObject({ unread: 'pause' })
  expect(choose(null, true, false, 'unread' in out! ? out.unread : undefined)).toEqual({ intent: 'pause' })
})
