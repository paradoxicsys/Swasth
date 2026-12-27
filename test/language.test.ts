import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { createSession, reduce, type Session } from '../src/shared/engine.ts'
import { confirmPlan } from '../src/shared/plan.ts'
import { asHeard, languageOf } from '../src/shared/language.ts'
import { render, urgentPrompts } from '../src/shared/lines.ts'
import { VoiceRouter } from '../src/shared/router.ts'
import { matchKeyword } from '../src/shared/safety.ts'
import { samplePlan } from '../src/shared/sample.ts'

describe('the language of the reply', () => {
  // Written exactly as the speech service returned them on 27 Dec 2026.
  test.each([
    ['Ruko.', 'hi-IN'], ['Shuru.', 'hi-IN'], ['Ho gaya.', 'hi-IN'], ['Dard ho raha hai.', 'hi-IN'], ['Kitne baaki hain?', 'hi-IN'], ['Mujhe chakkar aa raha hai.', 'hi-IN'],
    ['मेरे घुटने में बहुत दर्द हो रहा है।', 'hi-IN'], ['It hurts.', 'en-IN'], ['My knee is hurting a lot.', 'en-IN'], ['How many are left?', 'en-IN'], ['I feel dizzy.', 'en-IN'],
    ['इट हर्ट्स।', 'en-IN'], ['आई फील डिज़ी।', 'en-IN'], ['मनी इज़ हर्टिंग', 'en-IN'], ['माइनी इज़ हर्ट', 'en-IN'], ['मुझे हर्ट हो रहा है', 'hi-IN'], ['चोट आई', 'hi-IN'], ['प्लीज़ स्टॉप नाउ।', 'en-IN'], ['Nillisi.', 'kn-IN'], ['Novu.', 'kn-IN'], ['ನಮಸ್ಕಾರ, ನಾನು ಇಂದು ವ್ಯಾಯಾಮ ಮಾಡಬೇಕು.', 'kn-IN'],
  ])('%s', (text, lang) => expect(languageOf(text)).toBe(lang))
  test.each(['Stop.', 'Next', 'Done.', 'OK', 'Yes', '10', '', 'Hmm', 'स्टॉप।', 'प्लीज़ स्टॉप'])('a word used in every language changes nothing: %s', (text) => expect(languageOf(text)).toBeNull())
  test('mixed speech is Hindi', () => {
    expect(languageOf('Next exercise karo')).toBe('hi-IN')
    expect(languageOf('mujhe pain ho raha hai')).toBe('hi-IN')
  })
  test('no phrase in our list is given the wrong language', () => {
    const rows = readFileSync('samples/voice-commands.tsv', 'utf8').trim().split('\n').slice(1).map((l) => l.split('\t'))
    const wrong = rows.filter(([text, lang]) => { const got = languageOf(text!); return got !== null && got.slice(0, 2) !== lang!.slice(0, 2) })
    expect(rows.length).toBeGreaterThan(60)
    expect(wrong).toEqual([])
    const unsure = rows.filter(([text, lang]) => lang !== 'en' && languageOf(text!) === null).map(([t]) => t)
    expect(unsure).toEqual([])
  })
})

test.each([['इट हर्ट्स।', 'pain_or_problem'], ['आई फील डिज़ी।', 'severe_symptom'], ['शरू।', 'resume'], ['Sharu.', 'resume'], ['Shiru.', 'resume'], ['Ruku.', 'pause']])('heard and understood: %s', (text, intent) => expect(matchKeyword(text)?.intent).toBe(intent))

describe('our own Hindi voice, heard in English letters', () => {
  const exercising = (): Session => ({ ...reduce(createSession(confirmPlan(samplePlan(), 0)), { type: 'START' }, 1), index: 1, phase: 'exercising' })
  const e = samplePlan().exercises[1]!
  const doReps = render({ kind: 'do_reps' }, e, 'hi-IN')
  const final = (text: string) => ({ type: 'final' as const, text, utterance: 1 })
  test('the end of "say ho gaya" does not finish the set', () => {
    for (const text of ['Ho gaya.', 'Boliye, ho gaya.', 'Pura hone par boliye, ho gaya.']) expect(new VoiceRouter().route(final(text), doReps, exercising()), text).toBeNull()
  })
  test('once the prompt is over, the same words finish it, in Hindi', () => {
    expect(new VoiceRouter().route(final('Ho gaya.'), null, exercising())).toMatchObject({ event: { intent: 'completed' }, by: 'ho gaya' })
  })
  test('the pause prompt cannot end the session', () => {
    const paused = { ...exercising(), phase: 'paused' as const }
    const out = new VoiceRouter().route(final('Band karo.'), urgentPrompts('hi-IN').find((p) => p.includes('बंद करो'))!, paused)
    expect(out && 'event' in out && out.event).not.toMatchObject({ intent: 'stop' })
  })
  test('pain said over the prompt still stops, and sets the language', () => {
    expect(new VoiceRouter().route(final('It hurts.'), doReps, exercising())).toMatchObject({ event: { intent: 'pain_or_problem' }, by: 'it hurts' })
    expect(new VoiceRouter().route(final('Dard ho raha hai.'), doReps, exercising())).toMatchObject({ event: { intent: 'pain_or_problem' } })
  })
  test('the whole sentence can correct the language of a reply that has begun', () => {
    const r = new VoiceRouter()
    expect(r.route({ type: 'partial', text: 'प्लीज़ स्टॉप', utterance: 1 }, null, exercising())).toMatchObject({ event: { intent: 'pause' } })
    // The rest of the sentence arrives together with the start of our reply.
    const reply = urgentPrompts('hi-IN').find((p) => p.includes('जारी रखने'))!
    const out = r.route({ type: 'partial', text: 'प्लीज़ स्टॉप नाउ। ठीक है', utterance: 1 }, reply, exercising())
    expect(out).toMatchObject({ handled: true })
    expect(languageOf((out as { by: string }).by)).toBe('en-IN')
    // Our English reply, heard in Hindi letters, must not turn it back.
    expect(r.route({ type: 'partial', text: 'प्लीज़ स्टॉप नाउ। ओके से स्टार्ट टू गो ऑन और एंड सेशन', utterance: 1 }, 'Okay. Say start to go on, or end session to finish.', exercising())).toBeNull()
  })
  test('a clipped word of ours in front does not settle the language', () => {
    const r = new VoiceRouter()
    expect(r.route({ type: 'partial', text: 'होल प्लीज़ स्टॉप', utterance: 1 }, 'होल्ड।', exercising())).toMatchObject({ event: { intent: 'pause' } })
    const out = r.route({ type: 'partial', text: 'होल प्लीज़ स्टॉप नाउ', utterance: 1 }, null, exercising())
    expect(languageOf((out as { by: string }).by)).toBe('en-IN')
  })
  test('our own words never choose the language', () => {
    const out = new VoiceRouter().route(final('Say start to go on.'), 'Okay. Say start to go on, or end session to finish.', exercising())
    expect(out && 'by' in out).toBeFalsy()
  })
  test.each([
    ['ठीक है। जारी रखने', 'Theek hai, jaari rakhne ke liye boliye, shuru. Khatam karne ke liye boliye, band karo.'],
    ['यह सेशन आगे मत', 'Humne exercise rok di hai, aaram kijiye aur yeh session aage mat kijiye. Dobara exercise karne se pehle apne physio ko yeh bataiye.'],
    ['तुरंत डॉक्टरी', 'Humne exercise rok di hai. Abhi turant doctory madad lijiye. 112 par call kijiye ya paas mein kisi se call karne ko kahiye.'],
  ])('a whole prompt, as it was really heard, can pause at most: %s', (part, text) => {
    const prompt = urgentPrompts('hi-IN').find((p) => p.includes(part))!
    const out = new VoiceRouter().route(final(text), prompt, exercising())
    if (out && 'event' in out) expect(out.event).toMatchObject({ intent: 'pause' })
    else if (out && 'classify' in out) expect(out.safetyOnly).toBe(true)
  })
  test('only words heard in English letters are changed', () => {
    expect(asHeard('बोलिए, हो गया।', 'हो गया')).toBe('बोलिए, हो गया।')
    expect(asHeard('बोलिए, हो गया।', 'boliye ho gaya')).toBe('boliye ho gaya')
    expect(asHeard('Say done.', 'done')).toBe('Say done.')
  })
})
