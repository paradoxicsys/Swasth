import { describe, expect, it } from 'vitest'
import { Coach } from '../src/shared/coach.ts'
import { createSession, current, reduce, type Session, type SessionEvent } from '../src/shared/engine.ts'
import { cameraMove } from '../src/shared/form.ts'
import { LIBRARY } from '../src/shared/library.ts'
import { render } from '../src/shared/lines.ts'
import { demoFor, moveFor } from '../src/shared/moves.ts'
import { confirmPlan, editField, emptyExercise } from '../src/shared/plan.ts'
import { readMine } from '../src/shared/saved.ts'
import type { Exercise, Side } from '../src/shared/types.ts'

const ex = (name: string, side: Side | null = null, more: Partial<Exercise> = {}, id = 'a'): Exercise => ({ ...editField(emptyExercise(id), 'name', name), side, ...more })

describe('the demo of an exercise in our library', () => {
  it('is shown for every one of them when the sheet gives no side, and left or right is as good as the other', () => {
    for (const m of LIBRARY) expect(demoFor(ex(m.name))?.id, m.name).toBe(m.id)
    for (const m of LIBRARY.filter((x) => !moveFor(ex(x.name)))) if (moveFor(ex(m.name, 'left'))) expect(demoFor(ex(m.name, 'left'))).toEqual({ id: m.id, side: 'left' })
  })
  it('is shown for both sides one after the other, and not for both at the same moment', () => {
    expect(demoFor(ex('Heel slides', 'both'))).toEqual({ id: 'heel_slide', side: 'right', example: true })
    for (const how of ['Slide both heels together', 'Both legs at the same time', 'Dono pair ek saath', 'दोनों पैर एक साथ']) expect(demoFor(ex('Heel slides', 'both', { instruction_text: how })), how).toBeNull()
  })
  it('says when the side is only ours, and never takes a side for them', () => {
    expect(demoFor(ex('Heel slides'))).toEqual({ id: 'heel_slide', side: 'right', example: true })
    expect(cameraMove(ex('Heel slides'))).toBeNull()
  })
  it('is never the two-legged one for a sheet that asks for one leg', () => {
    for (const [name, side, how] of [['Bridge', 'right', 'Lift your hips with the right leg only'], ['Squats', 'left', 'Stand on the left leg and bend the knee'], ['Standing calf raises', 'right', 'Stand on the right foot only'], ['Sit to stand', 'left', null], ['Mini squats', 'right', null], ['One leg stand', 'left', null]] as const) expect(demoFor(ex(name, side, { instruction_text: how })), `${name} ${side}`).toBeNull()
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
  const plan = () => confirmPlan({ source: 'manual', confirmed_at: null, exercises: ['a', 'b', 'c'].map((id) => ex('Squats', null, { repetitions: 3, sets: 4 }, id)) }, 1), spoken = (s: Session) => run(s, { type: 'SPEECH_DONE', seq: s.seq })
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
  const second = (camera: boolean) => { let s = run(createSession(plan()), { type: 'START' }, sees(camera)); while (s.index === 0) s = run(s, go, ...(camera ? [rep, rep, rep] : [{ type: 'INTENT', intent: 'completed', via: 'touch' } as SessionEvent])); return s }
  it('the next exercise only begins, when its amounts have been heard and the camera counts again', () => {
    expect(says(run(spoken(second(true)), go))).toBe('Begin.')
  })
  it('somebody who starts before the amounts were spoken to the end still hears how many', () => expect(says(run(second(true), go))).toMatch(/^3 times/))
  it('without the camera they are always told to say when they have finished', () => {
    expect(says(run(spoken(second(false)), go))).toMatch(/Say done when you finish/)
    expect(says(run(spoken(second(true)), sees(false), go))).toMatch(/Say done when you finish/)
  })
  const at = (c: Coach, t: number, raised: string[], done: { clean: boolean } | null = null) => { const out = c.next({ t, raised, done, mayCue: true } as never); return out && typeof out === 'object' ? out.step : out }
  it('a tip is said in two sets, in other words the second time, and then no more', () => {
    let c = new Coach()
    const steps = [1, 2, 3].map(() => { const out = [at(c, 10_000, ['fast']), c.between()]; c = c.next_set(); return out })
    expect(steps).toEqual([['short', 'fast'], ['again', null], [null, null]])
  })
  it('the whole sentence comes once, also when the mistake was put right at first and came back later', () => {
    let c = new Coach()
    at(c, 10_000, ['fast']); at(c, 12_000, [], { clean: false }); at(c, 20_000, [], { clean: true })
    expect(c.between()).toBeNull()
    c = c.next_set()
    expect([at(c, 10_000, ['fast']), c.between()]).toEqual(['again', 'fast'])
    c = c.next_set()
    expect([at(c, 10_000, ['fast']), c.between()]).toEqual([null, null])
  })
  it('it is still said when the short tips are used up', () => {
    let c = new Coach()
    for (let i = 0; i < 2; i++) { at(c, 10_000, ['fast']); at(c, 12_000, [], { clean: false }); at(c, 20_000, [], { clean: true }); expect(c.between()).toBeNull(); c = c.next_set() }
    expect([at(c, 10_000, ['fast']), c.between()]).toEqual([null, 'fast'])
  })
})

describe('what is kept with the exercises', () => {
  const plan = confirmPlan({ source: 'manual', confirmed_at: null, exercises: [ex('Heel slides', null, { repetitions: 5 })] }, 1), old = { plan, figures: [], mic: false, camera: false, at: 1 }
  it('knows that figures were asked about, and that the camera was, and older plans are still read', () => {
    expect(readMine({ ...old, demos: true, asked: true })).toMatchObject({ demos: true, asked: true })
    expect(readMine(old)).toMatchObject({ figures: [] })
    expect(readMine(old)!.demos).toBeUndefined()
    expect(readMine({ ...old, demos: 'x', asked: 3 })).not.toBeNull()
  })
})
