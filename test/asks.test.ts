import { beforeAll, describe, expect, it } from 'vitest'
import { learnAll } from '../src/server/tongues.ts'
import { TRIAL, TRIAL_WORDS } from '../src/shared/trial.ts'
import { askAnswer, askMeant, ASKS, type Ask, type AskAnswer } from '../src/shared/asks.ts'
import { breakOver, createSession, current, inBreak, isActive, MOVE_MS, NO_ANSWER_MS, reduce, summarise, type Session, type SessionEvent } from '../src/shared/engine.ts'
import { fixedPrompts, render, urgentPrompts } from '../src/shared/lines.ts'
import { confirmPlan } from '../src/shared/plan.ts'
import { breakFor, firstBreak, fromBreak, moreBreak, nextBreak, spokenAt, stillHalts, stillWanted } from '../src/shared/reply.ts'
import { VoiceRouter } from '../src/shared/router.ts'
import { samplePlan } from '../src/shared/sample.ts'
import { decide } from '../src/shared/safety.ts'
import { FAR } from '../src/shared/tongues.ts'
import type { Classification, Intent, Lang } from '../src/shared/types.ts'
import { describe as told } from '../src/web/Summary.tsx'
import { words } from '../src/web/words.ts'

const run = (s: Session, ...evs: SessionEvent[]) => evs.reduce((x, e) => reduce(x, e, 1), s)
const say = (intent: Intent, via: 'voice' | 'touch' = 'voice'): SessionEvent => ({ type: 'INTENT', intent, via })
const answer = (to: Ask, a: AskAnswer): SessionEvent => ({ type: 'ANSWER', to, answer: a, via: 'voice' })
const tick = (ms: number): SessionEvent => ({ type: 'TICK', ms })
/** The first exercise is under way, past its warning. */
const moving = () => {
  let s = run(createSession(confirmPlan(samplePlan(), 0)), { type: 'START' })
  while (s.phase === 'instructing') s = run(s, { type: 'SPEECH_DONE', seq: s.seq })
  s = run(s, say('resume'))
  return s.line?.kind === 'guided' ? run(s, { type: 'SPEECH_DONE', seq: s.seq }) : s
}
const outcome = (s: Session) => summarise(s)[0]!

describe('"enough for today"', () => {
  const end = () => run(moving(), say('stop'))
  it('halts and asks, by voice and by the button', () => {
    for (const via of ['voice', 'touch'] as const) expect(run(moving(), say('stop', via))).toMatchObject({ phase: 'paused', ask: 'end', line: { kind: 'end' } })
  })
  it('asks why once, and then lets go: never more than two questions', () => {
    const why = run(end(), say('stop'))
    expect(why).toMatchObject({ phase: 'paused', ask: 'reason' })
    expect(run(why, say('stop'))).toMatchObject({ phase: 'completed', ask: null, line: { kind: 'ended' } })
    expect(run(why, answer('reason', 'end')).phase).toBe('completed')
  })
  it('does not ask for a reason that has been given already', () => {
    const s = run(end(), answer('end', 'tired'))
    expect(s).toMatchObject({ phase: 'completed', ended_for: 'tired' })
    expect(outcome(s)).toMatchObject({ outcome: 'stopped_user', ended_for: 'tired' })
    expect(summarise(s)[1]!.ended_for).toBeUndefined()
    expect(told(outcome(s), words('en-IN'))).toContain('Reason given: Tired')
  })
  it('goes on when they change their mind, and rests when they want that', () => {
    expect(run(end(), answer('end', 'go_on')).phase).toBe('exercising')
    expect(run(end(), answer('end', 'stay'))).toMatchObject({ phase: 'paused', ask: 'later' })
    expect(run(end(), say('stop'), answer('reason', 'go_on')).phase).toBe('exercising')
  })
  it('stops for pain when that is why, and the report has it', () => {
    for (const s of [run(end(), answer('end', 'pain')), run(end(), say('stop'), answer('reason', 'pain')), run(end(), say('pain_or_problem'))]) {
      expect(s).toMatchObject({ phase: 'pain_stopped', line: { kind: 'pain' } })
      expect(outcome(s)).toMatchObject({ outcome: 'stopped_pain', pain_at: { set: 1, severe: false } })
    }
  })
  it('waits for as long as they like, but does not hold somebody who has said yes and walked off', () => {
    expect(run(end(), tick(NO_ANSWER_MS.reason * 9))).toMatchObject({ phase: 'paused', ask: 'end' })
    expect(run(end(), say('stop'), tick(NO_ANSWER_MS.reason)).phase).toBe('completed')
  })
  it('ends at once from the page that has already asked', () => expect(run(moving(), { type: 'END' })).toMatchObject({ phase: 'completed', ask: null }))
})

describe('"my knee hurts"', () => {
  const hurt = () => run(moving(), say('pain_or_problem'))
  it('halts everything and asks how it feels', () => expect(hurt()).toMatchObject({ phase: 'paused', ask: 'feel', line: { kind: 'feel' } }))
  it('goes on only after a clear yes, more slowly, and the report still says that it hurt', () => {
    const s = run(hurt(), answer('feel', 'go_on'))
    expect(s).toMatchObject({ phase: 'exercising', ask: null, pace: 1.5 })
    const done = run(s, say('skip'))
    expect(outcome(done)).toMatchObject({ outcome: 'skipped', pain_at: { set: 1 } })
    expect(told(outcome(done), words('en-IN'))).toContain('Reported pain or a problem in set 1')
  })
  it('can leave out only this exercise', () => expect(run(hurt(), answer('feel', 'skip'))).toMatchObject({ index: 1, ask: null, phase: 'instructing' }))
  it('never offers it again at the end', () => {
    let s = run(hurt(), answer('feel', 'skip'))
    for (let i = 0; i < 20 && s.phase !== 'completed'; i++) { expect(s.offer ?? null).toBeNull(); s = run(s, say('resume'), say('completed')) }
    expect(s).toMatchObject({ phase: 'completed', line: { kind: 'finished' } })
    expect(outcome(s)).toMatchObject({ outcome: 'skipped', pain_at: { set: 1 } })
  })
  it('asks how it feels before it starts again, whichever way they come back to it', () => {
    const left = run(hurt(), answer('feel', 'skip')), rested = run(hurt(), { type: 'BREAK', minutes: 5, via: 'voice' })
    const second = run(moving(), say('next'), say('pain_or_problem'), { type: 'BREAK', minutes: 5, via: 'voice' }, say('previous'), say('resume'))
    let onItsOwn = second
    for (let i = 0; i < 9 && onItsOwn.index === 0; i++) onItsOwn = run(onItsOwn, say('resume'), say('completed'))
    for (const [s, index] of [[run(left, { type: 'GO_TO', index: 0, via: 'model' }), 0], [run(left, say('previous')), 0], [run(rested, say('previous')), 0], [onItsOwn, 1]] as const) {
      expect(s).toMatchObject({ phase: 'paused', ask: 'feel', hurting: true, index })
      expect(run(s, answer('feel', 'go_on'))).toMatchObject({ phase: 'instructing', index, hurting: false })
      expect(run(s, answer('feel', 'no')).phase).toBe('pain_stopped')
    }
    // Once they have said that they can go on, it is an exercise like any other.
    expect(run(hurt(), answer('feel', 'go_on'), say('next'), say('previous'))).toMatchObject({ phase: 'instructing', index: 0 })
  })
  it('on the last exercise: a yes to the one that was left out starts that one', () => {
    let s = run(moving(), say('skip'))
    while (s.index < s.exercises.length - 1) s = run(s, say('resume'), say('completed'))
    s = run(s, say('pain_or_problem'), { type: 'BREAK', minutes: 5, via: 'voice' }, say('skip'))
    expect(s).toMatchObject({ offer: 0, hurting: false, break_until: null })
    expect(run(s, say('resume'))).toMatchObject({ phase: 'instructing', index: 0 })
    // Finding a place for the camera belongs to an exercise, and none has been chosen yet.
    expect(run(s, { type: 'PLACE', view: 'side' })).toBe(s)
  })
  it('stops when they cannot go on, and counts the pain once', () => {
    const s = run(hurt(), answer('feel', 'no'))
    expect(s).toMatchObject({ phase: 'pain_stopped', line: { kind: 'pain' } })
    expect(s.log.filter((l) => l.type === 'pain')).toHaveLength(1)
  })
  it('does not ask again when it comes back in the same exercise', () => expect(run(hurt(), answer('feel', 'go_on'), say('pain_or_problem')).phase).toBe('pain_stopped'))
  it('gives time when asked, and says what to do when nobody answers', () => {
    const near = tick(NO_ANSWER_MS.feel - 1)
    expect(run(hurt(), near, answer('feel', 'stay'), near)).toMatchObject({ phase: 'paused', ask: 'later' })
    expect(run(hurt(), tick(NO_ANSWER_MS.feel))).toMatchObject({ phase: 'pain_stopped', line: { kind: 'pain' } })
  })
  it('never asks about a serious symptom', () => {
    for (const s of [moving(), hurt(), run(moving(), say('stop'))]) expect(run(s, say('severe_symptom'))).toMatchObject({ phase: 'pain_stopped', ask: null, line: { kind: 'severe' } })
  })
  it('lets nothing slow or old answer for them', () => {
    for (const s of [hurt(), run(moving(), say('stop'))]) {
      expect(stillHalts(1, 1, s)).toBe(false)
      expect(stillWanted({ turn: 1, index: 0, set: 1 }, 1, s)).toBe(false)
      for (const ev of [answer('reason', 'end'), { type: 'GO_TO', index: 1, via: 'model' }, { type: 'REPLY', text: 'x', refer: false }, { type: 'PLACE', view: 'side' }, { type: 'CAMERA_REP' }] as SessionEvent[]) expect(run(s, ev)).toBe(s)
    }
  })
})

describe('whatever is said, in any order', () => {
  it('never starts an exercise that hurt before they say that they can go on, and never offers it', () => {
    let seed = 1
    const random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
    const pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)]!
    const INTENTS: Intent[] = ['pause', 'resume', 'repeat', 'completed', 'completed', 'completed', 'skip', 'next', 'previous', 'stop', 'later', 'skip_set', 'pain_or_problem', 'possible_pain', 'question', 'report', 'slower', 'go_to', 'other']
    for (let n = 0; n < 1500; n++) {
      let s = run(createSession(confirmPlan(samplePlan(), 0)), { type: 'START' }), at = 1
      const open = new Set<string>(), hurt = new Set<string>(), story: string[] = []
      for (let k = 0; k < 30 && s.phase !== 'summary'; k++) {
        const r = random(), before = s
        const ev: SessionEvent = s.ask && r < 0.6 ? answer(s.ask, pick(['go_on', 'stay', 'no', 'skip', 'end', 'tired', 'pain'] as const)) : s.asking_pain && r < 0.5 ? { type: 'PAIN_ANSWER', pain: random() < 0.5, via: 'voice' }
          : r < 0.7 ? say(pick(INTENTS)) : r < 0.78 ? { type: 'GO_TO', index: Math.floor(random() * s.exercises.length), via: 'model' } : r < 0.82 ? { type: 'BREAK', minutes: 2, via: 'voice' }
          : r < 0.86 ? tick(1000) : r < 0.9 ? { type: 'PLACE', view: 'side' } : r < 0.93 ? { type: 'PLACED' } : { type: 'SPEECH_DONE', seq: s.seq }
        at += ev.type === 'TICK' ? 130_000 : 100
        s = reduce(s, ev, at)
        story.push(JSON.stringify(ev))
        for (const l of s.log.slice(before.log.length)) if (l.type === 'pain') { open.add(l.exercise_id!); hurt.add(l.exercise_id!) }
        if (ev.type === 'ANSWER' && ev.to === 'feel' && ev.answer === 'go_on') open.delete(current(before).id)
        const wrong = isActive(s) && (open.has(current(s).id) || s.hurting) ? 'started' : s.offer != null && s.offer !== before.offer && hurt.has(s.exercises[s.offer]!.id) ? 'offered' : before.phase === 'pain_stopped' && !['pain_stopped', 'summary'].includes(s.phase) ? 'restarted' : null
        if (wrong) expect.fail(`${wrong}: ${story.join(' ')}`)
      }
    }
  })
})

describe('"pause"', () => {
  const later = (s: Session, ms: number) => reduce(s, tick(100), 1 + ms)
  const MIN = 60_000, rest = (minutes: number): SessionEvent => ({ type: 'BREAK', minutes, via: 'voice' })
  it('asks what they would like, and "start" still goes on at once', () => {
    for (const via of ['voice', 'touch'] as const) {
      const s = run(moving(), say('pause', via))
      expect(s).toMatchObject({ phase: 'paused', line: { kind: 'choices' } })
      expect(s.ask).toBeFalsy()
      expect(run(s, say('resume')).phase).toBe('exercising')
    }
    expect(run(moving(), { type: 'INTENT', intent: 'pause', via: 'app' }).line).toEqual({ kind: 'paused' })
  })
  it('asks how long, keeps the time, and reminds twice', () => {
    const asked = run(moving(), say('pause'), say('later'))
    expect(asked).toMatchObject({ ask: 'later' })
    let s = run(asked, rest(28))
    expect(s).toMatchObject({ phase: 'paused', ask: null, line: { kind: 'break', minutes: 30 } })
    expect(later(s, 30 * MIN - 1)).toBe(s)
    s = later(s, 30 * MIN)
    expect(s).toMatchObject({ phase: 'paused', line: { kind: 'break_over' } })
    const twice = later(s, 31 * MIN)
    expect(twice.seq).toBe(s.seq + 1)
    expect(later(twice, 90 * MIN)).toBe(twice)
    expect(run(twice, say('resume'))).toMatchObject({ phase: 'exercising', break_until: null })
  })
  it('after pain, asks how it feels before anything starts, when the break is over or sooner', () => {
    const s = run(moving(), say('pain_or_problem'), rest(30))
    expect(s).toMatchObject({ phase: 'paused', ask: null, hurting: true })
    expect(later(s, 30 * MIN)).toMatchObject({ phase: 'paused', ask: 'feel' })
    for (const i of ['resume', 'skip_set', 'pain_or_problem'] as const) expect(run(s, say(i)), i).toMatchObject({ phase: 'paused', ask: 'feel' })
    expect(run(s, { type: 'GO_TO', index: 0, via: 'model' })).toMatchObject({ ask: 'feel' })
    expect(run(s, say('resume'), answer('feel', 'go_on'))).toMatchObject({ phase: 'exercising', hurting: false })
    expect(run(s, say('stop'), answer('end', 'go_on'))).toMatchObject({ phase: 'paused', ask: 'feel' })
  })
  it('says nothing about talk in the room, and keeps the time', () => {
    for (const s of [run(moving(), rest(5)), run(moving(), say('pain_or_problem'), rest(5))]) {
      const talk: SessionEvent[] = [{ type: 'UNCLEAR' }, { type: 'REPLY', text: 'Hello', refer: false }, { type: 'FIXED', kind: 'off_topic' }, { type: 'ANGLE', seen: 'side', lost: false }]
      for (const e of talk) expect(run(s, e), e.type).toBe(s)
      for (const i of ['pause', 'repeat', 'question', 'slower', 'louder', 'quieter', 'later', 'completed', 'report', 'other'] as const) expect(run(s, say(i)), i).toBe(s)
      const over = later(s, 5 * MIN)
      expect(over.seq).toBe(s.seq + 1)
    }
    const s = run(moving(), rest(5))
    expect(run(s, say('repeat', 'touch'))).not.toBe(s)
  })
  it('still hears pain, ending and starting in a break', () => {
    const s = run(moving(), rest(5))
    expect(run(s, say('severe_symptom'))).toMatchObject({ phase: 'pain_stopped', line: { kind: 'severe' } })
    expect(run(s, say('pain_or_problem'))).toMatchObject({ ask: 'feel' })
    expect(run(s, say('possible_pain'))).toMatchObject({ asking_pain: true })
    expect(run(s, say('stop'))).toMatchObject({ ask: 'end' })
    expect(run(s, say('resume'))).toMatchObject({ phase: 'exercising', break_until: null })
  })
  it('is a pause like any other once the time is over, so "yes" goes on', () => {
    const s = run(moving(), rest(5)), once = later(s, 5 * MIN), twice = later(once, 6 * MIN)
    expect(twice.break_until).toBeNull()
    for (const over of [once, twice]) {
      expect(over.line).toMatchObject({ kind: 'break_over' })
      expect([inBreak(over), breakOver(over), breakOver(run(over, say('stop')))]).toEqual([false, true, false])
      expect(spokenAt(over).moment).toBe('paused')
      // What Prism gave for "yes" and "haan" then. The limit for ending a running break would drop the second.
      for (const intent of [0.9, 0.69]) {
        const meant = decide({ pain: 0, severe: 0, unclear: 0, intent, to_app: 0.7 }, 'resume')
        expect(run(over, say(meant))).toMatchObject({ phase: 'exercising', break_until: null })
      }
      expect(run(over, say('repeat'))).not.toBe(over)
    }
    // A question that came up after the first reminder is not cut off by the second.
    expect(later(run(once, say('stop')), 6 * MIN)).toMatchObject({ ask: 'end' })
    expect([nextBreak('later', 5), nextBreak('pause', 5), nextBreak('other', 30), nextBreak(null, 10)]).toEqual([5, 5, null, null])
  })
  it('asks about a weak sign of pain too, also in a rest because of pain', () => {
    expect(run(moving(), say('pain_or_problem'), rest(30), say('possible_pain'))).toMatchObject({ ask: 'feel' })
  })
  it('keeps the break through a question that came up in it', () => {
    const s = run(moving(), rest(5)), asked = run(s, say('possible_pain')), ending = run(s, say('stop'))
    for (const q of [asked, ending]) expect(run(q, say('repeat'))).toBe(q)
    expect(run(asked, { type: 'PAIN_ANSWER', pain: false, via: 'voice' })).toMatchObject({ phase: 'paused', break_until: s.break_until })
    // Nobody said whether it hurts, so that is what they are asked when the time is over.
    expect(later(asked, 5 * MIN)).toMatchObject({ asking_pain: true, line: { kind: 'ask_pain' }, break_until: null })
    expect(later(ending, 5 * MIN)).toMatchObject({ ask: null, line: { kind: 'break_over' } })
  })
  it('needs more than "yes, okay" to end a break, and a wish for more time to make it longer', () => {
    const c = (intent: number, to_app: number) => ({ probabilities: { intent, to_app } as Classification['probabilities'] })
    expect(fromBreak({ intent: 'resume' }, c(0.61, 0.9))).toBeNull()
    expect(fromBreak({ intent: 'resume' }, c(0.76, 0.9))).toEqual({ intent: 'resume' })
    expect([fromBreak({ talk: true, otherwise: null }, c(1, 1)), fromBreak({ fixed: 'off_topic' }, c(1, 1)), fromBreak({ intent: 'question' }, c(1, 1))]).toEqual([null, null, null])
    expect(fromBreak({ intent: 'possible_pain' }, c(0.5, 0.13))).toBeNull()
    for (const intent of ['pain_or_problem', 'severe_symptom'] as const) expect(fromBreak({ intent }, c(0, 0))).toEqual({ intent })
    expect([moreBreak('later', 10, c(1, 0.9)), moreBreak('other', 10, c(1, 0.9)), moreBreak('pause', 2, c(1, 0.9)), moreBreak(null, 10, null)]).toEqual([10, null, null, null])
    expect([firstBreak('pause', 5), firstBreak('later', 30), firstBreak('pause', 2), firstBreak('other', 10), firstBreak('resume', 5), firstBreak('pause', null)]).toEqual([5, 30, null, null, null, null])
    expect(spokenAt(run(moving(), rest(5))).moment).toBe('resting')
    expect(spokenAt(run(moving(), say('pause'))).moment).toBe('paused')
  })
  it('has asked once already when the choices were heard, so finishing gets only one more question', () => {
    const s = run(moving(), say('pause')), told = run(s, { type: 'SPEECH_DONE', seq: s.seq })
    expect(run(told, say('stop'))).toMatchObject({ ask: 'reason' })
    expect(run(s, say('stop'))).toMatchObject({ ask: 'end' })
  })
  it('takes a stated length for an answer, but never over another wish', () => {
    expect([breakFor(null, 30), breakFor('other', 15), breakFor('later', 2), breakFor('pause', 5)]).toEqual([30, 15, 2, 5])
    expect([breakFor(null, 2), breakFor('stop', 30), breakFor('resume', 30), breakFor('pain_or_problem', 30), breakFor('later', null)]).toEqual([null, null, null, null, null])
  })
  it('leaves out one set, not the exercise, and does not count it', () => {
    let s = run(moving(), say('pause'), say('skip_set'))
    expect(s).toMatchObject({ phase: 'resting', index: 0, set: 2 })
    s = run(s, say('resume'), say('completed'))
    expect(s.index).toBe(1)
    expect(outcome(s)).toMatchObject({ outcome: 'started', sets_done: 1, sets_planned: 2 })
    expect(s.offered).toContain(s.exercises[0]!.id)
  })
})

describe('"slow down"', () => {
  it('makes the gap that is running longer, and not only the next one', () => {
    const s = run(moving(), tick(1000)), slow = run(s, say('slower'))
    expect(slow.remaining_ms).toBe(s.remaining_ms! + MOVE_MS / 2)
    expect(run(slow, say('slower'), say('slower'), say('slower')).pace).toBe(2.5)
  })
  it('is kept for exercises that nobody counts, where the voice and the figure follow it', () => {
    const s = moving(), own = s.exercises.findIndex((e) => !e.hold_seconds)
    expect(run({ ...s, index: own, phase: 'exercising', remaining_ms: null }, say('slower'))).toMatchObject({ pace: 1.5, line: { kind: 'own_pace' } })
  })
})

describe('what an answer means', () => {
  it('sets nobody who is hurting moving again on a maybe', () => {
    expect(askMeant('feel', { p: { go_on: 0.65, no: 0.3 }, severe: 0 })).toBeNull()
    expect(askMeant('feel', { p: { go_on: 0.9 }, severe: 0.01 })).toBe('go_on')
    expect(askMeant('feel', { p: { go_on: 0.9 }, severe: 0.35 })).toBe('no')
    expect(askMeant('feel', { p: { go_on: 0.9 }, severe: 0.8 })).toBe('severe')
  })
  it('puts pain before every other reason', () => { expect(askMeant('reason', { p: { pain: 0.4, end: 0.6 }, severe: 0 })).toBe('pain'); expect(askMeant('end', { p: { end: 0.9 }, severe: 0, why: { pain: 0.6 } })).toBe('pain') })
  it('never holds somebody who has said yes to finishing', () => { expect(askMeant('reason', { p: { else: 1 }, severe: 0 })).toBe('end'); expect(askMeant('end', { p: { else: 1 }, severe: 0 })).toBeNull() })
  it('waits when it may be a change of mind, and does not end it', () => expect(askMeant('reason', { p: { end: 0.6 }, severe: 0, on: 0.45 })).toBe('no'))
  it('takes "in the evening" for the end of this session', () => expect(askMeant('later', { p: { stay: 0.9 }, severe: 0, long: 0.8 })).toBe('end'))
  it('does without the model', () => {
    expect(['haan', 'nahi', 'dard nahi hai', 'dard hai', 'skip', 'hmm'].map((t) => askAnswer('feel', t))).toEqual(['go_on', 'no', 'go_on', 'no', 'skip', null])
    expect(['haan', 'nahi', 'continue', 'dard hai', 'hmm'].map((t) => askAnswer('end', t))).toEqual(['end', 'stay', 'go_on', 'pain', null])
    expect(['thak gaya', 'dard hai'].map((t) => askAnswer('reason', t))).toEqual(['end', 'pain'])
  })
  it('never takes a "no" with pain in it, or "cannot continue", for going on', () => {
    for (const t of ['नहीं, दर्द', 'नहीं दर्द', 'no, pain', 'no pain', 'नहीं, दर्द है', 'नहीं, दर्द हो रहा है', 'नहीं, अभी भी दर्द है', 'नहीं, दुख रहा है', 'No, it hurts', 'No, there is pain', 'No, my knee hurts',
      'cannot continue', 'not continue', "I can't go on", "don't start", 'शुरू मत करो', 'haan lag gaya', 'haan hai', 'haan thoda dukh', 'should I go on', 'ஆமா முடியாது', 'ಹೌದು ಆಗಲ್ಲ'])
      expect(['no', null], t).toContain(askAnswer('feel', t))
    for (const t of ['cannot continue', "I can't go on", 'शुरू मत करो']) for (const ask of ['end', 'later'] as const) expect(askAnswer(ask, t), t).not.toBe('go_on')
    expect(askAnswer('reason', 'cannot continue')).toBe('end')
  })
  it('still takes a clear yes', () => {
    for (const t of ['haan', 'haan haan', 'हाँ जी', 'yes, I can', 'yes, go on', 'okay, start', 'शुरू करो', 'haan theek hai', 'दर्द नहीं है', 'नहीं, दर्द नहीं है', 'अब दर्द नहीं हो रहा है', 'it does not hurt any more', "it doesn't hurt now", 'ನೋವಿಲ್ಲ', 'हो']) expect(askAnswer('feel', t), t).toBe('go_on')
    expect(['no, continue', 'नहीं, चलो'].map((t) => askAnswer('end', t))).toEqual(['go_on', 'go_on'])
  })
  it('does not take "yes, keep going" for finishing, or "let us go on" for skipping', () => {
    for (const t of ['हाँ, जारी रखो', 'yes, keep going', 'हाँ, आगे करते हैं', "don't skip it"]) for (const ask of ['feel', 'end'] as const) expect(askAnswer(ask, t), `${ask}: ${t}`).toBeNull()
    for (const t of ['haan', 'हाँ जी', 'yes please', 'yes okay']) expect(askAnswer('end', t), t).toBe('end')
    for (const t of ['skip', 'no, skip this', 'yes, skip', 'छोड़ दो', 'agla', 'next exercise']) expect(askAnswer('feel', t), t).toBe('skip')
    // A "no" in front changes nothing, but one behind does.
    expect(askAnswer('end', 'shuru nahi')).not.toBe('go_on')
    expect(askAnswer('feel', 'दर्द नहीं है, नहीं')).not.toBe('go_on')
  })
  it.each(TRIAL)('%s: goes on for yes and "it does not hurt", and never for "no" with pain, in either order', (lang) => {
    const w = TRIAL_WORDS[lang]
    for (const t of [...w.yes, ...w.resume!]) expect(askAnswer('feel', t), t).toBe('go_on')
    for (const p of w.pain_or_problem!) for (const n of w.no) for (const t of [`${n} ${p}`, `${n}, ${p}`, `${w.yes[0]} ${p}`]) if (!w.noPain.includes(t)) expect(['no', null], t).toContain(askAnswer('feel', t))
    expect(w.noPain.filter((t) => askAnswer('feel', t) === 'go_on').length, 'no pain').toBeGreaterThan(0)
  })
})

describe('hearing the answer', () => {
  beforeAll(learnAll)
  const ALL_LANGS: Lang[] = ['en-IN', 'hi-IN', ...FAR]
  const at = (ask: Ask): Session => ({ ...moving(), phase: 'paused', ask })
  const hear = (s: Session, text: string, over: string | null = null, type: 'partial' | 'final' = 'final') => new VoiceRouter().route({ type, text, utterance: 1 }, over, s)
  it.each(ALL_LANGS)('%s: the question is no answer to itself, and halts nothing', (lang) => {
    for (const ask of ASKS) {
      const s = at(ask), q = render({ kind: ask }, current(s), lang), all = q.split(' ')
      expect([fixedPrompts(lang).includes(q), urgentPrompts(lang).includes(q)]).toEqual([true, true])
      for (let n = 1; n <= all.length; n++) for (const piece of [all.slice(0, n), all.slice(-n)]) expect(hear(s, piece.join(' '), q), piece.join(' ')).toBeNull()
    }
  })
  it('waits for the whole sentence, and takes a plain yes without the model', () => {
    expect(hear(at('feel'), 'haan', null, 'partial')).toBeNull()
    expect(hear(at('feel'), 'haan')).toMatchObject({ reply: 'haan', to: 'feel', answer: 'go_on', plain: true })
    expect(hear(at('feel'), 'haan par abhi bhi dukh raha hai')).toMatchObject({ to: 'feel', answer: 'no', plain: false })
  })
  it('acts on a serious symptom at the first words', () => expect(hear(at('end'), 'chest pain', null, 'partial')).toMatchObject({ event: { intent: 'severe_symptom' } }))
  it('is not answered by the rest of the sentence that made us ask', () => {
    const r = new VoiceRouter(), part = (type: 'partial' | 'final', text: string, s: Session) => r.route({ type, text, utterance: 1 }, null, s)
    let s = moving()
    const first = part('partial', 'ghutna bahut dard kar', s)
    expect(first).toMatchObject({ event: { intent: 'pain_or_problem' } })
    s = run(s, (first as { event: SessionEvent }).event)
    expect(part('final', 'ghutna bahut dard kar raha hai haan', s)).toBeNull()
  })
})
