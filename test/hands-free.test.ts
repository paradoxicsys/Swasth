import { describe, expect, it } from 'vitest'
import { contextOf } from '../src/shared/context.ts'
import { createSession, nextUp, reduce, stateOf, summarise, type Session, type SessionEvent } from '../src/shared/engine.ts'
import { render } from '../src/shared/lines.ts'
import { confirmPlan } from '../src/shared/plan.ts'
import { VoiceRouter } from '../src/shared/router.ts'
import { aim } from '../src/shared/safety.ts'
import { samplePlan } from '../src/shared/sample.ts'
import type { Intent } from '../src/shared/types.ts'
import { pdfOf } from '../src/web/pdf.ts'

const four = () => {
  const plan = samplePlan(), one = plan.exercises[0]!
  return createSession(confirmPlan({ ...plan, exercises: [1, 2, 3, 4].map((n) => ({ ...one, id: `x${n}`, name: `Move ${n}`, sets: 1, precautions_text: null })) }, 0))
}
const say = (intent: Intent): SessionEvent => ({ type: 'INTENT', intent, via: 'voice' })
const goTo = (index: number): SessionEvent => ({ type: 'GO_TO', index, via: 'model' })
const run = (s: Session, ...events: SessionEvent[]) => events.reduce((x, ev, i) => reduce(x, ev, i + 1), s)
const START: SessionEvent = { type: 'START' }
const DO = [say('resume'), say('completed')]
const outcomes = (s: Session) => summarise(s).map((r) => r.outcome)

describe('an exercise that was left out', () => {
  const end = run(four(), START, ...DO, say('skip'), ...DO, ...DO)
  it('is offered after the last one', () => {
    expect(end).toMatchObject({ phase: 'paused', offer: 1, line: { kind: 'offer', next: { name: 'Move 2' } } })
    expect(render(end.line!, end.exercises[3]!, 'en-IN')).toBe('Good work. You kept at it. You have not finished Move 2. We can do it now. Say start to go on, or end session to finish.')
  })
  it('is done when the user says yes, and then the session is over', () => {
    const s = run(end, say('resume'))
    expect(s).toMatchObject({ phase: 'instructing', index: 1, offer: null })
    const over = run(s, ...DO)
    expect(over.phase).toBe('completed')
    expect(outcomes(over)).toEqual(['completed', 'completed', 'completed', 'completed'])
  })
  it.each(['stop', 'next', 'skip', 'completed', 'report'] as const)('stays left out after "%s", and nothing finished is changed', (intent) => {
    const s = run(end, say(intent))
    expect(s.phase).toBe('completed')
    expect(outcomes(s)).toEqual(['completed', 'skipped', 'completed', 'completed'])
  })
  it('is offered only once', () => expect(run(end, say('resume'), say('skip')).phase).toBe('completed'))
  it('is not offered when it was skipped a moment ago', () => expect(run(four(), START, ...DO, ...DO, ...DO, say('skip')).phase).toBe('completed'))
  it('does not get the blame for pain reported during the question', () => {
    expect(summarise(run(end, say('pain_or_problem'))).map((r) => !!r.pain_at)).toEqual([false, false, false, true])
  })
  it('understands a plain yes or no, in any language of the app', () => {
    const answer = (text: string) => new VoiceRouter().route({ type: 'final', text, utterance: 1 }, null, end)
    for (const yes of ['yes', 'हाँ', 'ஆமாம்', 'હા']) expect(answer(yes)).toMatchObject({ event: { intent: 'resume' } })
    for (const no of ['no', 'नहीं', 'இல்லை', 'ના']) expect(answer(no)).toMatchObject({ event: { intent: 'next' } })
    // While the question is still being spoken, a yes counts, but the question's own words do not.
    const during = (text: string) => new VoiceRouter().route({ type: 'final', text, utterance: 1 }, render(end.line!, end.exercises[3]!, 'hi-IN'), end)
    expect(during('हाँ')).toMatchObject({ event: { intent: 'resume' } })
    expect(during('नहीं हुई है')).toBeNull()
    // Outside the question a yes means nothing.
    expect(new VoiceRouter().route({ type: 'final', text: 'yes', utterance: 1 }, null, run(four(), START))).toEqual({ classify: 'yes', by: 'yes' })
  })
})

describe('going to an exercise by name or number', () => {
  it('works in the middle, does not repeat what is finished, and comes back to what was interrupted', () => {
    const s = run(four(), START, ...DO, say('skip'), say('resume'), goTo(1))
    expect(s).toMatchObject({ index: 1, phase: 'instructing' })
    expect([0, 1, 2, 3].map((i) => stateOf(s, i))).toEqual(['done', 'now', 'left_out', 'later'])
    expect(nextUp(s)).toBe(2)
    const after = run(s, ...DO)
    expect(after.index).toBe(2)
    expect(run(after, ...DO).index).toBe(3)
  })
  it('keeps what was already done when a finished one is done again', () => {
    expect(outcomes(run(four(), START, ...DO, goTo(0), say('stop')))[0]).toBe('completed')
  })
  it('never starts anything after a pain stop, during the pain question, or for a number that is not there', () => {
    const hurt = run(four(), START, say('pain_or_problem')), asked = run(four(), START, say('possible_pain')), going = run(four(), START)
    expect(run(hurt, goTo(1))).toBe(hurt)
    expect(run(asked, goTo(1))).toBe(asked)
    expect(run(going, goTo(9))).toBe(going)
  })
  it('asks which one when that was not clear', () => expect(run(four(), START, say('go_to'))).toMatchObject({ phase: 'paused', line: { kind: 'which' } }))
})

it('never lets a named exercise overrule stop, pain, skip or done', () => {
  const which = { index: 1, p: 0.9 }
  expect(aim('go_to', 'go_to', which)).toEqual({ intent: 'go_to', target: 1 })
  expect(aim('other', 'go_to', which)).toEqual({ intent: 'go_to', target: 1 })
  for (const x of ['stop', 'pause', 'pain_or_problem', 'severe_symptom', 'possible_pain', 'skip', 'completed', 'question', 'other'] as const) expect(aim(x, x, which)).toEqual({ intent: x, target: null })
  expect(aim('possible_pain', 'go_to', which).target).toBeNull()
  expect(aim('next', 'next', { index: 1, p: 0.4 })).toEqual({ intent: 'next', target: null })
  expect(aim('next', 'next', { index: null, p: 0.9 })).toEqual({ intent: 'next', target: null })
})

it('shows the report after a pain stop when asked, and only explains in the middle of an exercise', () => {
  expect(run(four(), START, say('pain_or_problem'), say('stop'), say('report')).phase).toBe('summary')
  expect(run(four(), START, say('resume'), say('report'))).toMatchObject({ phase: 'paused', line: { kind: 'paused' } })
})

it('writes a PDF whose table points at its objects', async () => {
  const text = new TextDecoder('latin1').decode(await pdfOf(new Uint8Array([255, 216, 255, 217]), 1080, 2160).arrayBuffer())
  expect(text).toMatch(/^%PDF-1\.4/)
  expect(text).toContain('/MediaBox [0 0 595 1190]')
  const at = Number(text.match(/startxref\n(\d+)/)![1])
  expect(text.slice(at, at + 4)).toBe('xref')
  text.slice(at).match(/^\d{10} 00000 n/gm)!.forEach((row, i) => expect(text.slice(Number(row.slice(0, 10)))).toMatch(new RegExp(`^${i + 1} 0 obj`)))
})

it('asks about pain again when the answer was something else, and never moves on without one', () => {
  const asked = run(four(), START, say('possible_pain')), router = new VoiceRouter()
  const out = router.route({ type: 'final', text: 'skip it', utterance: 1 }, null, asked)
  expect(out).toEqual({ event: { type: 'INTENT', intent: 'repeat', via: 'voice' } })
  const again = run(asked, (out as { event: SessionEvent }).event)
  expect(again).toMatchObject({ phase: 'paused', asking_pain: true, index: 0, line: { kind: 'ask_pain' } })
  expect(again.seq).toBeGreaterThan(asked.seq)
  // Not while it is being asked, and not for the end of the sentence that made us ask.
  expect(router.route({ type: 'final', text: 'skip it', utterance: 2 }, render({ kind: 'ask_pain' }, asked.exercises[0]!, 'en-IN'), asked)).toBeNull()
  const same = new VoiceRouter()
  same.route({ type: 'partial', text: 'lag gaya', utterance: 3 }, null, run(four(), START))
  expect(same.route({ type: 'final', text: 'lag gaya bhai', utterance: 3 }, null, asked)).toBeNull()
})

it('takes "no" to be about one exercise only, and offers the next one that was left out', () => {
  const no: SessionEvent = { type: 'INTENT', intent: 'next', via: 'voice' }
  // The first two are skipped, and then the last two, which leaves the first to be offered.
  const first = run(four(), START, say('skip'), say('skip'), say('skip'), say('skip'))
  expect(first).toMatchObject({ offer: 0, line: { kind: 'offer' } })
  const second = run(first, no)
  expect(second).toMatchObject({ phase: 'paused', offer: 1, line: { kind: 'offer' } })
  expect(run(second, say('resume'))).toMatchObject({ index: 1, phase: 'instructing', offer: null })
  // Each is asked about once, and then it is over.
  expect(run(second, no, no)).toMatchObject({ phase: 'completed', line: { kind: 'ended' } })
  for (const intent of ['stop', 'completed', 'report'] as const) expect(run(first, say(intent)), intent).toMatchObject({ phase: 'completed' })
})

it('never starts an exercise that was skipped without asking first', () => {
  const offered = run(four(), START, say('skip'), say('skip'), say('skip'), say('skip'))
  expect(run(offered, say('resume'), ...DO)).toMatchObject({ phase: 'paused', offer: 1, line: { kind: 'offer' } })
})
it('goes on from the same repetition when they say to carry on with this exercise', () => {
  expect(aim('resume', 'resume', { index: 2, p: 0.9 }, { now: 2 })).toEqual({ intent: 'resume', target: null })
  expect(aim('resume', 'resume', { index: 1, p: 0.9 }, { now: 2 })).toEqual({ intent: 'go_to', target: 1 })
})
it('leaves the exercise alone when a weak guess was not said to the app', () => {
  expect(aim('other', 'go_to', { index: 2, p: 0.55 }, { to_app: 0.05 }).intent).toBe('other')
  expect(aim('other', 'go_to', { index: 2, p: 0.55 }, { to_app: 0.9 })).toEqual({ intent: 'go_to', target: 2 })
})
it('does not take "why not" as a no, and ending during the offer marks nothing as stopped', () => {
  const offered = run(four(), START, ...DO, say('skip'), ...DO, ...DO)
  const hear = (text: string) => new VoiceRouter().route({ type: 'final', text, utterance: 1 }, null, offered, true)
  for (const text of ['why not', 'no problem', 'हाँ क्यों नहीं']) expect(hear(text), text).toHaveProperty('classify')
  expect(hear('no')).toMatchObject({ event: { intent: 'next' } })
  expect(hear('yes')).toMatchObject({ event: { intent: 'resume' } })
  expect(outcomes(run(offered, say('possible_pain'), say('stop')))).toEqual(['completed', 'skipped', 'completed', 'completed'])
})
it('tells the conversation the exercise that really comes next', () => {
  expect(contextOf(run(four(), START, say('skip'), ...DO, goTo(0)), 'en-IN').next).toBe('Move 3')
})
