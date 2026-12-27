import { expect, it } from 'vitest'
import { BargeIn } from '../src/shared/bargein.ts'
import { createSession, reduce } from '../src/shared/engine.ts'
import { render } from '../src/shared/lines.ts'
import { confirmPlan } from '../src/shared/plan.ts'
import { VoiceRouter } from '../src/shared/router.ts'
import { samplePlan } from '../src/shared/sample.ts'

// Transcripts seen when the app's own voice and a command reached the microphone together.
const session = reduce(createSession(confirmPlan(samplePlan(), 1)), { type: 'START' }, 0)
const INSTRUCTION = render({ kind: 'instruction' }, session.exercises[0]!, 'hi-IN')
const PAUSED = render({ kind: 'paused' }, session.exercises[0]!, 'hi-IN')
const HEARD_PAUSED = 'ठीक है जारी रखने के लिए बोलिए शुरू खत्म करने के लिए बोलिए बंद करो'

function hear(text: string, speaking: string[], someone = false) {
  const r = new VoiceRouter()
  for (const s of speaking) r.route({ type: 'speech_start', utterance: 1 }, s, session)
  const out = r.route({ type: 'final', text, utterance: 1 }, null, session, someone)
  return out && 'event' in out && out.event.type === 'INTENT' ? out.event.intent : null
}

it('never ends the session on the words of our own paused prompt', () => {
  expect(hear(HEARD_PAUSED, [PAUSED])).toBe('pause')
  expect(hear(HEARD_PAUSED, [INSTRUCTION, PAUSED])).toBe('pause')
  expect(hear(`रुको ${HEARD_PAUSED}`, [INSTRUCTION, PAUSED])).toBe('pause')
})
it('is not fooled when our paused prompt is slightly misheard', () => {
  // Real Saaras transcripts, 26 Dec 2026: it wrote बोली for our बोलिए.
  const heard = 'ठीक है जारी रखने के लिए बोली शुरू खत्म करने के लिए बोली बंद करो'
  expect(hear(heard, [PAUSED])).toBe('pause')
  expect(hear(`सीटेड नी एक्सटेंशन रुको दाहिने ${heard}`, [INSTRUCTION, PAUSED])).toBe('pause')
  expect(hear('बोली बंद करो', [PAUSED])).toBe('pause')
  expect(hear(`${heard} बंद करो`, [PAUSED], true)).toBe('stop')
  expect(hear(`${heard} दर्द हो रहा है`, [PAUSED])).toBe('pain_or_problem')
})
it('does not finish a set on two of our own prompts heard together', () => {
  // Real Saaras transcripts, 26 Dec 2026. Nobody had spoken.
  const e = { ...session.exercises[1]!, name: 'Squats', side: null, repetitions: 8, sets: 2, spoken: { 'hi-IN': 'पैर थोड़े खोलकर खड़े होइए। घुटने मोड़िए, फिर खड़े होइए।' } }
  const ours = [render({ kind: 'instruction' }, e, 'hi-IN'), render({ kind: 'do_reps' }, e, 'hi-IN')]
  const tail = '8 बार 2 सेट। तैयार होने पर बोलिए, शुरू। 8 बार अपनी रफ़्तार से। पूरा होने पर बोलिए, हो गया।'
  expect(hear(tail, ours)).toBeNull()
  expect(hear(`स्क्वॉट्स: पैर थोड़े खोलकर खड़े होइए, घुटने मोड़िए, फिर खड़े होइए। ${tail}`, ours)).toBeNull()
  // The last words can also arrive alone, as a sentence of their own.
  expect(hear('हो गया।', [ours[1]!])).toBeNull()
  expect(hear('हो गया।', [ours[1]!], true)).toBe('completed')
  expect(hear(`${tail} हो गया`, ours)).toBe('completed')
  expect(hear(`${tail} घुटने में दर्द है`, ours)).toBe('pain_or_problem')
})
it('knows the end of one prompt when it runs into the next', () => {
  const e = session.exercises[1]!
  const before = render({ kind: 'do_reps' }, e, 'hi-IN'), next = render({ kind: 'side' }, e, 'hi-IN')
  const said = (text: string, someone = false) => {
    const out = new VoiceRouter().route({ type: 'final', text, utterance: 1 }, next, session, someone, before)
    return out && 'event' in out && out.event.type === 'INTENT' ? out.event.intent : null
  }
  expect(said(`हो गया। ${next}`)).toBeNull()
  expect(said(`हो गया। ${next}`, true)).toBe('completed')
  expect(said(`${next} हो गया`)).toBe('completed')
  expect(said(`दर्द है। ${next}`)).toBe('pain_or_problem')
})
it('still ends the session when the user says so after our prompt', () => {
  expect(hear(`${HEARD_PAUSED} बस करो`, [PAUSED])).toBe('stop')
  expect(hear('बंद करो', [INSTRUCTION])).toBe('stop')
})
it('hears "shuru" when it is joined to the end of our prompt', () => {
  expect(hear('तैयार होने पर बोलिए शुरू शुरू', [INSTRUCTION])).toBe('resume')
  expect(hear('तैयार होने पर बोलिए शुरू', [INSTRUCTION], true)).toBeNull()
})
it('takes a lone "shuru" over our prompt only when somebody else was heard', () => {
  expect(hear('शुरू', [INSTRUCTION])).toBeNull()
  expect(hear('शुरू', [INSTRUCTION], true)).toBe('resume')
})
it('never drops a pain report that is mixed with our prompt', () => {
  expect(hear(`${HEARD_PAUSED} दर्द हो रहा है`, [PAUSED])).toBe('pain_or_problem')
})
it('knows when a voice was not our own', () => {
  const b = new BargeIn()
  for (let i = 0; i < 20; i++) b.frame(800, 1)
  expect(b.someone).toBe(false)
  for (let i = 0; i < 6; i++) b.frame(20, null)
  expect(b.someone).toBe(false)
  b.frame(1500, null)
  expect(b.someone).toBe(false) // a knock, not a word
  b.frame(1500, null); b.frame(1500, null)
  expect(b.someone).toBe(true)
  for (let i = 0; i < 30; i++) b.frame(20, null)
  expect(b.someone).toBe(false)
})
