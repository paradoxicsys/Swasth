import { describe, expect, it } from 'vitest'
import { createSession, MOVE_MS, reduce, summarise, type Session, type SessionEvent } from '../src/shared/engine.ts'
import { render } from '../src/shared/lines.ts'
import { confirmPlan, editField } from '../src/shared/plan.ts'
import { isSafetyIntent, matchKeyword } from '../src/shared/safety.ts'
import { samplePlan } from '../src/shared/sample.ts'
import { sheetParts } from '../src/shared/sheet.ts'
import type { Exercise, Lang } from '../src/shared/types.ts'

const begin = (change = (e: Exercise) => e) => {
  const p = samplePlan()
  p.exercises[0] = change(p.exercises[0]!)
  // The instruction, then the sheet's warning, have been read out.
  let s = reduce(createSession(confirmPlan(p, 1)), { type: 'START' }, 0)
  while (s.phase === 'instructing') s = reduce(s, { type: 'SPEECH_DONE', seq: s.seq }, 0)
  return s
}
const run = (s: Session, ...evs: SessionEvent[]) => evs.reduce((x, e) => reduce(x, e, 0), s)
const say = (text: string): SessionEvent => ({ type: 'INTENT', via: 'voice', ...matchKeyword(text)! })
const tick = (ms: number): SessionEvent => ({ type: 'TICK', ms })
const lit = (s: Session) => sheetParts(s.exercises[s.index]!, s.line).filter((p) => p.lit).map((p) => p.text.trim())

describe('questions the sheet can answer', () => {
  it.each(['kaunsa pair?', 'कौन सा पैर', 'which leg'])('%s', (q) => {
    const s = run(begin(), say('shuru'), say(q))
    expect(s).toMatchObject({ phase: 'paused', line: { kind: 'side' } })
    expect(render(s.line!, s.exercises[0]!, 'hi-IN')).toContain('दाईं')
    expect(lit(s)).toEqual(['Seated knee extension - RIGHT leg.'.split(' - ')[1]])
    expect(summarise(s)[0]!.unanswered).toEqual([])
  })

  it('counts what is left, including the repetition that will start again', () => {
    let s = run(begin(), say('shuru'))
    // Without a camera the app says first that they should follow its count.
    s = run(s, { type: 'SPEECH_DONE', seq: s.seq }, tick(MOVE_MS), tick(5000), tick(MOVE_MS), tick(MOVE_MS), say('kitne bache'))
    expect(s.line).toEqual({ kind: 'left', unit: 'reps', n: 9, set: 1 })
    s = run(s, say('shuru'))
    expect(s).toMatchObject({ phase: 'exercising', rep: 2 })
  })

  it('does not claim a count when the user sets the pace', () => {
    const s = run(begin((e) => editField(e, 'hold_seconds', null)), say('shuru'), say('कितने बचे'))
    expect(s.line).toMatchObject({ unit: 'sheet_reps', n: 10 })
  })

  it('gives exercise time, never rest time', () => {
    const timed = (e: Exercise) => editField(editField(editField(e, 'repetitions', null), 'hold_seconds', null), 'duration_seconds', 40)
    const s = run(begin(timed), say('shuru'), tick(10_000))
    expect(run(s, say('kitna bacha')).line).toMatchObject({ unit: 'seconds', n: 30 })
    const resting = run(s, tick(30_000), tick(5000))
    expect(resting.phase).toBe('resting')
    const asked = run(resting, say('kitna bacha'))
    expect(asked.line).toMatchObject({ unit: 'seconds', n: 40, set: 2 })
    expect(run(asked, say('shuru'))).toMatchObject({ phase: 'resting', remaining_ms: 25_000 })
  })

  it('says so when the sheet does not, and keeps the question for the physio', () => {
    const s = run(begin((e) => editField(e, 'side', null)), say('shuru'), say('kaunsa pair'))
    expect(s.line).toEqual({ kind: 'not_on_sheet', topic: 'side' })
    expect(summarise(s)[0]!.unanswered).toEqual(['side'])
  })

  it('pain in the same breath still wins', () => {
    expect(matchKeyword('kaunsa pair, dard ho raha hai')!.intent).toBe('pain_or_problem')
    expect(matchKeyword('दुखने लगा')!.intent).toBe('pain_or_problem')
    expect(matchKeyword('ghutna dukh gaya')!.intent).toBe('pain_or_problem')
    const s = run(begin(), say('shuru'), say('dard ho raha hai'), say('kitne bache'))
    expect(s).toMatchObject({ phase: 'paused', ask: 'feel' })
  })

  it('leaves other questions to the classifier', () => {
    expect(matchKeyword('aur kitne din karna hai')).toBeNull()
    expect(matchKeyword('kaunsa exercise hai')).toBeNull()
  })

  it('answers cannot trip the safety words by echo', () => {
    for (const lang of ['hi-IN', 'en-IN', 'kn-IN'] as Lang[]) for (const side of ['left', 'right', 'both'] as const) for (const unit of ['reps', 'seconds', 'sheet_reps'] as const) {
      const e = editField(samplePlan().exercises[0]!, 'side', side)
      for (const t of [render({ kind: 'side' }, e, lang), render({ kind: 'left', unit, n: 9, set: 1 }, e, lang)]) {
        const hit = matchKeyword(t)
        expect(hit && isSafetyIntent(hit.intent) ? t : null).toBeNull()
      }
    }
  })
})

describe('the lit part of the sheet', () => {
  const e = samplePlan().exercises[0]!
  const words = (kind: 'hold' | 'rest_timed' | 'do_reps' | 'paused') => sheetParts(e, { kind }).filter((p) => p.lit).map((p) => p.text.trim())
  it('matches what is being said', () => {
    expect(words('hold')).toEqual(['Hold 5 sec.'])
    expect(words('rest_timed')).toEqual(['Rest 30 sec between sets.'])
    expect(words('do_reps')).toEqual(['10 reps x 2 sets.'])
    expect(words('paused')).toEqual([])
  })
  it('never changes the sheet’s words', () => {
    for (const source_text of [e.source_text!, 'SLR (L) 10x3, hold 5s\nrest 5 sec', 'no full stop', 'दायां पैर। 10 बार।'])
      expect(sheetParts({ ...e, source_text }, { kind: 'instruction' }).map((p) => p.text).join('')).toBe(source_text)
  })
  it('does not confuse a rest with a hold of the same length', () => {
    const x = { ...e, rest_seconds: 5, source_text: 'Hold 5 sec. Rest 5 sec.' }
    expect(sheetParts(x, { kind: 'hold' }).filter((p) => p.lit).map((p) => p.text.trim())).toEqual(['Hold 5 sec.'])
  })
})
