import { describe, expect, it } from 'vitest'
import { createSession, current, MOVE_MS, reduce, summarise, type Session, type SessionEvent } from '../src/shared/engine.ts'
import { confirmPlan } from '../src/shared/plan.ts'
import { samplePlan } from '../src/shared/sample.ts'
import type { Intent } from '../src/shared/types.ts'

const start = () => reduce(createSession(confirmPlan(samplePlan(), 1)), { type: 'START' }, 0)
const run = (s: Session, ...evs: SessionEvent[]) => evs.reduce((x, e) => reduce(x, e, 0), s)
const intent = (i: Intent): SessionEvent => ({ type: 'INTENT', intent: i, via: 'voice' })
const tick = (ms: number): SessionEvent => ({ type: 'TICK', ms })
const spoken = (s: Session) => run(s, { type: 'SPEECH_DONE', seq: s.seq })
// Without a camera the app says first that they should follow its count.
const working = () => spoken(run(spoken(start()), intent('resume')))
const oneRep = (s: Session) => run(s, tick(MOVE_MS), tick(5000), tick(MOVE_MS))

describe('session engine', () => {
  it('refuses a plan nobody confirmed', () => {
    expect(() => createSession(samplePlan())).toThrow(/confirmed/)
  })

  it('counts reps, holds, sets and rests from the sheet', () => {
    let s = working()
    expect(s).toMatchObject({ phase: 'exercising', rep: 1, line: { kind: 'count', n: 1 } })
    s = run(s, tick(MOVE_MS))
    expect(s).toMatchObject({ phase: 'holding', remaining_ms: 5000 })
    s = run(s, tick(5000), tick(MOVE_MS))
    expect(s.rep).toBe(2)
    for (let i = 0; i < 9; i++) s = oneRep(s)
    expect(s).toMatchObject({ phase: 'resting', set: 2, remaining_ms: 30000 })
    s = run(s, tick(30000))
    for (let i = 0; i < 10; i++) s = oneRep(s)
    expect(s).toMatchObject({ phase: 'instructing', index: 1 })
    expect(summarise(s)[0]).toMatchObject({ outcome: 'completed', sets_done: 2, reps_done: 20, self_reported: false })
  })

  it('lets the user set the pace when the sheet gives no hold or rest', () => {
    let s = run(working(), intent('next'))
    expect(current(s).name).toBe('Heel slides')
    s = run(spoken(s), intent('resume'))
    expect(s).toMatchObject({ phase: 'exercising', remaining_ms: null, line: { kind: 'do_reps' } })
    expect(run(s, tick(600000))).toBe(s)
    s = run(s, intent('completed'))
    expect(s).toMatchObject({ phase: 'resting', remaining_ms: null, line: { kind: 'rest_open' } })
    expect(summarise(s)[1]!.self_reported).toBe(true)
  })

  it('pause freezes time, and a broken hold restarts that repetition', () => {
    let s = run(working(), tick(MOVE_MS), tick(2000), intent('pause'))
    expect(s.phase).toBe('paused')
    expect(run(s, tick(60000))).toBe(s)
    s = run(s, intent('resume'))
    expect(s).toMatchObject({ phase: 'exercising', rep: 1, cue: 'move' })
  })

  it('pain stops everything from any active phase and nothing restarts it', () => {
    const phases = [start(), spoken(start()), working(), run(working(), tick(MOVE_MS)), run(working(), intent('pause'))]
    for (const before of phases) {
      const asked = run(before, intent('pain_or_problem'))
      expect(asked).toMatchObject({ phase: 'paused', ask: 'feel', line: { kind: 'feel' } })
      for (const i of ['next', 'previous', 'completed', 'repeat', 'pause', 'resume'] as const) expect(run(asked, intent(i))).toMatchObject({ phase: 'paused', ask: 'feel' })
      const s = run(asked, { type: 'ANSWER', to: 'feel', answer: 'no', via: 'voice' })
      expect(s).toMatchObject({ phase: 'pain_stopped', line: { kind: 'pain' }, remaining_ms: null })
      for (const i of ['resume', 'next', 'skip', 'previous', 'completed'] as const) {
        expect(['pain_stopped', 'summary']).toContain(run(s, intent(i), tick(99999)).phase)
      }
    }
  })

  it('records where the pain happened', () => {
    const s = run(oneRep(working()), intent('pain_or_problem'), intent('stop'))
    expect(summarise(s)[0]).toMatchObject({ outcome: 'stopped_pain', reps_done: 1, pain_at: { set: 1, rep: 2, severe: false } })
    expect(summarise(s)[1]!.outcome).toBe('not_started')
  })

  it('a severe symptom overrides an earlier pain stop', () => {
    expect(run(working(), intent('pain_or_problem'), intent('severe_symptom')).line).toEqual({ kind: 'severe' })
  })

  it('possible pain pauses first, and must be answered before going on', () => {
    const s = run(working(), intent('possible_pain'))
    expect(s).toMatchObject({ phase: 'paused', asking_pain: true })
    expect(run(s, intent('resume')).phase).toBe('paused')
    expect(run(s, intent('next')).index).toBe(0)
    expect(run(s, { type: 'PAIN_ANSWER', pain: true, via: 'voice' })).toMatchObject({ phase: 'paused', asking_pain: false, ask: 'feel' })
    const no = run(s, { type: 'PAIN_ANSWER', pain: false, via: 'voice' })
    expect(no).toMatchObject({ phase: 'paused', asking_pain: false })
    expect(run(no, intent('resume')).phase).toBe('exercising')
  })

  it('ignores a late "speech finished" from an interrupted prompt', () => {
    const s = start()
    const paused = run(s, intent('pause'))
    expect(run(paused, { type: 'SPEECH_DONE', seq: s.seq })).toBe(paused)
  })

  it('ends with a summary, and skipping is recorded', () => {
    let s = run(working(), intent('skip'), intent('skip'), intent('stop'), intent('stop'), intent('stop'))
    expect(s.line).toEqual({ kind: 'ended' })
    s = spoken(s)
    expect(s.phase).toBe('summary')
    expect(summarise(s).map((r) => r.outcome)).toEqual(['skipped', 'skipped', 'stopped_user'])
  })

  describe('going back to an exercise', () => {
    const finished = () => run(working(), intent('completed'), intent('resume'), intent('completed'))
    const first = (s: Session) => summarise(s)[0]
    const allDone = { outcome: 'completed', sets_done: 2, reps_done: 20 }

    it('keeps finished work when the user only listens again', () => {
      const back = run(finished(), intent('previous'))
      expect(first(back)).toMatchObject(allDone)
      expect(first(run(back, intent('next')))).toMatchObject(allDone)
      expect(first(run(back, intent('next'), intent('previous'), intent('skip')))).toMatchObject(allDone)
      expect(first(run(back, intent('stop')))).toMatchObject(allDone)
    })
    it('still reports pain, and does not count the sets twice', () => {
      const back = run(finished(), intent('previous'))
      expect(first(run(back, intent('resume'), intent('pain_or_problem'), intent('stop')))).toMatchObject({ outcome: 'stopped_pain', sets_done: 2, pain_at: { set: 1, rep: 1 } })
      expect(first(run(back, intent('resume'), intent('completed'), intent('resume'), intent('completed')))).toMatchObject(allDone)
    })
    it('uses the second try when it went further', () => {
      const s = run(working(), intent('skip'), intent('previous'), intent('resume'), intent('completed'))
      expect(first(s)).toMatchObject({ outcome: 'started', sets_done: 1, reps_done: 10 })
    })
  })
})
