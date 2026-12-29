import { describe, expect, it } from 'vitest'
import { feelsMeant } from '../src/shared/asks.ts'
import { createSession, current, CALL_MS, HELLO_MS, HINT_TIMES, OFFER_MS, reduce, restOffered, summarise, type Session, type SessionEvent } from '../src/shared/engine.ts'
import { ALL, promptsFor, render, talkPrompts } from '../src/shared/lines.ts'
import { confirmPlan } from '../src/shared/plan.ts'
import { decide, matchKeyword, painAnswer } from '../src/shared/safety.ts'
import { choose, meantFor, onlyFeels } from '../src/shared/reply.ts'
import { samplePlan, workoutPlan } from '../src/shared/sample.ts'
import { learnTongue, FAR } from '../src/shared/tongues.ts'
import type { Intent, Lang } from '../src/shared/types.ts'
import { readFileSync } from 'node:fs'

for (const l of FAR) learnTongue(l, JSON.parse(readFileSync(new URL(`../src/shared/tongues/${l}.json`, import.meta.url), 'utf8')))
const LANGS: Lang[] = ['en-IN', 'hi-IN', ...FAR]
const run = (s: Session, ...evs: SessionEvent[]) => evs.reduce((x, e) => reduce(x, e, 0), s)
const say = (intent: Intent): SessionEvent => ({ type: 'INTENT', intent, via: 'voice' }), go = say('resume')
const ask: SessionEvent = { type: 'CHECK_IN' }, rep: SessionEvent = { type: 'CAMERA_REP' }, sees: SessionEvent = { type: 'CAMERA_FOLLOWS', on: true }
const spoken = (s: Session) => run(s, { type: 'SPEECH_DONE', seq: s.seq })
/** Until everything has been explained. */
const ready = (s: Session) => { while (s.phase === 'instructing') s = spoken(s); return s }
const says = (s: Session, lang: Lang = 'en-IN') => (s.line ? render(s.line, current(s), lang) : '')
const plan = (sets = 2, n = 2) => { const p = workoutPlan(); p.exercises = p.exercises.slice(0, n).map((e) => ({ ...e, sets, repetitions: 3 })); return confirmPlan(p, 1) }
const start = (sets = 2) => ready(run(createSession(plan(sets)), { type: 'START' }, sees))
const whole = (s: Session) => run(s, go, rep, rep, rep)

describe('asks how it is going', () => {
  it('says hello first, when somebody can answer, and explains after the answer or a short silence', () => {
    const s = run(createSession(plan()), { type: 'START', greet: true }, sees), quiet: SessionEvent = { type: 'TICK', ms: HELLO_MS }
    expect(s).toMatchObject({ phase: 'instructing', line: { kind: 'hello' } })
    expect(spoken(s)).toBe(s)
    expect(run(s, { ...quiet, busy: true }, { type: 'TICK', ms: HELLO_MS - 1 }).line?.kind).toBe('hello')
    expect(run(s, quiet).line?.kind).toBe('instruction')
    const good = run(s, { type: 'FEELS', how: 'good' })
    expect([good.line?.kind, spoken(good).line?.kind]).toEqual(['good', 'instruction'])
    // Said aloud, "let us start" gets the explanation first. The button starts at once.
    expect(run(s, go).line?.kind).toBe('instruction')
    expect(run(s, { ...go, via: 'touch' } as SessionEvent).phase).toBe('exercising')
    expect(run(createSession(plan()), { type: 'START' }).line?.kind).toBe('instruction')
  })
  it('hello never skips the warning on the sheet', () => {
    const p = confirmPlan(samplePlan(), 1), s = run(createSession(p), { type: 'START', greet: true })
    expect(run(s, go, go).line?.kind).toBe('warning')
    expect(run(s, { ...go, via: 'touch' } as SessionEvent).line?.kind).toBe('warning')
  })
  it('asks about an exercise once, in the rest after a set', () => {
    const s = run(whole(start()), ask)
    expect(s).toMatchObject({ phase: 'resting', line: { kind: 'how' } })
    const next = ready(whole(s))
    expect(next.index).toBe(1)
    expect(run(next, ask)).toBe(next)
  })
  it('never once the next exercise has begun, or "it hurt" would be written under the wrong one', () => {
    for (const next of [run(whole(start(1))), ready(whole(start(1)))]) { expect(next.index).toBe(1); expect(run(next, ask)).toBe(next) }
    const s = run(whole(start()), ask, say('pain_or_problem'), { type: 'ANSWER', to: 'feel', answer: 'no', via: 'voice' }), rows = summarise(s)
    expect(rows.map((r) => r.outcome)).toEqual(['stopped_pain', 'not_started'])
  })
  it('never while moving, in a pause, over a question, or after pain', () => {
    const moving = run(start(), go)
    for (const s of [moving, run(moving, rep), run(moving, say('pause')), run(moving, say('possible_pain')), run(moving, say('pain_or_problem')), run(moving, say('stop')), run(moving, say('severe_symptom'))]) expect(run(s, ask)).toBe(s)
    let s = run(moving, say('pain_or_problem'), { type: 'ANSWER', to: 'feel', answer: 'go_on', via: 'voice' })
    s = run(s, go, rep, rep, rep)
    expect(s.phase).toBe('resting')
    expect(run(s, ask)).toBe(s)
  })
  it('not when the rest is nearly over', () => {
    const p = plan(); p.exercises[0]!.rest_seconds = 20
    const s = whole(ready(run(createSession(p), { type: 'START' }, sees)))
    const late = run(s, { type: 'TICK', ms: 13_000 })
    expect(run(late, ask)).toBe(late)
    expect(run(s, ask).remaining_ms).toBe(s.remaining_ms)
  })
  it('answers, and changes only how fast it goes', () => {
    const s = run(whole(start()), ask), hard = run(s, { type: 'FEELS', how: 'hard' })
    expect(hard).toMatchObject({ line: { kind: 'hard' }, pace: 1.5, exercises: s.exercises, set: s.set, remaining_ms: s.remaining_ms })
    expect(run(s, { type: 'FEELS', how: 'good' })).toMatchObject({ line: { kind: 'good' }, pace: 1 })
    expect(run(hard, { type: 'FEELS', how: 'tired' })).toBe(hard)
  })
  it('pain said as the answer halts at once', () => expect(run(whole(start()), ask, say('pain_or_problem'))).toMatchObject({ phase: 'paused', ask: 'feel', hurting: true }))
  it('takes pain seriously early, and lets an unclear answer go', () => {
    expect(feelsMeant({ p: { good: 0.6, pain: 0.35 }, severe: 0 })).toBe('pain')
    expect(feelsMeant({ p: { tired: 0.9 }, severe: 0.3 })).toBe('pain')
    expect(feelsMeant({ p: { tired: 0.9 }, severe: 0.7 })).toBe('severe')
    expect(feelsMeant({ p: { hard: 0.7 }, severe: 0 })).toBe('hard')
    expect(feelsMeant({ p: { good: 0.4, else: 0.5 }, severe: 0 })).toBeNull()
  })
  it('says once that it did not understand, and never while they move', () => {
    const s = run(start(), { type: 'UNCLEAR' })
    expect(s.line?.kind).toBe('unclear')
    expect(run(s, { type: 'UNCLEAR' })).toBe(s)
    const moving = run(start(), go)
    expect(run(moving, { type: 'UNCLEAR' })).toBe(moving)
  })
})

describe('does not repeat itself', () => {
  it('a whole session says no sentence twice in a row, and none but the numbers more than twice', () => {
    for (const lang of LANGS) {
      const p = plan(3, 2); p.exercises.forEach((e) => { e.rest_seconds = 30 })
      let s = ready(run(createSession(p), { type: 'START' }, sees))
      const out: string[] = [], step = (ev: SessionEvent) => { const n = run(s, ev); if (n.seq !== s.seq && n.line) out.push(says(n, lang)); s = n }
      for (let i = 0; i < 80 && s.phase !== 'summary'; i++) {
        if (s.phase === 'instructing' || s.phase === 'completed') step({ type: 'SPEECH_DONE', seq: s.seq })
        else if (s.phase === 'exercising') step(rep)
        else { step(ask); if (s.line?.kind === 'how') step({ type: 'FEELS', how: 'good' }); step(go) }
      }
      expect(s.phase).toBe('summary')
      out.forEach((x, i) => expect(x, lang).not.toBe(out[i - 1]))
      for (const x of new Set(out)) if (!/^\d+\.$/.test(x)) expect(out.filter((y) => y === x).length, `${lang} ${x}`).toBeLessThanOrEqual(2)
    }
  })
  it('says how to go on a few times, and then leaves it to the button', () => {
    let s = start(9)
    const lines: string[] = []
    for (let i = 0; i < 5; i++) { s = whole(s); lines.push(says(s)) }
    expect(lines.filter((x) => /Say start/.test(x)).length).toBeLessThan(HINT_TIMES + 1)
    // By then praise says it.
    expect(lines.at(-1)).not.toMatch(/That set is over/)
    // Asked for, everything is said again.
    expect(says(run(s, go, say('repeat')))).toMatch(/Squats/)
  })
  it('after a pause it goes on where it was, with what the camera has counted', () => {
    const s = run(start(), go, rep, rep, say('pause'), go)
    expect(s).toMatchObject({ phase: 'exercising', seen: 2, line: { kind: 'resumed' } })
    expect(run(s, rep).phase).toBe('resting')
  })
  it('the name and the amounts are not said again after the phone has been placed', () => {
    const p = plan(), ids = p.exercises.map((e) => e.id), s = run(createSession(p, ids), { type: 'START' }), place: SessionEvent = { type: 'PLACE', view: 'side' }, placed: SessionEvent = { type: 'PLACED' }
    expect(run(s, place, placed).line?.kind).toBe('instruction')
    const later = run(spoken(s), place, placed)
    expect(later).toMatchObject({ phase: 'instructing', line: { kind: 'brief' } })
    expect(spoken(later).phase).toBe('ready')
  })
  it('a question before the start is answered, and then "start" starts', () => {
    const s = run(start(), say('pause'), go)
    expect(s.phase).toBe('exercising')
  })
  it('a warning is always read in full, however often "say start" has been said', () => {
    const p = samplePlan(), s = run(createSession(confirmPlan(p, 1)), { type: 'START' }), e = p.exercises.find((x) => x.precautions_text)!
    expect(render({ kind: 'warning', quiet: true }, e, 'en-IN')).toContain(e.precautions_text!)
    expect(run({ ...s, hints: 99 }, say('severe_symptom')).line).toEqual({ kind: 'severe' })
    expect(run({ ...s, hints: 99 }, say('possible_pain')).line).toEqual({ kind: 'ask_pain' })
  })
  it('every later line is loaded ahead', () => {
    const p = plan(3), e = p.exercises[0]!, ahead = promptsFor(e, 'en-IN', { watched: true, first: true })
    for (const t of ['This is set 2 of 3. 3 times.', '2. This is the last rep.', 'Strong work.', 'All right, let us carry on.']) expect(ahead).toContain(t)
  })
})

describe.each(LANGS)('the new words in %s', (lang) => {
  const texts = () => [...talkPrompts(lang), ...promptsFor(plan(3).exercises[0]!, lang, { watched: true }).filter((t) => !/\d+ /.test(t))]
  it('hold no command that would halt, end or skip, and no answer to the pain question', () => {
    for (const t of talkPrompts(lang)) {
      expect([null, 'question', 'resume', 'slower', undefined], `${t} -> ${matchKeyword(t)?.phrase}`).toContain(matchKeyword(t)?.intent)
      expect(painAnswer(t), t).toBeNull()
    }
    expect(texts().length).toBeGreaterThan(8)
  })
  it('are its own', () => { if (lang !== 'en-IN') for (const [i, t] of talkPrompts(lang).entries()) expect(t).not.toBe(talkPrompts('en-IN')[i]) })
})
it('has two more ways for each of the lines that come back', () => { for (const l of ['en-IN', 'hi-IN'] as const) for (const w of Object.values(ALL[l].ways)) expect(new Set(w).size).toBe(2) })

describe('a question is not a command', () => {
  const p = (words: number, pain = 0) => ({ pain, severe: 0, unclear: 0, intent: 0.9, to_app: 0.9, words })
  it('"why am I doing this one?" is answered, and does not skip it', () => {
    for (const top of ['skip', 'next', 'resume', 'go_to'] as const) { expect(decide(p(0.8), top)).toBe('question'); expect(decide(p(0.5), top)).toBe(top) }
  })
  it('ending, a pause, saying it again, slower and finishing stay what they are', () => { for (const top of ['stop', 'pause', 'repeat', 'slower', 'completed'] as const) expect(decide(p(0.99), top)).toBe(top) })
  it('pain comes first, also inside a question', () => {
    expect(decide(p(0.99, 0.7), 'skip')).toBe('pain_or_problem')
    expect(decide(p(0.99, 0.3), 'question')).toBe('possible_pain')
    expect(decide({ ...p(0.99), severe: 0.7 }, 'next')).toBe('severe_symptom')
  })
})
describe('what counts as the answer to "how did that one feel?"', () => {
  it('"I am good" is one, and "good, start" is a start', () => {
    expect(onlyFeels('good', { intent: 'resume' }, 'I am good')).toBe(true)
    expect(onlyFeels('good', { intent: 'resume' }, 'good, start', 'resume')).toBe(false)
    expect(onlyFeels('tired', { talk: true, otherwise: 'question' }, 'a bit tired')).toBe(true)
    expect(onlyFeels('good', { talk: true, otherwise: 'question' }, 'good, but why do I have to do this one')).toBe(false)
  })
  it('"it was really hard" is one, also when it sounds a little like pain', () => { for (const intent of ['possible_pain', 'question', 'pause', 'slower'] as const) expect(onlyFeels('hard', { intent }, 'it was really hard')).toBe(true) })
  it('reported pain, a serious symptom, ending and skipping never are', () => { for (const how of ['good', 'hard', 'tired'] as const) for (const intent of ['pain_or_problem', 'severe_symptom', 'stop', 'skip', 'next'] as const) expect(onlyFeels(how, { intent }, 'x')).toBe(false) })
  it('nor is anything with a word that halts', () => { for (const word of ['possible_pain', 'pause', 'stop', 'pain_or_problem'] as const) expect(onlyFeels('hard', { intent: 'possible_pain' }, 'x', word)).toBe(false) })
  it('tired, and wanting a pause, is a pause', () => expect(onlyFeels('tired', { intent: 'pause' }, 'I feel like resting now')).toBe(false))
})
describe('nobody is left in silence', () => {
  const quiet: SessionEvent = { type: 'TICK', ms: CALL_MS }
  it('says once more how to start, before an exercise and in an open rest', () => {
    for (const s of [{ ...start(), hints: 9 }, { ...whole(start()), hints: 9 }]) {
      expect(run(s, { ...quiet, busy: true })).toMatchObject({ seq: s.seq })
      const called = run(s, quiet)
      expect(says(called)).toBe('Say start when you are ready.')
      expect(called.phase).toBe(s.phase)
      expect(run(called, quiet, quiet, quiet).seq).toBe(called.seq)
    }
  })
  it('a pause always says how to go on, however often it has been said', () => {
    for (const lang of LANGS) for (const by of [say('pause'), { type: 'INTENT', intent: 'pause', via: 'app' } as SessionEvent]) {
      const first = run({ ...start(), log: [], hints: 0 }, go, by), later = run({ ...run(start(), go, say('pause'), go), hints: 99 }, by)
      expect(later.line?.quiet).toBeUndefined()
      expect(says(later, lang)).toBe(render({ kind: 'paused' }, current(later), lang))
      expect(first.phase).toBe('paused')
    }
    expect(says(run({ ...start(), hints: 99 }, go, say('pause'), { type: 'INTENT', intent: 'question', via: 'voice', phrase: 'what is next' }))).toMatch(/Say start to go on/)
  })
})

describe('small movements, after pain and when a rest is offered', () => {
  const small: SessionEvent = { type: 'CAMERA_SMALL', aloud: true }, many = (s: Session, n: number) => run(s, ...Array<SessionEvent>(n).fill(small))
  const said = (s: Session, n: number) => { const out: number[] = []; for (let i = 0; i < n; i++) { const x = run(s, small); if (x.seq !== s.seq && x.line?.kind === 'small') out.push(x.line.n); s = x } return out }
  it('nobody who has reported pain is asked for a little more, in this exercise or a later one', () => {
    expect(said(run(start(), go), 8)[0]).toBe(0)
    const on = run(start(1), go, say('pain_or_problem'), { type: 'ANSWER', to: 'feel', answer: 'go_on', via: 'voice' })
    const again = on.phase === 'exercising' ? on : run(ready(on), go)
    expect(again.phase).toBe('exercising')
    expect(said(again, 12)).not.toContain(0)
    expect(said(run(ready(run(again, rep, rep, rep)), go), 12)).not.toContain(0)
  })
  it('a rest that was offered can be taken for a while, and only while they move', () => {
    const s = many(run(start(), go), 8)
    expect(s.line).toMatchObject({ kind: 'small', n: 2 })
    expect([restOffered(s, 0), restOffered(s, OFFER_MS), restOffered(s, OFFER_MS + 1)]).toEqual([true, true, false])
    expect(restOffered(run(s, say('pause')), 0)).toBe(false)
    expect(restOffered(run(s, say('pain_or_problem')), 0)).toBe(false)
    expect(restOffered(many(run(start(), go), 2), 0)).toBe(false)
    expect(restOffered(run(run(start(), go), { type: 'CAMERA_CUE', cue: 'fast', step: 'rest' }), 0)).toBe(true)
  })
})

describe('health is for the physio, and the talk stays with the exercises', () => {
  const c = (x: object = {}) => ({ intent: 'question' as const, talk: true, refer: false, ...x })
  const physio: SessionEvent = { type: 'FIXED', kind: 'ask_physio' }, off: SessionEvent = { type: 'FIXED', kind: 'off_topic' }
  it('no model is asked, with conversation on or off', () => {
    for (const chat of [true, false]) {
      expect(choose(c({ refer: true }), chat, false)).toEqual({ fixed: 'ask_physio' })
      expect(choose(c({ elsewhere: true, intent: 'other' }), chat, false)).toEqual({ fixed: 'off_topic' })
    }
  })
  it('pain, stop and commands still come first, and our own voice is not answered', () => {
    for (const intent of ['possible_pain', 'pain_or_problem', 'severe_symptom', 'stop', 'pause', 'skip'] as const) expect(choose(c({ refer: true, elsewhere: true, intent }), true, false)).toEqual({ intent })
    expect(choose(c({ refer: true }), true, false, 'stop')).not.toHaveProperty('fixed')
    expect(choose(c({ refer: true }), true, true)).toBeNull()
  })
  it('takes the diabetes question for the physio, and not a health programme on the television', () => {
    expect(meantFor({ to_app: 0.8, physio: 0.55, health: 0.93 }, 'question').refer).toBe(true)
    expect(meantFor({ to_app: 0.8, physio: 0.29, health: 0.73 }, 'other').refer).toBe(true)
    expect(meantFor({ to_app: 0.05, physio: 0.2, health: 0.9 }, 'other').refer).toBe(false)
    // "How many sets are there?" is read from the sheet.
    expect(meantFor({ to_app: 0.8, physio: 0.6, health: 0.1 }, 'question', 'left').refer).toBe(false)
    expect(meantFor({ to_app: 0.8, physio: 0.6, health: 0.7 }, 'question', 'left').refer).toBe(true)
    expect(meantFor({ to_app: 0.8, physio: 0.2, health: 0.1, elsewhere: 0.95 }, 'question')).toMatchObject({ refer: false, elsewhere: true })
    expect(meantFor({ to_app: 0.2, physio: 0, health: 0, elsewhere: 0.97 }, 'other').elsewhere).toBeUndefined()
  })
  it('"may I do this?" is for the physio, even if it sounds like a wish to skip', () => {
    expect(meantFor({ to_app: 0.8, physio: 0.2, health: 0.1, allowed: 0.9 }, 'question', 'side')).toMatchObject({ refer: true, allowed: true })
    expect(meantFor({ to_app: 0.8, physio: 0.2, health: 0.1, allowed: 0.35 }, 'question').refer).toBe(false)
    expect(meantFor({ to_app: 0.1, physio: 0, health: 0, allowed: 0.9 }, 'question').refer).toBe(false)
    const may = { refer: true, allowed: true }
    for (const chat of [true, false]) for (const intent of ['question', 'other', 'skip', 'next', 'resume'] as const) expect(choose(c({ ...may, intent }), chat, false)).toEqual({ fixed: 'ask_physio' })
    for (const intent of ['possible_pain', 'pain_or_problem', 'severe_symptom', 'stop', 'pause', 'go_to'] as const) expect(choose(c({ ...may, intent }), true, false)).toEqual({ intent })
    expect(choose(c({ ...may, intent: 'skip' }), true, true)).toBeNull()
  })
  it('halts, tells them to ask the physio, and puts it in the report', () => {
    const p = plan(); p.exercises[0]!.rest_seconds = 30
    const moving = run(start(), go), resting = whole(ready(run(createSession(p), { type: 'START' }, sees)))
    for (const s of [run(moving, physio), run(resting, physio)]) {
      expect(s).toMatchObject({ phase: 'paused', line: { kind: 'ask_physio' } })
      expect(says(s)).toBe('That is a question for your physio. I have noted it for them. Say start to go on.')
      expect(summarise(s)[0]!.unanswered).toEqual([null])
    }
    const waiting = start()
    expect(run(waiting, physio).phase).toBe('ready')
  })
  it('anything else gets one sentence, twice at most, and the exercise goes on', () => {
    let s = run(start(), go, rep)
    s = run(s, off)
    expect(s).toMatchObject({ phase: 'exercising', seen: 1, line: { kind: 'off_topic' } })
    expect(summarise(s)[0]!.unanswered).toEqual([])
    s = run(s, rep, off)
    expect(run(s, off)).toBe(s)
  })
  it('neither is said over the pain question, or after a pain stop', () => {
    for (const intent of ['possible_pain', 'pain_or_problem', 'severe_symptom', 'stop'] as const) { const s = run(start(), go, say(intent)); expect(run(s, physio)).toBe(s); expect(run(s, off)).toBe(s) }
  })
  it('during the greeting it is answered, and then the exercise is explained', () => {
    for (const ev of [physio, off]) { const s = run(createSession(plan()), { type: 'START', greet: true }, ev); expect(s.phase).toBe('instructing'); expect(spoken(s).line?.kind).toBe('instruction') }
  })
})
