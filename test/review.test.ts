import { describe, expect, it } from 'vitest'
import { Coach } from '../src/shared/coach.ts'
import { createSession, current, MOVE_MS, reduce, RETURN_MS, summarise, suspend, type Session, type SessionEvent } from '../src/shared/engine.ts'
import { render } from '../src/shared/lines.ts'
import { confirmPlan } from '../src/shared/plan.ts'
import { samplePlan, workoutPlan } from '../src/shared/sample.ts'
import type { Exercise } from '../src/shared/types.ts'

// What an independent review found in the camera coach. Each of these went wrong once.
const run = (s: Session, ...evs: SessionEvent[]) => evs.reduce((x, e) => reduce(x, e, 0), s)
const say = (intent: 'resume' | 'louder' | 'slower' | 'completed'): SessionEvent => ({ type: 'INTENT', intent, via: 'voice' })
const tick = (ms: number): SessionEvent => ({ type: 'TICK', ms }), sees = (on = true): SessionEvent => ({ type: 'CAMERA_FOLLOWS', on })
const at = (state: 'in' | 'left' | 'unseen'): SessionEvent => ({ type: 'CAMERA_HOLD', state, ago: 0 }), reached: SessionEvent = { type: 'CAMERA_REACHED' }, rep: SessionEvent = { type: 'CAMERA_REP' }
const spoken = (s: Session) => run(s, { type: 'SPEECH_DONE', seq: s.seq })
const begin = (change: Partial<Exercise>, ...first: SessionEvent[]) => { const p = samplePlan(); p.exercises = [{ ...p.exercises[0]!, precautions_text: null, ...change }]; return run(createSession(confirmPlan(p, 1)), { type: 'START' }, ...first, say('resume')) }
const wait = (s: Session, ms: number) => { for (let t = 0; t < ms; t += 100) s = run(s, tick(100)); return s }

describe('a set never stops for ever', () => {
  it.each(['louder', 'slower'] as const)('"%s" while the app says that it counts by the clock', (word) => {
    const s = run(begin({}), say(word))
    expect(spoken(s)).toMatchObject({ rep: 1, remaining_ms: expect.any(Number), line: { kind: 'count', n: 1 } })
    expect(wait(s, 10_000).remaining_ms).not.toBeNull()
  })
  it('the camera is lost before a hold without repetitions has begun', () => {
    const s = run(begin({ repetitions: null }, sees()), sees(false))
    expect(s.line).toEqual({ kind: 'guided' })
    expect(spoken(s)).toMatchObject({ phase: 'holding', remaining_ms: 5000 })
  })
})

describe('the report on a hold without repetitions', () => {
  it('counts the whole ones', () => {
    let s = begin({ repetitions: null, sets: 3 }, sees())
    s = run(s, reached, tick(5000), say('resume'), reached, tick(5000), say('resume'), reached, tick(1000), at('left'), tick(RETURN_MS))
    expect(summarise(s)[0]!.camera!.holds).toEqual({ full: 2, short: 1, unseen: 0 })
  })
  it('does not take moving out and back for a hold', () => { const s = begin({ repetitions: null }, sees()); expect(run(s, rep, rep)).toBe(s) })
})

it('nobody is told the same thing about one hold over and over', () => {
  let s = run(begin({ hold_seconds: 60 }, sees()), reached)
  const said: string[] = []
  for (let i = 0; i < 10; i++) for (const e of [at('unseen'), at('in'), at('left'), at('in')]) { const n = run(s, e, tick(300)); if (n.seq !== s.seq) said.push(n.line!.kind); s = n }
  expect(said.sort()).toEqual(['hold_back', 'hold_left', 'unseen'])
})

describe('one rest, and no advice against it', () => {
  const small = (c: Coach): SessionEvent => ({ type: 'CAMERA_SMALL', aloud: true, fine: c.smallerIsFine, rested: c.offeredRest })
  const squats = () => run(createSession(confirmPlan(workoutPlan(), 1)), { type: 'START' }, sees(), say('resume'))
  it('somebody who was offered a rest is not asked for a little more, nor offered another', () => {
    const c = new Coach()
    expect(c.next({ t: 0, raised: ['shallow'], done: { clean: false }, mayCue: true })).toEqual({ cue: 'shallow', step: 'short' })
    let s = squats()
    const said: unknown[] = []
    for (let i = 0; i < 9; i++) { const n = run(s, small(c)); if (n.seq !== s.seq) said.push(n.line); s = n }
    expect(said).toEqual([{ kind: 'small', n: 1 }])
  })
  it('the coach does not repeat what the session has offered', () => {
    const c = new Coach()
    c.heard('rest')
    expect(c.next({ t: 0, raised: ['shallow'], done: { clean: false }, mayCue: true })).toBeNull()
  })
  it('in a set that runs on time, small movements are only shown', () => {
    const s = begin({ repetitions: null, hold_seconds: null, duration_seconds: 60 }, sees())
    expect(run(s, small(new Coach()), small(new Coach()), small(new Coach()), small(new Coach())).seq).toBe(s.seq)
  })
})

it('a session kept by an older version has everything it needs', () => {
  const old = run(begin({ repetitions: null, hold_seconds: null, duration_seconds: 60 }, sees()), { type: 'INTENT', intent: 'pause', via: 'touch' }) as Partial<Session>
  for (const k of ['small', 'small_said', 'hold', 'left_ms', 'lost', 'unseen', 'hold_said', 'mirror'] as const) delete old[k]
  const s = run(suspend(old as Session), say('resume'), sees(), { type: 'CAMERA_SMALL', aloud: true }, { type: 'CAMERA_SMALL', aloud: true })
  expect(s).toMatchObject({ phase: 'exercising', small: 2, small_said: 0, hold: 'in' })
  expect(suspend(old as Session).phase).toBe('paused')
})
it('placing the phone cannot start a finished exercise again', () => {
  const p = workoutPlan()
  let s = run(createSession(confirmPlan(p, 1)), { type: 'START' }, { type: 'INTENT', intent: 'skip', via: 'touch' })
  for (let i = 0; i < 12 && s.offer == null; i++) s = run(s, say('resume'), say('completed'))
  expect(s.offer).not.toBeNull()
  expect(run(s, { type: 'PLACE', view: 'side' })).toBe(s)
})
it('on the clock the time out and back is still the app’s own', () => {
  const s = spoken(begin({}))
  expect(s.remaining_ms).toBe(MOVE_MS)
  expect(render(s.line!, current(s), 'en-IN')).toBe('1.')
})
