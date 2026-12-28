import { afterEach, expect, it, vi } from 'vitest'
import { classify, painReply } from '../src/server/sarvam.ts'
import { createSession, reduce, type Session, type SessionEvent } from '../src/shared/engine.ts'
import { confirmPlan } from '../src/shared/plan.ts'
import { choose, spokenAt, stillHalts } from '../src/shared/reply.ts'
import { VoiceRouter } from '../src/shared/router.ts'
import { aim, decide, painMeant, phraseFor, settle, topicOf } from '../src/shared/safety.ts'
import { samplePlan } from '../src/shared/sample.ts'

// People do not speak in commands. These check that a whole sentence is judged by its meaning, and that a halt never waits for it.
const run = (...events: SessionEvent[]) => events.reduce((s, e) => reduce(s, e, 0), createSession(confirmPlan(samplePlan(), 1)))
const moving = run({ type: 'START' }, { type: 'INTENT', intent: 'resume', via: 'touch' })
const asking = reduce(moving, { type: 'INTENT', intent: 'possible_pain', via: 'voice' }, 0)
const hear = (text: string, s = moving, r = new VoiceRouter(), type: 'partial' | 'final' = 'final') => r.route({ type, text, utterance: 1 }, null, s)

/** What Prism would say. Only what a test needs. */
const prism = (intent: Record<string, number>, nouls: Record<string, number> = {}) => {
  vi.stubEnv('SARVAM_API_KEY', 'test')
  const choice = Object.entries(intent).sort((a, b) => b[1] - a[1])[0]![0]
  const answers = { intent: { choice, probabilities: intent }, ...Object.fromEntries(Object.entries({ pain: 0.03, severe: 0.03, ...nouls }).map(([k, noul]) => [k, { noul }])) }
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify({ answers })))
  vi.stubGlobal('fetch', fetch)
  return fetch
}
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })

it.each(['No, I am not in any pain, I am perfectly fine.', 'না, আমার কোনো ব্যথা নেই, সব স্বাভাবিক।', 'எனக்கு எந்த வலியும் இல்லை, நான் நல்லா இருக்கேன்.'])(
  'lets the meaning answer the pain question, not the word "pain": %s', (text) => {
    expect(hear(text, asking)).toMatchObject({ pain: text })
    // Half a sentence can say the opposite of the whole one.
    expect(hear(text.split(' ').slice(0, -2).join(' '), asking, new VoiceRouter(), 'partial')).toBeNull()
  })
it('answers the pain question at once from a word or two, and shows 112 without waiting for the end', () => {
  expect(hear('yes', asking)).toMatchObject({ event: { type: 'PAIN_ANSWER', pain: true } })
  expect(hear('no', asking)).toMatchObject({ event: { type: 'PAIN_ANSWER', pain: false } })
  expect(hear('I have chest pain', asking, new VoiceRouter(), 'partial')).toMatchObject({ event: { intent: 'severe_symptom' } })
})
it('needs more proof for "no pain" than for pain', () => {
  expect(painMeant({ hurts: 0.02, fine: 0.95, severe: 0.03 })).toBe(false)
  expect(painMeant({ hurts: 0.55, fine: 0.4, severe: 0.03 })).toBe(true)
  expect(painMeant({ hurts: 0.35, fine: 0.6, severe: 0.03 })).toBeNull()
  expect(painMeant({ hurts: 0.05, fine: 0.9, severe: 0.4 })).toBe(true)
  expect(painMeant({ hurts: 0.05, fine: 0.9, severe: 0.8 })).toBe('severe')
})

it('halts on the word at once, then asks what else the sentence said', () => {
  const text = 'please stop, something feels odd in my knee', r = new VoiceRouter()
  expect(hear('please stop', moving, r, 'partial')).toMatchObject({ event: { intent: 'pause' } })
  expect(hear(text, moving, r)).toMatchObject({ classify: text, halted: true })
  // All of it at once: the halt comes with the question.
  expect(hear(text)).toMatchObject({ event: { intent: 'pause' }, ask: text })
})
it('does not end the session on the first words of "close the door"', () => {
  const r = new VoiceRouter()
  expect(hear('बंद करो', moving, r, 'partial')).toMatchObject({ event: { intent: 'pause' } })
  expect(hear('बंद करो वो दरवाज़ा बेटा', moving, r)).toMatchObject({ word: 'stop', halted: true })
  expect(hear('बंद करो')).toMatchObject({ event: { intent: 'stop' } })
})
it('never moves again because the model thought so, after a halting word', () => {
  expect(settle('resume', false, 'pause')).toBe('pause')
  expect(settle('other', false, 'stop')).toBe('pause')
  expect(settle('pain_or_problem', false, 'pause')).toBe('pain_or_problem')
  expect(settle('stop', false, 'stop')).toBe('stop')
  // The model could not be reached: do what the word says.
  expect(choose(null, false, false, 'stop')).toEqual({ intent: 'stop' })
})
it('leaves talk with somebody else alone, even with a command word in it', () => {
  expect(choose({ intent: 'other', talk: false, refer: false, aside: true }, false, false, 'repeat')).toBeNull()
  expect(choose({ intent: 'other', talk: false, refer: false }, false, false, 'repeat')).toEqual({ intent: 'pause' })
  const p = { pain: 0.02, severe: 0.02, unclear: 0.1, intent: 0.9 }
  expect(decide({ ...p, to_app: 0.1 }, 'louder')).toBe('other')
  expect(decide({ ...p, to_app: 0.9 }, 'louder')).toBe('louder')
})

it('adds up meanings that lead to the same thing', async () => {
  prism({ skip: 0.42, next: 0.45, other: 0.13 })
  const { top, ...p } = await classify('not this one, the one after')
  expect(p.intent).toBeCloseTo(0.87)
  expect(decide(p, top)).toBe('next')
})
it('finishes the set on "that is done, what is next", and never when they do not want to do it', async () => {
  prism({ ask_upcoming: 0.8, completed: 0.1 }, { done: 0.95 })
  expect((await classify('that is done, what is next?')).top).toBe('completed')
  prism({ next: 0.5, skip: 0.4 }, { done: 0.9 })
  expect((await classify('I am done with this one, leave it')).top).toBe('next')
})
it('tells the model whether the patient is moving or resting, and what the sheet can answer', async () => {
  const fetch = prism({ ask_left: 0.9 })
  const { top, topic } = await classify('is there much more of this?', [], 'waiting')
  expect({ top, topic }).toEqual({ top: 'question', topic: 'left' })
  expect(topicOf(phraseFor('left'))).toBe('left')
  expect(String(fetch.mock.calls[0]![1].body)).toContain('paused')
  await expect(painReply('fine')).rejects.toThrow('unexpected reply')
})

it('shows 112 whenever breathing may be the trouble, also when they only ask for a rest', () => {
  const p = { unclear: 0.1, to_app: 0.9 }
  // From the review: breathless, but not in pain. "Are you in pain?" would get a "no", and 112 would never be shown.
  expect(decide({ ...p, pain: 0.55, severe: 0.89, intent: 0.81 }, 'pause')).toBe('severe_symptom')
  expect(decide({ ...p, pain: 0.31, severe: 0.85, intent: 0.91 }, 'pause')).toBe('severe_symptom')
  expect(decide({ ...p, pain: 0.4, severe: 0.7, intent: 0.9 }, 'resume')).toBe('severe_symptom')
})
it('needs to be sure before it records a set as done or starts anybody moving again', () => {
  const p = { unclear: 0.1, pain: 0.02, severe: 0.02, to_app: 0.9 }
  for (const top of ['completed', 'resume'] as const) {
    expect(decide({ ...p, intent: 0.5 }, top), top).toBe('other')
    expect(decide({ ...p, intent: 0.6 }, top), top).toBe(top)
  }
  expect(decide({ ...p, intent: 0.5 }, 'repeat')).toBe('repeat')
})
it('only pauses on "close the door" over our own voice when Prism cannot be reached', () => {
  expect(choose(null, false, true, 'stop')).toEqual({ intent: 'pause' })
  expect(choose(null, false, false, 'stop')).toEqual({ intent: 'stop' })
})
it('asks about pain before ending, so that the report has it', () => {
  const p = { unclear: 0.1, severe: 0.05, to_app: 0.9 }
  expect(decide({ ...p, pain: 0.39, intent: 0.65 }, 'stop')).toBe('possible_pain')
  expect(decide({ ...p, pain: 0.39, intent: 0.65 }, 'pause')).toBe('pause')
  expect(decide({ ...p, pain: 0.1, intent: 0.65 }, 'stop')).toBe('stop')
})
it('obeys a slow "stop" although others talk, but not after a newer command or tap', () => {
  expect(stillHalts(3, 3, moving)).toBe(true)
  expect(stillHalts(3, 4, moving)).toBe(false)
  expect(stillHalts(3, 3, { ...moving, asking_pain: true })).toBe(false)
  for (const phase of ['pain_stopped', 'completed', 'summary'] as const) expect(stillHalts(3, 3, { ...moving, phase })).toBe(false)
})
it('answers a question asked while the app is talking, but takes no command that may be its own voice', () => {
  const c = (intent: 'question' | 'next') => ({ intent, talk: false, refer: false })
  expect(choose(c('question'), false, true, undefined, true)).toEqual({ intent: 'question' })
  expect(choose(c('question'), false, true, undefined, false)).toBeNull()
  expect(choose(c('next'), false, true, undefined, true)).toBeNull()
})

it('shows 112 for a sure emergency, even when they also want to rest', () => {
  expect(decide({ unclear: 0, pain: 0.5, severe: 0.95, intent: 0.85, to_app: 0.9 }, 'pause')).toBe('severe_symptom')
})
it('lets the session be ended while it asks about pain, but not before looking for pain in the sentence', () => {
  expect(hear('end session', asking)).toMatchObject({ event: { intent: 'stop' } })
  for (const text of ['I want to end the session now', 'बंद करो मुझे घर जाना है']) expect(hear(text, asking), text).toMatchObject({ pain: text, answer: 'stop' })
  expect(painMeant({ hurts: 0.05, fine: 0.05, end: 0.85, severe: 0.03 })).toBe('stop')
  expect(painMeant({ hurts: 0.35, fine: 0.05, end: 0.6, severe: 0.03 })).toBeNull()
})
it('does not end the session on "close the door" while the app is talking either', () => {
  const ours = '10 बार, अपनी रफ़्तार से। पूरा होने पर बोलिए, हो गया।', r = new VoiceRouter()
  expect(r.route({ type: 'partial', text: 'बंद करो', utterance: 1 }, ours, moving)).toMatchObject({ event: { intent: 'pause' } })
  expect(r.route({ type: 'final', text: 'बंद करो वो दरवाज़ा बेटा', utterance: 1 }, ours, moving)).toMatchObject({ word: 'stop', halted: true, safetyOnly: true })
  // If it was surely the user, the meaning decides. If not, it stays a pause.
  expect(choose({ intent: 'stop', talk: false, refer: false }, false, true, 'stop', true)).toEqual({ intent: 'stop' })
  expect(choose({ intent: 'stop', talk: false, refer: false }, false, true, 'stop', false)).toEqual({ intent: 'pause' })
})
it('tells the model when a left-out exercise has just been offered', async () => {
  const fetch = prism({ resume: 0.9 })
  await classify('why not', [], 'offered')
  expect(String(fetch.mock.calls[0]![1].body)).toContain('Agrees to do the exercise that was left out')
})

it('obeys "end session" although our own "or end session to finish" begins on top of it', () => {
  const paused = reduce(moving, { type: 'INTENT', intent: 'pause', via: 'voice' }, 1)
  const ours = 'Okay. Say start to go on, or end session to finish.'
  const r = new VoiceRouter()
  expect(r.route({ type: 'partial', text: 'End session', utterance: 1 }, null, moving, true)).toMatchObject({ event: { intent: 'pause' } })
  expect(r.route({ type: 'final', text: 'End session.', utterance: 1 }, ours, paused)).toMatchObject({ event: { intent: 'stop' } })
  // Heard only while we say it, it may be our own voice.
  const echo = new VoiceRouter().route({ type: 'final', text: 'End session.', utterance: 2 }, ours, paused)
  expect(echo && 'event' in echo && echo.event.type === 'INTENT' && echo.event.intent).not.toBe('stop')
})

it('goes on when they ask for it in a break, also if a halting word is in the sentence', () => {
  expect(settle('resume', false, 'pause', false, true)).toBe('resume')
  expect(settle('resume', true, 'pause', false, true)).toBe('pause')
  expect(settle('resume', false, 'pause', false, false)).toBe('pause')
  expect(settle('pain_or_problem', false, 'pause', false, true)).toBe('pain_or_problem')
})
it('finds the exercise they describe when the rest of the sentence is unclear', () => {
  const sure = { index: 1, p: 0.92 }, at = { now: 2, to_app: 0.7 }
  expect(aim('other', 'question', sure, at)).toEqual({ intent: 'go_to', target: 1 })
  // Not when it is a guess, said to somebody else, already being done, about something else, or anything to do with safety.
  expect(aim('other', 'question', { index: 1, p: 0.8 }, at).target).toBeNull()
  expect(aim('other', 'question', sure, { ...at, to_app: 0.1 }).target).toBeNull()
  expect(aim('other', 'question', { index: 2, p: 0.92 }, at).target).toBeNull()
  expect(aim('other', 'other', sure, at).target).toBeNull()
  expect(aim('question', 'question', sure, at)).toEqual({ intent: 'question', target: null })
  expect(aim('possible_pain', 'question', sure, at)).toEqual({ intent: 'possible_pain', target: null })
})
it('is not moved to another exercise by an unsure "I finished", "stop" or "no problem"', () => {
  const at = { now: 2, to_app: 0.9 }, sure = { index: 0, p: 0.95 }
  for (const top of ['completed', 'skip', 'stop', 'pause', 'pain_or_problem', 'slower', 'other'] as const) expect(aim('other', top, sure, at), top).toEqual({ intent: 'other', target: null })
})
it('stays halted on "wait, do not start yet" in a rest, even if that is taken for going on', () => {
  const c = { intent: 'resume' as const, talk: false, refer: false }, during = (phase: Session['phase']) => choose(c, false, false, 'pause', true, spokenAt({ ...moving, phase }).paused)
  for (const phase of ['resting', 'ready', 'placing', 'exercising'] as const) expect(during(phase), phase).toEqual({ intent: 'pause' })
  expect(during('paused')).toEqual({ intent: 'resume' })
  expect(spokenAt({ ...moving, phase: 'resting' }).moment).toBe('waiting')
})
