import { expect, it } from 'vitest'
import { createSession, reduce, type Session, type SessionEvent } from '../src/shared/engine.ts'
import { render } from '../src/shared/lines.ts'
import { confirmPlan } from '../src/shared/plan.ts'
import { workoutPlan } from '../src/shared/sample.ts'
import { forTheRoom, settle } from '../src/shared/safety.ts'
import { inTurn } from '../src/server/queue.ts'
import { SarvamError } from '../src/server/sarvam.ts'

const go = (s: Session, ...evs: SessionEvent[]) => evs.reduce((x, e) => reduce(x, e, 0), s)
/** Squats, 8 times, with the camera counting. */
const squats = () => go(createSession(confirmPlan(workoutPlan(), 1)), { type: 'START' }, { type: 'CAMERA_FOLLOWS', on: true }, { type: 'INTENT', intent: 'resume', via: 'touch' }, { type: 'INTENT', intent: 'resume', via: 'touch' })

it('a repetition is counted, and does not cut a sentence off', () => {
  const s = squats()
  expect(s.line).toEqual({ kind: 'do_reps', watched: true })
  const quiet = go(s, { type: 'CAMERA_REP', quiet: true })
  expect([quiet.seen, quiet.seq]).toEqual([1, s.seq])
  expect(go(quiet, { type: 'CAMERA_REP' }).line).toEqual({ kind: 'tally', n: 2 })
})
it('the last repetition ends the set, whatever is being said', () => {
  const s = go(squats(), ...Array.from({ length: 8 }, () => ({ type: 'CAMERA_REP', quiet: true }) as const))
  expect(s.phase).toBe('resting')
})
it('does not say "I count when I see you move" to somebody it cannot see', () => {
  const s = squats(), wait = (unseen: boolean) => go(s, ...Array.from({ length: 40 }, () => ({ type: 'TICK', ms: 1000, unseen }) as const))
  expect(wait(false).line?.kind).toBe('waiting')
  expect(wait(true).seq).toBe(s.seq)
})
it('when the camera gives up in the middle of a set, says how many are left and how to finish', () => {
  const says = (s: Session) => render(s.line!, s.exercises[0]!, 'en-IN')
  expect(says(go(squats(), { type: 'CAMERA_FOLLOWS', on: false }))).toBe('8 times, at your own speed. Say done when you finish.')
  const some = go(squats(), { type: 'CAMERA_REP' }, { type: 'CAMERA_REP' }, { type: 'CAMERA_REP' }, { type: 'CAMERA_FOLLOWS', on: false })
  expect(says(some)).toBe('5 times, at your own speed. Say done when you finish.')
  expect(go(some, { type: 'INTENT', intent: 'completed', via: 'voice' }).phase).toBe('resting')
})
it('a command word said to somebody else moves nothing, and one that halts still halts', () => {
  expect(forTheRoom({ intent: 0.9, to_app: 0.03 }, 'next')).toBe(true)
  expect(forTheRoom({ intent: 0.9, to_app: 0.5 }, 'next')).toBe(false)
  // "Will open to traffic next month": not sure what it means, but sure that it was not for us.
  expect(forTheRoom({ intent: 0.49, to_app: 0.03 }, 'other')).toBe(true)
  expect(settle('other', false, 'next', true)).toBeNull()
  for (const halt of ['stop', 'pause', 'later', 'pain_or_problem', 'severe_symptom', 'possible_pain'] as const) {
    expect(forTheRoom({ intent: 0.9, to_app: 0.01 }, halt)).toBe(false)
    expect(settle(halt, false, 'next', true)).toBe(halt)
  }
  expect(settle('next', false, 'next', true)).toBeNull()
  expect(settle('next', false, 'stop', true)).toBe('pause')
  expect(settle('next', false, 'next')).toBe('next')
})
it('asks the voice service for a few at a time, the one that is waited for first, and again after a refusal', async () => {
  let open = 0, most = 0, refusals = 1
  const order: string[] = []
  const job = (name: string) => async () => {
    if (name === 'refused' && refusals-- > 0) throw new SarvamError('Text to speech', 429)
    order.push(name); most = Math.max(most, ++open); await new Promise((r) => setTimeout(r, 5)); open--; return name
  }
  const all = [...Array.from({ length: 9 }, (_, i) => inTurn(job(`ahead ${i}`), true)), inTurn(job('now'))]
  await Promise.all(all)
  expect(most).toBe(4)
  expect(order.indexOf('now')).toBe(4)
  expect(await inTurn(job('refused'))).toBe('refused')
  await expect(inTurn(async () => { throw new SarvamError('Text to speech', 402) })).rejects.toThrow()
})
