import { expect, it } from 'vitest'
import { createSession, reduce, type Session } from '../src/shared/engine.ts'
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
    else if (out) events.push('classify')
  }
  return { s, events }
}

it('pauses on the first partial, once', () => {
  expect(hear(session(), ['ruko', 'ruko', 'ruko zara']).events).toEqual(['pause'])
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
