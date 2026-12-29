import { describe, expect, it } from 'vitest'
import { createSession, current, GIVE_UP_MS, MOVE_MS, reduce, summarise, type Session, type SessionEvent } from '../src/shared/engine.ts'
import { promptsFor, render } from '../src/shared/lines.ts'
import { HOLDS, MOVE_WORDS } from '../src/shared/moves.ts'
import { confirmPlan } from '../src/shared/plan.ts'
import { matchKeyword } from '../src/shared/safety.ts'
import { samplePlan, workoutPlan } from '../src/shared/sample.ts'
import type { Lang } from '../src/shared/types.ts'

const run = (s: Session, ...evs: SessionEvent[]) => evs.reduce((x, e) => reduce(x, e, 0), s)
const go: SessionEvent = { type: 'INTENT', intent: 'resume', via: 'touch' }, rep: SessionEvent = { type: 'CAMERA_REP' }
const sees = (on = true): SessionEvent => ({ type: 'CAMERA_FOLLOWS', on }), tick = (ms: number): SessionEvent => ({ type: 'TICK', ms })
const left = (ago = 0): SessionEvent => ({ type: 'CAMERA_HOLD', state: 'left', ago })
const reached: SessionEvent = { type: 'CAMERA_REACHED' }, done: SessionEvent = { type: 'INTENT', intent: 'completed', via: 'voice' }
const spoken = (s: Session) => run(s, { type: 'SPEECH_DONE', seq: s.seq })
const says = (s: Session, lang: Lang = 'en-IN') => (s.line ? render(s.line, current(s), lang) : '')
const count = (s: Session, n: number, lang: Lang = 'en-IN') => { const out: string[] = []; for (let i = 0; i < n; i++) { s = run(s, rep); out.push(says(s, lang)) } return { s, out } }
const squats = () => run(createSession(confirmPlan(workoutPlan(), 1)), { type: 'START' }, sees(), go) // 8 reps, 2 sets
// The first "start" brings the sheet's warning.
const kneeWith = (...first: SessionEvent[]) => run(createSession(confirmPlan(samplePlan(), 1)), { type: 'START' }, ...first, go, go) // 10 reps, 5 s hold, 2 sets
const knee = () => kneeWith(sees())
/** Time passing as it does in the app, with every sentence finished. */
const wait = (s: Session, ms: number) => { const lines: string[] = []; for (let t = 0; t < ms; t += 100) { const n = run(s, tick(100)); if (n.seq !== s.seq) lines.push(says(n)); s = n.seq !== s.seq ? spoken(n) : n } return { s, lines } }

describe('nobody moves', () => {
  it.each([['a hold', knee], ['no hold', squats]] as const)('nothing is counted, with %s', (_, begin) => {
    const { s, lines } = wait(begin(), GIVE_UP_MS * 5)
    expect(s).toMatchObject({ rep: 1, seen: 0, set: 1, index: 0 })
    expect(summarise(s)[0]).toMatchObject({ sets_done: 0, reps_done: 0, camera: null })
    expect(lines.filter((x) => /Begin when you like/.test(x))).toHaveLength(2)
  })
  it('an exercise with a hold is paused after a minute, and starts again when asked', () => {
    const { s } = wait(knee(), GIVE_UP_MS + 200)
    expect(s).toMatchObject({ phase: 'paused', paused_for: 'idle' })
    expect(run(s, go)).toMatchObject({ phase: 'exercising', rep: 1, idle_ms: 0, remaining_ms: null })
    expect(says(run(s, { type: 'INTENT', intent: 'question', via: 'voice', phrase: 'why did you stop' }))).toMatch(/did not see you move/)
  })
  it('at their own speed they are only reminded, as they may move in a way that is not counted', () => expect(wait(squats(), GIVE_UP_MS * 2).s.phase).toBe('exercising'))
  it('moving starts the waiting again', () => {
    const s = run(wait(squats(), 7000).s, rep)
    expect(wait(s, 7000).lines).toEqual([])
  })
})

describe('the camera counts aloud', () => {
  it('says every number, cheers at the right moments and ends the set by itself', () => {
    const { s, out } = count(squats(), 8)
    expect(out).toEqual(['1.', '2.', '3.', '4. Halfway there.', '5. Just 3 more to go.', '6.', '7. One more, the last rep.', 'Excellent! You did it. That set is over. Say start when you are ready for the next set.'])
    expect(s).toMatchObject({ phase: 'resting', set: 2 })
    expect(summarise(s)[0]).toMatchObject({ sets_done: 1, self_reported: false, camera: { reps: 8 } })
  })
  it('does it in Hindi too', () => expect(count(squats(), 8, 'hi-IN').out.slice(3, 7)).toEqual(['4. आधा रास्ता पार।', '5. सिर्फ़ 3 और।', '6.', '7. एक और, यह आख़िरी है।']))
  it('says at the start that it will count, but only if it can', () => {
    expect(says(squats())).toBe('8 times, at your own speed. I will count for you.')
    expect(says(run(squats(), done, sees(false), go))).toMatch(/Say done when you finish/)
  })
  it('praises the last exercise too, before the summary', () => {
    const p = workoutPlan(); p.exercises = [{ ...p.exercises[0]!, sets: 1 }]
    const { s } = count(run(createSession(confirmPlan(p, 1)), { type: 'START' }, sees(), go), 8)
    expect(s.phase).toBe('completed')
    expect(says(s)).toMatch(/^Excellent! You did it\. That was the last exercise/)
  })
  it('lets a correction finish before the next number, and still ends on time', () => {
    const cue = run(squats(), rep, { type: 'CAMERA_CUE', cue: 'fast' })
    const next = run(cue, rep)
    expect(next).toMatchObject({ seen: 2, line: { kind: 'cue' } })
    expect(says(run(spoken(next), rep))).toBe('3.')
    expect(count(cue, 7).s.phase).toBe('resting')
  })
  it('no praise for a set that was hardly begun', () => {
    expect(says(run(squats(), rep, done))).toMatch(/^That set is over/)
    expect(says(run(squats(), ...Array<SessionEvent>(6).fill(rep), done))).toMatch(/^Excellent/)
  })
  it.each(['pause', 'possible_pain', 'pain_or_problem', 'stop'] as const)('counts and cheers nothing after %s', (intent) => {
    const s = run(squats(), rep, { type: 'INTENT', intent, via: 'voice' })
    expect(run(s, rep, reached, rep)).toBe(s)
    expect(run(s, tick(GIVE_UP_MS * 2)).progress[s.exercises[0]!.id]!.partial_reps).toBe(s.progress[s.exercises[0]!.id]!.partial_reps)
  })
})

describe('around a hold, the camera leads', () => {
  it('waits for the user, holds for the time on the sheet, and counts when they are back', () => {
    let s = run(knee(), tick(6000))
    expect(s).toMatchObject({ phase: 'exercising', rep: 1, cue: 'move', remaining_ms: null, line: { kind: 'count', n: 1 } })
    s = run(s, reached)
    expect(s).toMatchObject({ phase: 'holding', remaining_ms: 5000 })
    s = run(s, tick(5000))
    expect(s).toMatchObject({ phase: 'exercising', cue: 'return', remaining_ms: null, line: { kind: 'release' } })
    expect(run(s, tick(7000)).rep).toBe(1)
    expect(run(s, rep)).toMatchObject({ rep: 2, cue: 'move', line: { kind: 'count', n: 2 } })
  })
  // Before, the clock ran on and this was counted as a whole hold.
  it('coming back early is not a whole hold: the time stands still, and it uses up one repetition', () => {
    const s = run(knee(), reached, tick(2000), left(500), rep, tick(3000))
    expect(s).toMatchObject({ phase: 'holding', rep: 1, seen: 0, remaining_ms: 3500, line: { kind: 'hold_left' } })
    const next = run(s, tick(600))
    expect(next).toMatchObject({ phase: 'exercising', rep: 2, cue: 'move', seen: 0, remaining_ms: null, line: { kind: 'count', n: 2 } })
    expect(summarise(next)[0]!.camera).toEqual({ reps: 0, cues: [], holds: { full: 0, short: 1, unseen: 0 } })
  })
  it('a movement without the hold is not a repetition', () => { const s = knee(); expect(run(s, rep)).toBe(s) })
  it('a hold without repetitions also waits for the user', () => {
    const p = workoutPlan(); p.exercises = [{ ...p.exercises[0]!, repetitions: null, hold_seconds: 10, sets: 1 }]
    const s = run(createSession(confirmPlan(p, 1)), { type: 'START' }, sees(), go, tick(5000))
    expect(s).toMatchObject({ phase: 'exercising', remaining_ms: null })
    expect(run(s, reached)).toMatchObject({ phase: 'holding', remaining_ms: 10_000 })
  })
  it('cheers as the last ones begin', () => {
    const at = (n: number) => render({ kind: 'count', n }, samplePlan().exercises[0]!, 'en-IN')
    expect([1, 6, 8, 9, 10].map(at)).toEqual(['1.', '6. Halfway there.', '8. Just 3 more to go.', '9.', '10. One more, the last rep.'])
  })
})

describe('without a camera', () => {
  it('says that it cannot see, before anything is timed, and only once for an exercise', () => {
    const s = kneeWith()
    expect(says(s)).toBe('I cannot see you, so please follow my count.')
    expect(run(s, tick(5000))).toMatchObject({ rep: 1, remaining_ms: null })
    const one = spoken(s)
    expect(one).toMatchObject({ rep: 1, remaining_ms: MOVE_MS, line: { kind: 'count', n: 1 } })
    expect(run(one, tick(MOVE_MS))).toMatchObject({ phase: 'holding' })
    expect(run(one, done, go).line).toEqual({ kind: 'count', n: 1 })
  })
  it('says that the camera is only a mirror when it is on but cannot check this one', () => {
    const s = kneeWith({ type: 'CAMERA_MIRROR', on: true })
    expect(says(s)).toBe('The camera is only a mirror for this one, so please follow my count.')
    expect(says(spoken(s))).toBe('1.')
  })
  it('goes on even if the voice never finishes', () => expect(run(kneeWith(), tick(5000), tick(5000)).line).toEqual({ kind: 'count', n: 1 }))
  it('a camera that stops in the middle is said, and the repetition starts again', () => {
    const s = run(knee(), reached, tick(5000), rep, sees(false))
    expect(s).toMatchObject({ rep: 2, line: { kind: 'guided' }, remaining_ms: null })
    expect(spoken(s)).toMatchObject({ rep: 2, cue: 'move', remaining_ms: MOVE_MS })
  })
  it('a camera that comes on takes over from the clock', () => expect(run(spoken(kneeWith()), sees())).toMatchObject({ rep: 1, remaining_ms: null }))
})

describe('placing the phone', () => {
  const place: SessionEvent = { type: 'PLACE', view: 'head' }
  const began = () => run(createSession(confirmPlan(workoutPlan(), 1), ['ex1']), { type: 'START' }, place)
  it('comes before the explanation, which follows once the camera sees enough', () => {
    expect(began()).toMatchObject({ phase: 'placing', line: { kind: 'place', view: 'head' } })
    expect(run(spoken(began()), tick(GIVE_UP_MS), rep, reached)).toMatchObject({ phase: 'placing', seen: 0 })
    expect(run(began(), { type: 'PLACED' })).toMatchObject({ phase: 'instructing', line: { kind: 'instruction' } })
    expect(run(began(), go).phase).toBe('instructing')
  })
  it('keeps the praise for the exercise before', () => {
    const p = workoutPlan(); p.exercises[0]!.sets = 1
    const next = count(run(createSession(confirmPlan(p, 1)), { type: 'START' }, sees(), go), 8).s
    expect(says(run(next, place))).toMatch(/^Excellent! You did it\. Stand your phone up/)
  })
  it('never holds back a pain report, and never interrupts an exercise', () => {
    expect(run(began(), { type: 'INTENT', intent: 'pain_or_problem', via: 'voice' })).toMatchObject({ phase: 'paused', ask: 'feel' })
    for (const s of [squats(), run(squats(), { type: 'INTENT', intent: 'possible_pain', via: 'voice' }), run(squats(), { type: 'INTENT', intent: 'pain_or_problem', via: 'voice' })]) expect(run(s, place)).toBe(s)
  })
})

it('every drawn exercise says whether guides hold it, and a hint is only seconds', () => {
  expect(Object.keys(HOLDS).sort()).toEqual(Object.keys(MOVE_WORDS).sort())
  for (const h of Object.values(HOLDS)) if (h && h !== 'none') expect(h).toMatch(/^\d+(–\d+)?$/)
})

it.each(['en-IN', 'hi-IN'] as const)('everything said while counting is ready in time, and is no command: %s', (lang) => {
  for (const [begin, events] of [[squats, [rep]], [knee, [reached, tick(5000), rep]]] as const) {
    let s = begin()
    const e = current(s), ready = promptsFor(e, lang, { watched: true, first: true })
    while (s.phase === 'exercising' || s.phase === 'holding') {
      s = run(s, ...events)
      const text = render(s.line!, e, lang)
      expect(ready).toContain(text)
      if (s.line!.kind === 'tally' || s.line!.kind === 'count') expect(matchKeyword(text)).toBeNull()
    }
  }
})
