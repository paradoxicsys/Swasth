import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createSession, highlight, reduce, summarise, type Line, type Session, type SessionEvent } from '../src/shared/engine.ts'
import { languageOf } from '../src/shared/language.ts'
import { fixedPrompts, render } from '../src/shared/lines.ts'
import { confirmPlan, editField } from '../src/shared/plan.ts'
import { VoiceRouter } from '../src/shared/router.ts'
import { isSafetyIntent, matchKeyword } from '../src/shared/safety.ts'
import { samplePlan } from '../src/shared/sample.ts'
import type { Lang } from '../src/shared/types.ts'
import { sound } from '../src/shared/warning.ts'

/** As if the sheet itself had this warning. */
const ex = (warning: string | null) => ({ ...samplePlan().exercises[0]!, precautions_text: warning })
const session = (warning: string | null) => {
  const p = samplePlan()
  p.exercises[0] = ex(warning)
  return reduce(createSession(confirmPlan(p, 1)), { type: 'START' }, 0)
}
const run = (s: Session, ...evs: SessionEvent[]) => evs.reduce((x, e) => reduce(x, e, 0), s)
const done = (s: Session) => reduce(s, { type: 'SPEECH_DONE', seq: s.seq }, 0)
const say = (text: string): SessionEvent => ({ type: 'INTENT', via: 'voice', ...matchKeyword(text)! })
const toWarning = (w: string) => done(session(w))

/** Plays a transcript as the speech service sends it, half-finished words included. Returns everything the app did. */
function listen(warning: string, text: string, { someone = false, lang = 'hi-IN' as Lang, before = '', finish = true } = {}) {
  const s = toWarning(warning), r = new VoiceRouter(), did: string[] = []
  const prompt = render(s.line!, s.exercises[0]!, lang)
  for (let n = 1; n <= text.length + (finish ? 1 : 0); n++) {
    const out = r.route({ type: n > text.length ? 'final' : 'partial', text: text.slice(0, n), utterance: 1 }, prompt, s, someone, before || null)
    if (out && !('handled' in out)) did.push('event' in out ? (out.event.type === 'INTENT' ? out.event.intent : out.event.type) : 'pain' in out ? `pain:${out.answer}` : 'reply' in out ? `reply:${out.answer}` : `ask:${out.classify}`)
  }
  return did
}

const SHEETS = ['Stop if pain increases', 'Stop the exercise and inform the physiotherapist if pain increases', 'Stop if sharp pain', 'Dard badhe to exercise band karke physio ko batayein', 'दर्द बढ़े तो रुको और फ़िज़ियो को बताओ', 'Do not continue if you feel dizzy or have chest pain']

describe('the app reading a warning aloud', () => {
  it('uses the warnings on our sample sheets', () => {
    for (const [f, w] of [['a-knee', SHEETS[1]], ['b-shoulder-handwritten', SHEETS[2]], ['c-back-hinglish', SHEETS[3]]] as const)
      expect(readFileSync(`samples/sheet-${f}.expected.json`, 'utf8')).toContain(w!)
  })
  it.each(SHEETS)('does nothing when it hears itself: %s', (w) => {
    for (const lang of ['hi-IN', 'en-IN'] as Lang[]) {
      const own = render(toWarning(w).line!, ex(w), lang)
      expect(listen(w, own, { lang })).toEqual([])
      expect(listen(w, own, { lang, someone: true })).toEqual([])
      // The instruction before it, run together with it.
      const before = render({ kind: 'instruction', more: true }, ex(w), lang)
      expect(listen(w, `${before} ${own}`, { lang, before })).toEqual([])
    }
  })
  it.each([
    [SHEETS[3]!, 'आपकी शीट पर चेतावनी है दर्द बढ़े तो एक्सरसाइज बंद करके फिजियो को बताएं तैयार होने पर बोलिए शुरू'],
    [SHEETS[3]!, 'दर्द बढ़े तो एक्सरसाइज बंद करके फिजियो को बताएं'],
    [SHEETS[0]!, 'आपकी शीट पर चेतावनी है स्टॉप इफ पेन इनक्रीसेस तैयार होने पर बोलिए शुरू'],
    [SHEETS[2]!, 'आपकी शीट पर चेतावनी है स्टॉप इफ शार्प पेन'],
    [SHEETS[1]!, 'आपकी शीट पर चेतावनी है stop the exercises and in form the physio therapist if pain increase'],
  ])('knows itself when written another way: %s / %s', (w, heard) => {
    // Odd scraps may still go to Prism, which can then report pain but give no command.
    expect(listen(w, heard).filter((d) => !d.startsWith('ask:'))).toEqual([])
  })
  it('pauses when the speech service cuts the warning in two, and never calls the rest of it pain', () => {
    // The first half is a real Saaras transcript, 27 Dec 2026. Nobody had spoken.
    const s = toWarning(SHEETS[1]!)
    const play = (someone: boolean, ...finals: string[]) => {
      const r = new VoiceRouter(), prompt = render(s.line!, s.exercises[0]!, /sheet/.test(finals[0]!) ? 'en-IN' : 'hi-IN')
      return finals.map((text, utterance) => { const out = r.route({ type: 'final', text, utterance }, prompt, s, someone); return out && 'event' in out && out.event.type === 'INTENT' ? out.event.intent : null })
    }
    // A user's "stop" on top of ours gives the same words, so this has to pause.
    expect(play(false, 'शीट पर चेतावनी है, स्टॉप।', 'the exercise and inform the physiotherapist if pain increases')).toEqual(['pause', null])
    expect(play(false, 'Your sheet has a warning. Stop the.', 'Physiotherapist if pain increase')).toEqual(['pause', null])
    expect(play(false, 'शीट पर चेतावनी है, स्टॉप।', 'दर्द हो रहा है')).toEqual(['pause', 'pain_or_problem'])
    expect(play(false, 'शीट पर चेतावनी है, स्टॉप।', 'stop')).toEqual(['pause', 'pause'])
    expect(play(true, 'शीट पर चेतावनी है, स्टॉप।')).toEqual(['pause'])
    expect(play(false, 'की शीट पर चेतावनी है। स्टॉप, रुको।')).toEqual(['pause'])
    expect(play(false, 'Your sheet has a warning. Stop if. Stop.')).toEqual(['pause'])
  })
  it('is not fooled by a word that is still arriving', () => {
    // Real Saaras partial, 27 Dec 2026. Nobody had spoken.
    expect(listen(SHEETS[0]!, 'पाँच सेकंड होल्ड कीजिए दो सेट आपकी शीट पर चेतावनी है स्टॉप इ', { before: render({ kind: 'instruction', more: true }, ex(SHEETS[0]!), 'hi-IN'), finish: false })).toEqual([])
  })
  it('does not send one misheard word of its own to Prism', () => {
    // Real Saaras transcript, 27 Dec 2026: our "शीट" came back as "पीठ", and Prism took that for back pain.
    const heard = 'पीठ पर चेतावनी है। दर्द बढ़े तो एक्सरसाइज बांध करके फिजियो को बताएं। तैयार होने पर बोलिए, शुरू।'
    expect(listen(SHEETS[3]!, heard)).toEqual([])
    expect(listen(SHEETS[3]!, heard, { someone: true })).toEqual(['ask:पीठ'])
    expect(listen(SHEETS[3]!, `${heard} पीठ अजीब लग रही है`)).toEqual(['ask:पीठ पीठ अजीब लग रही है'])
    expect(listen(SHEETS[3]!, `${heard} दर्द`).some((d) => /pain/.test(d))).toBe(true)
  })
  it('knows itself when it repeats a few words after going quiet', () => {
    expect(listen(SHEETS[1]!, 'आपकी शीट पर चेतावनी है Stop the exercise and inform the physiotherapist inform the physiotherapist if pain increases')).toEqual([])
  })
})

describe('the user speaking over a warning', () => {
  const HALTS = ['pause', 'stop', 'possible_pain', 'pain_or_problem', 'severe_symptom']
  const said: [string, string[]][] = [
    ['stop', ['pause', 'stop']], ['ruko', ['pause']], ['रुको', ['pause']], ['बंद करो', ['stop', 'pause']], ['end session', ['stop']],
    ['it hurts', ['pain_or_problem', 'possible_pain']], ['दर्द हो रहा है', ['pain_or_problem']], ['dard ho raha hai', ['pain_or_problem']], ['my knee is hurting', ['pain_or_problem']],
    ['chest pain', ['severe_symptom', 'possible_pain']], ['सीने में दर्द है', ['severe_symptom']],
  ]
  for (const w of SHEETS) for (const [words, expected] of said) it(`"${words}" halts during "${w}"`, () => {
    const own = render(toWarning(w).line!, ex(w), 'hi-IN')
    const middle = own.split(' ')
    middle.splice(9, 0, words)
    for (const someone of [false, true]) for (const text of [words, `${own} ${words}`, `${words} ${own}`, middle.join(' ')]) {
      const did = listen(w, text, { someone })
      expect(did.some((d) => HALTS.includes(d)), `${someone} ${text} -> ${did}`).toBe(true)
      if (text === words) expect(expected, `${did}`).toContain(did.at(-1))
    }
  })
  it('believes a few words that the warning also has', () => {
    expect(listen('Pain in knee: stop at once', 'pain in knee')).toEqual(['possible_pain'])
    expect(listen('Stop if you have pain in the knee', 'pain in the knee').at(-1)).toMatch(/pain/)
    expect(listen('Stop if pain increases', 'stop')).toEqual(['pause'])
    expect(listen('Stop if pain increases', 'stop please').at(-1)).toBe('pause')
  })
  it('halts on the first word when somebody else was heard', () => {
    const s = toWarning(SHEETS[0]!)
    const out = new VoiceRouter().route({ type: 'partial', text: 'Stop', utterance: 1 }, render(s.line!, s.exercises[0]!, 'en-IN'), s, true)
    expect(out).toMatchObject({ event: { intent: 'pause' } })
  })
  it('starts on "shuru" once the warning is over', () => {
    const own = render(toWarning(SHEETS[0]!).line!, ex(SHEETS[0]!), 'hi-IN')
    expect(listen(SHEETS[0]!, `${own} शुरू`)).toEqual(['resume'])
  })
})

describe('when the warning is spoken', () => {
  it('comes after the instruction, once', () => {
    let s = session('Stop if pain increases')
    expect(render(s.line!, s.exercises[0]!, 'en-IN')).not.toContain('Say start')
    s = done(s)
    expect(s).toMatchObject({ phase: 'instructing', line: { kind: 'warning' } })
    expect(render(s.line!, s.exercises[0]!, 'en-IN')).toBe('Your sheet has a warning. Stop if pain increases. Say start when you are ready.')
    s = done(s)
    expect(s.phase).toBe('ready')
    s = run(s, say('repeat'))
    expect(render(s.line!, s.exercises[0]!, 'en-IN')).toContain('Say start')
    expect(done(s).phase).toBe('ready')
  })
  it('is not skipped by an early start, but a second start is obeyed', () => {
    const s = run(session('Stop if pain increases'), say('shuru'))
    expect(s).toMatchObject({ phase: 'instructing', line: { kind: 'warning', go: true } })
    expect(done(s)).toMatchObject({ phase: 'exercising', warned: ['ex1'] })
    expect(run(s, say('shuru')).phase).toBe('exercising')
  })
  it('is read again if it was cut short', () => {
    const s = run(toWarning('Stop if pain increases'), say('ruko'), say('shuru'))
    expect(s.line).toEqual({ kind: 'instruction', more: true })
    expect(done(s).line).toEqual({ kind: 'warning' })
  })
  it('is left out when the sheet has none', () => {
    const s = session(null)
    expect(s.line).toEqual({ kind: 'instruction' })
    expect(done(s).phase).toBe('ready')
    expect(run(s, say('shuru')).phase).toBe('exercising')
  })
  it('says "your plan" for words the user typed', () => {
    const e = editField(ex(null), 'precautions_text', 'Stop if sharp pain')
    expect(render({ kind: 'warning', go: true }, e, 'en-IN')).toBe('Your plan has a warning. Stop if sharp pain.')
  })
})

describe('what is next, and why did you stop', () => {
  const ready = (w: string | null = null) => { let s = session(w); while (s.phase === 'instructing') s = done(s); return s }
  const text = (s: Session) => render(s.line!, s.exercises[s.index]!, 'en-IN')
  it.each(['What is next?', "what's next", 'which exercise is next', 'aage kya hai?', 'आगे क्या है?', 'अगला क्या है', 'agla exercise kya hai', 'अब आगे क्या करना है'])('%s', (q) => {
    if (q === 'agla exercise kya hai') return expect(matchKeyword(q)?.intent).toBe('next') // read as a whole by Prism
    const s = run(ready(), say('shuru'), say(q))
    expect(s).toMatchObject({ index: 0, phase: 'paused', line: { kind: 'upcoming', next: s.exercises[1]! } })
    expect(run(s, say('shuru'))).toMatchObject({ index: 0, phase: 'exercising' })
  })
  it('says when it is the last one', () => {
    let s = ready()
    while (s.index < s.exercises.length - 1) s = run(s, { type: 'INTENT', intent: 'skip', via: 'touch' })
    expect(text(run(s, say('what is next')))).toBe('This is the last exercise. Say start to go on.')
  })
  it('still skips on a plain "next"', () => {
    for (const t of ['next', 'agla', 'आगे', 'next exercise']) expect(matchKeyword(t)?.intent).toBe('next')
  })
  const WHY = ['Why did you stop?', 'why have you stopped', 'क्यों रुके?', 'kyun ruke', 'आप क्यों रुक गए', 'aap kyun ruke']
  it.each(WHY)('%s', (q) => expect(matchKeyword(q)).toMatchObject({ intent: 'question' }))
  it('gives the reason that is true', () => {
    const go = run(ready(), say('shuru')), q = say('why did you stop')
    const reason = (s: Session) => (run(s, q).line as Extract<Line, { kind: 'why' }>).reason
    expect(reason(run(go, say('ruko')))).toBe('heard')
    expect(reason(run(go, { type: 'INTENT', intent: 'pause', via: 'touch' }))).toBe('button')
    expect(reason(run(go, { type: 'INTENT', intent: 'pause', via: 'app' }))).toBe('phone')
    expect(reason(run(go, { type: 'INTENT', intent: 'possible_pain', via: 'model' }, { type: 'PAIN_ANSWER', pain: false, via: 'voice' }))).toBe('check')
    expect(reason(run(go, say('which leg')))).toBe('question')
    expect(reason(run(go, { type: 'INTENT', intent: 'completed', via: 'voice' }))).toBe('rest')
    expect(reason(ready())).toBe('ready')
    expect(reason(go)).toBe('going')
    // Asking again does not change the answer, and a later pause has its own.
    expect(reason(run(go, say('ruko'), q))).toBe('heard')
    expect(reason(run(go, say('ruko'), say('shuru'), { type: 'INTENT', intent: 'pause', via: 'touch' }))).toBe('button')
  })
  it('after a pain stop it explains, and nothing starts again', () => {
    const s = run(ready(), say('shuru'), say('dard ho raha hai'), { type: 'ANSWER', to: 'feel', answer: 'no', via: 'voice' }, say('why did you stop'))
    expect(s).toMatchObject({ phase: 'pain_stopped', line: { kind: 'pain', why: true } })
    expect(text(s)).toMatch(/^You told me about pain or a problem\. We have stopped\./)
    const severe = run(ready(), say('chest pain'), say('kyun ruke'))
    expect(severe).toMatchObject({ phase: 'pain_stopped', line: { kind: 'severe' } })
    expect(text(severe)).toContain('112')
  })
  it('does not answer before the pain question is settled', () => {
    expect(run(ready(), say('shuru'), { type: 'INTENT', intent: 'possible_pain', via: 'model' }, say('why did you stop')).line).toEqual({ kind: 'ask_pain' })
  })
  it('real pain or stop in the same breath still wins', () => {
    expect(matchKeyword('why did you stop, my knee hurts')?.intent).toBe('pain_or_problem')
    expect(matchKeyword('क्यों रुके, दर्द हो रहा है')?.intent).toBe('pain_or_problem')
    expect(matchKeyword('what is next, no stop')?.intent).toBe('pause')
    for (const t of ['stop', 'please stop', 'ruko', 'stop now']) expect(matchKeyword(t)?.intent).toBe('pause')
  })
  it('its answers cannot trip the safety words by echo', () => {
    const lines: Line[] = [{ kind: 'upcoming', next: samplePlan().exercises[1]! }, { kind: 'upcoming', next: null }, ...(['heard', 'button', 'phone', 'check', 'question', 'rest', 'ready', 'going'] as const).map((reason) => ({ kind: 'why' as const, reason }))]
    for (const lang of ['hi-IN', 'en-IN', 'kn-IN'] as Lang[]) for (const l of lines) {
      const t = render(l, ex(null), lang), hit = matchKeyword(t)
      expect(hit && isSafetyIntent(hit.intent) ? t : null).toBeNull()
      if (l.kind === 'why') expect(fixedPrompts(lang)).toContain(t)
    }
  })
})

describe('the highlight', () => {
  const finish = (s: Session, n: number) => { while (s.index < n && s.phase !== 'completed') s = run(s, { type: 'INTENT', intent: s.phase === 'exercising' || s.phase === 'holding' ? 'completed' : 'resume', via: 'touch' }); return s }
  it('says what was finished', () => {
    expect(highlight(summarise(finish(session(null), 1)))).toEqual({ kind: 'sets', n: 2, name: 'Seated knee extension' })
    expect(highlight(summarise(finish(session(null), 9)))).toEqual({ kind: 'all', n: 3 })
  })
  it('stays quiet after pain, or when nothing was finished', () => {
    expect(highlight(summarise(session(null)))).toBeNull()
    expect(highlight(summarise(run(finish(session(null), 1), { type: 'INTENT', intent: 'pain_or_problem', via: 'touch' })))).toBeNull()
    // Pain in an exercise that was finished on a second try still counts.
    const again = finish(session(null), 1)
    expect(highlight(summarise(run(again, { type: 'INTENT', intent: 'severe_symptom', via: 'voice' })))).toBeNull()
  })
})

it('hears the same word in either script', () => {
  for (const [a, b] of [['dard', 'दर्द'], ['stop', 'स्टॉप'], ['pain', 'पेन'], ['physio', 'फिजियो'], ['exercise', 'एक्सरसाइज'], ['increases', 'इनक्रीसेस']] as const) expect(sound(a)).toBe(sound(b))
  expect(sound('hurts')).not.toBe(sound('stop'))
})

describe('a warning, when the reply follows the language the user speaks', () => {
  const HINDI = 'दर्द बढ़े तो रुको और फ़िज़ियो को बताओ'
  const OWN = 'Aapki sheet par chetavani hai. Dard badhe to ruko aur physio ko batao. Taiyaar hone par boliye, shuru.'
  const over = (w: string, text: string, lang: Lang, someone = false) => {
    const s = toWarning(w)
    return new VoiceRouter().route({ type: 'final', text, utterance: 1 }, render(s.line!, s.exercises[0]!, lang), s, someone)
  }
  it('knows its own Hindi warning written in English letters', () => {
    for (const someone of [false, true]) expect(listen(HINDI, OWN, { someone }).filter((d) => !d.startsWith('ask:')), `${someone}`).toEqual([])
    expect(listen(SHEETS[3]!, 'Aapki sheet par chetavani hai. Dard badhe to exercise band karke physio ko batayein. Taiyaar hone par boliye, shuru.').filter((d) => !d.startsWith('ask:'))).toEqual([])
  })
  it.each([['ruko', /pause/], ['dard ho raha hai', /pain/], ['it hurts', /pain/], ['chest pain', /severe|pain/], ['end session', /stop|pause/]])('still halts on "%s" over it', (words, what) => {
    for (const someone of [false, true]) for (const text of [words, `${OWN} ${words}`, `${words} ${OWN}`]) expect(listen(HINDI, text, { someone }).some((d) => what.test(d)), `${someone} ${text}`).toBe(true)
  })
  it('never takes the language from its own warning', () => {
    for (const [w, text, lang] of [[HINDI, OWN, 'hi-IN'], [SHEETS[0]!, 'Your sheet has a warning. Stop.', 'en-IN'], [SHEETS[1]!, 'शीट पर चेतावनी है, स्टॉप।', 'hi-IN'], [SHEETS[3]!, 'Your sheet has a warning. दर्द बढ़े तो एक्सरसाइज बंद करके', 'en-IN']] as const) {
      const out = over(w, text, lang)
      expect(out && 'by' in out && out.by, text).toBeFalsy()
    }
  })
  it('takes it from a user who speaks over the warning', () => {
    expect(over(SHEETS[0]!, `${render(toWarning(SHEETS[0]!).line!, ex(SHEETS[0]!), 'en-IN')} mujhe dard ho raha hai`, 'en-IN', true)).toMatchObject({ event: { intent: 'pain_or_problem' }, by: expect.stringContaining('dard ho raha hai') })
    const out = over(HINDI, 'My knee is hurting', 'hi-IN', true)
    expect(out).toMatchObject({ event: { intent: 'pain_or_problem' } })
    expect(languageOf((out as { by: string }).by)).toBe('en-IN')
  })
})
