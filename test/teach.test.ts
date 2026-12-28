import { describe, expect, it } from 'vitest'
import { createSession, reduce, type Session, type SessionEvent } from '../src/shared/engine.ts'
import { promptsFor, render } from '../src/shared/lines.ts'
import { MOVE_WORDS, type MoveId } from '../src/shared/moves.ts'
import { confirmPlan } from '../src/shared/plan.ts'
import { samplePlan } from '../src/shared/sample.ts'
import { teaching } from '../src/shared/teach.ts'

const run = (s: Session, ...evs: SessionEvent[]) => evs.reduce((x, e) => reduce(x, e, 0), s)
const spoken = (s: Session) => run(s, { type: 'SPEECH_DONE', seq: s.seq })
const resume: SessionEvent = { type: 'INTENT', intent: 'resume', via: 'touch' }
const begin = (teach: string[], warning: string | null = null) => {
  const p = samplePlan()
  p.exercises[0]!.precautions_text = warning
  return run(createSession(confirmPlan(p, 1), teach), { type: 'START' })
}

describe('teaching the movement before the first repetition', () => {
  it('says the sheet first, then a sentence or two, then waits for the user', () => {
    const s = spoken(begin(['ex1']))
    expect(s.line).toEqual({ kind: 'brief' })
    // The sheet already says how. Without its words, ours say it.
    expect(render(s.line!, s.exercises[0]!, 'en-IN')).toBe('Keep your back upright and your thigh on the seat. Say start when you are ready.')
    expect(render(s.line!, { ...s.exercises[0]!, instruction_text: null, spoken: {} }, 'en-IN')).toBe('Slowly straighten your knee, then lower your foot slowly. Keep your back upright and your thigh on the seat. Say start when you are ready.')
    expect(spoken(s).phase).toBe('ready')
  })
  it('gives all three points to somebody who asks to hear it again', () => {
    let s = run(begin(['ex1']), { type: 'INTENT', intent: 'repeat', via: 'voice' })
    expect(s.line).toEqual({ kind: 'instruction', more: true, full: true })
    for (const line of [{ kind: 'form', n: 0, more: true }, { kind: 'form', n: 1, more: true }, { kind: 'form', n: 2 }]) {
      s = spoken(s)
      expect(s).toMatchObject({ phase: 'instructing' })
      expect(s.line).toEqual(line)
    }
    expect(render(s.line!, s.exercises[0]!, 'en-IN')).toMatch(/Say start when you are ready\.$/)
    expect(spoken(s).phase).toBe('ready')
  })
  it('reads the sheet’s warning last, and an early start still hears it', () => {
    let s = begin(['ex1'], 'Do not lock your knee.')
    s = spoken(s)
    expect(run(s, resume).line).toEqual({ kind: 'warning', go: true })
    expect(s.line).toEqual({ kind: 'brief', more: true })
    s = spoken(s)
    expect(s.line).toEqual({ kind: 'warning' })
  })
  it('may be skipped', () => expect(run(spoken(begin(['ex1'])), resume).phase).toBe('exercising'))
  it('is left out when the user said our figure is not their exercise', () => {
    const s = begin([])
    expect(s.line).toEqual({ kind: 'instruction' })
    expect(spoken(s).phase).toBe('ready')
  })
  it('has every sentence ready before it is needed', () => {
    const ready = promptsFor(begin(['ex1']).exercises[0]!, 'hi-IN', { teach: true })
    for (const first of [begin(['ex1']), run(begin(['ex1']), { type: 'INTENT', intent: 'repeat', via: 'voice' })]) for (let s = first; s.phase === 'instructing'; s = spoken(s)) expect(ready).toContain(render(s.line!, s.exercises[0]!, 'hi-IN', s.teach))
  })
  it.each(Object.keys(MOVE_WORDS) as MoveId[])('%s: gives no amounts, and has Hindi', (id) => {
    for (const lang of ['en-IN', 'hi-IN'] as const) for (const t of teaching(id, lang)) expect(t).not.toMatch(/\d/)
    for (const t of teaching(id, 'hi-IN')) expect(t).not.toMatch(/[A-Za-z]/)
  })
})
