import { describe, expect, it } from 'vitest'
import { Coach } from '../src/shared/coach.ts'
import { createSession, current, reduce, type Session, type SessionEvent } from '../src/shared/engine.ts'
import { cameraMove } from '../src/shared/form.ts'
import { LIBRARY } from '../src/shared/library.ts'
import { render } from '../src/shared/lines.ts'
import { demoFor, moveFor } from '../src/shared/moves.ts'
import { confirmPlan, editField, emptyExercise } from '../src/shared/plan.ts'
import type { Exercise, Side } from '../src/shared/types.ts'

const ex = (name: string, side: Side | null = null, more: Partial<Exercise> = {}, id = 'a'): Exercise => ({ ...editField(emptyExercise(id), 'name', name), side, ...more })

describe('the demo of an exercise in our library', () => {
  it('is shown whatever the sheet says, or does not say, about the side', () => {
    for (const m of LIBRARY) for (const side of [null, 'left', 'right', 'both'] as const) expect(demoFor(ex(m.name, side))?.id, `${m.name} ${side}`).toBe(m.id)
  })
  it('says when the side is only ours, and never takes a side for them', () => {
    expect(demoFor(ex('Heel slides'))).toEqual({ id: 'heel_slide', side: 'right', example: true })
    expect(demoFor(ex('Heel slides', 'left'))).toEqual({ id: 'heel_slide', side: 'left' })
    expect(cameraMove(ex('Heel slides'))).toBeNull()
  })
  it('is not shown for another version of the exercise', () => {
    for (const e of [ex('Heel slides', null, { instruction_text: 'Use a band' }), ex('Squats', null, { instruction_text: 'Hold a dumbbell' }), ex('Bridge', null, { instruction_text: 'Single leg' }), ex('Abdominal bracing')]) expect(demoFor(e), e.instruction_text ?? e.name!).toBeNull()
  })
  it('comes with its explanation, also without a side', () => {
    for (const m of LIBRARY.filter((x) => !moveFor(ex(x.name)))) {
      const e = ex(m.name, null, { repetitions: 5 }), s = reduce(createSession(confirmPlan({ source: 'manual', confirmed_at: null, exercises: [e] }, 1), ['a']), { type: 'START' }, 0), brief = reduce(s, { type: 'SPEECH_DONE', seq: s.seq }, 0)
      expect(brief.line?.kind, m.name).toBe('brief')
      expect(render(brief.line!, e, 'en-IN').length, m.name).toBeGreaterThan(20)
    }
  })
})

describe('says less from set to set', () => {
  const run = (s: Session, ...evs: SessionEvent[]) => evs.reduce((x, e) => reduce(x, e, 0), s)
  const go: SessionEvent = { type: 'INTENT', intent: 'resume', via: 'touch' }, rep: SessionEvent = { type: 'CAMERA_REP' }, sees = (on: boolean): SessionEvent => ({ type: 'CAMERA_FOLLOWS', on })
  const plan = () => confirmPlan({ source: 'manual', confirmed_at: null, exercises: ['a', 'b', 'c'].map((id) => ex('Squats', null, { repetitions: 3, sets: 4 }, id)) }, 1)
  const says = (s: Session) => (s.line ? render(s.line, current(s), 'en-IN') : '')
  it('names the amount in the second set, and after that only the set', () => {
    let s = run(createSession(plan()), { type: 'START' }, sees(true), go)
    const lines = [says(s)]
    for (let i = 0; i < 3; i++) { s = run(s, rep, rep, rep, go); lines.push(says(s)) }
    expect(lines).toEqual(['3 times, at your own speed. I will count for you.', 'This is set 2 of 4. 3 times.', 'This is set 3 of 4.', 'This is set 4 of 4.'])
  })
  it('praise alone says that a set is over, once they know how to go on', () => {
    let s = run(createSession(plan()), { type: 'START' }, sees(true), go)
    const ends: string[] = []
    for (let i = 0; i < 3; i++) { s = run(s, rep, rep, rep); ends.push(says(s)); s = run(s, go) }
    expect(ends[0]).toMatch(/That set is over\. Say start/)
    expect(ends.at(-1)).not.toMatch(/That set is over/)
    expect(ends.at(-1)!.length).toBeGreaterThan(4)
  })
  it('the next exercise only begins, but a change in who counts is said', () => {
    const next = (s: Session) => { while (s.index === 0) s = run(s, go, rep, rep, rep); return s }
    const second = next(run(createSession(plan()), { type: 'START' }, sees(true)))
    expect(says(run(second, go))).toBe('Begin.')
    expect(says(run(second, sees(false), go))).toMatch(/Say done when you finish/)
  })
  it('a tip is said in two sets, in other words the second time, and then no more', () => {
    let before: Map<string, number> | undefined
    const steps = [1, 2, 3].map(() => { const c = new Coach(before as never), out = c.next({ t: 10_000, raised: ['fast'], done: null, mayCue: true } as never); before = c.told_so_far(); return [out && typeof out === 'object' ? out.step : out, c.between()] })
    expect(steps).toEqual([['short', 'fast'], ['again', null], [null, null]])
  })
})
