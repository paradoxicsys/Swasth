import { expect, it } from 'vitest'
import { createSession, current, reduce, type Session } from '../src/shared/engine.ts'
import { render } from '../src/shared/lines.ts'
import { confirmPlan } from '../src/shared/plan.ts'
import { VoiceRouter } from '../src/shared/router.ts'
import { samplePlan } from '../src/shared/sample.ts'

const session = () => {
  const s = reduce(createSession(confirmPlan(samplePlan(), 1)), { type: 'START' }, 0)
  return reduce(s, { type: 'INTENT', intent: 'resume', via: 'voice' }, 0)
}
/** Feeds partials, then the last text again as the final. */
function hear(s: Session, texts: string[], speaking: string | null = null, r = new VoiceRouter(), utterance = 0) {
  const events: string[] = []
  for (const [i, text] of [...texts, texts.at(-1)!].entries()) {
    const out = r.route({ type: i === texts.length ? 'final' : 'partial', text, utterance }, speaking, s)
    if (out && 'event' in out) { s = reduce(s, out.event, 0); events.push(out.event.type === 'INTENT' ? out.event.intent : out.event.type) }
    else if (out && 'classify' in out) events.push('classify')
  }
  return { s, events }
}

it('pauses on the first partial, once', () => {
  expect(hear(session(), ['ruko', 'ruko', 'ruko']).events).toEqual(['pause'])
  // The rest of a longer sentence is read too, in case it says why.
  expect(hear(session(), ['ruko', 'ruko', 'ruko phone baj raha hai']).events).toEqual(['pause', 'classify'])
})
it('moves on once per command', () => {
  const { s, events } = hear(session(), ['ag', 'agla', 'agla'])
  expect(events).toEqual(['next'])
  expect(s.index).toBe(1)
})
it('escalates from pause to pain within one sentence', () => {
  expect(hear(session(), ['ruko', 'ruko dard', 'ruko dard ho raha hai']).s.phase).toBe('pain_stopped')
})
it('halts on "dard" at once, then lets "nahi hai" settle it', () => {
  const { s } = hear(session(), ['dard', 'dard nahi hai'])
  expect(s).toMatchObject({ phase: 'paused', asking_pain: false })
})
it('stops on a one-word pain report', () => {
  expect(hear(session(), ['dard']).s.phase).toBe('pain_stopped')
})
it('does not answer its own pain question', () => {
  const asking = reduce(session(), { type: 'INTENT', intent: 'possible_pain', via: 'voice' }, 0)
  const { s, events } = hear(asking, ['Are you in', 'Are you in pain'], 'I have paused. Are you in pain? Yes or no?')
  expect(events).toEqual([])
  expect(s.asking_pain).toBe(true)
  expect(hear(asking, ['haan']).s.phase).toBe('pain_stopped')
})
it('sends only unknown finished speech to the model', () => {
  expect(hear(session(), ['kuch ajeeb', 'kuch ajeeb sa lag raha']).events).toEqual(['classify'])
})
it('ends the session when "stop" becomes "stop the session"', () => {
  expect(hear(session(), ['stop', 'stop the session']).events).toEqual(['pause', 'stop'])
})

/** Speaks the way the app does: whatever line the session is on. */
function overTheApp(texts: string[], someone = false, s = reduce(createSession(confirmPlan(samplePlan(), 1)), { type: 'START' }, 0), utterance = 1, r = new VoiceRouter()) {
  for (const [i, text] of [...texts, texts.at(-1)!].entries()) {
    const speaking = s.line && render(s.line, current(s), 'hi-IN')
    const out = r.route({ type: i === texts.length ? 'final' : 'partial', text, utterance }, speaking, s, someone)
    if (out && 'event' in out) s = reduce(s, out.event, 0)
  }
  return { s, r }
}
it('pain said over the app stops the session, however the words are split', () => {
  for (const texts of [['दर्द', 'दर्द हो रहा', 'दर्द हो रहा है।'], ['दर्द', 'दर्द हो रहा है।'], ['दर्द', 'दर्द हो', 'दर्द हो रहा है'], ['मुझे दर्द', 'मुझे दर्द हो रहा है']]) {
    expect(overTheApp(texts).s.phase, texts.join(' / ')).toBe('pain_stopped')
  }
})
it('"no pain" said over the app still does not stop the session', () => {
  expect(overTheApp(['दर्द', 'दर्द नहीं है']).s).toMatchObject({ phase: 'paused', asking_pain: false })
})
it('repeating it over the question counts, but the question alone does not', () => {
  const s = reduce(reduce(createSession(confirmPlan(samplePlan(), 1)), { type: 'START' }, 0), { type: 'INTENT', intent: 'possible_pain', via: 'voice' }, 0)
  expect(s.asking_pain).toBe(true)
  expect(overTheApp(['दर्द हो रहा है'], true, s).s.phase).toBe('pain_stopped')
  expect(overTheApp(['क्या आपको', 'क्या आपको दर्द हो रहा है'], false, s).s.phase).toBe('paused')
})
it('our own instruction that mentions pain does not stop the session', () => {
  const plan = samplePlan()
  plan.exercises[0]!.spoken['hi-IN'] = 'दर्द शुरू होने तक घुटना मोड़िए।'
  const s = reduce(createSession(confirmPlan(plan, 1)), { type: 'START' }, 0)
  expect(overTheApp(['दर्द', 'दर्द शुरू होने तक', 'दर्द शुरू होने तक घुटना मोड़िए'], false, s).s.phase).not.toBe('pain_stopped')
})
