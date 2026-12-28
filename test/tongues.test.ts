import { beforeAll, describe, expect, it } from 'vitest'
import { broken } from '../scripts/translation-items.ts'
import { wrong } from '../scripts/translation-checks.ts'
import { learnAll } from '../src/server/tongues.ts'
import { byTouch, fixedPrompts, PRACTICE_WORD, promptsFor, render } from '../src/shared/lines.ts'
import { HINDI_NAMES, LIBRARY } from '../src/shared/library.ts'
import { MOVE_WORDS, moveWords, type MoveId } from '../src/shared/moves.ts'
import { isSafetyIntent, matchKeyword } from '../src/shared/safety.ts'
import { samplePlan } from '../src/shared/sample.ts'
import { teaching } from '../src/shared/teach.ts'
import { createSession, reduce, type Session } from '../src/shared/engine.ts'
import { confirmPlan, normalise } from '../src/shared/plan.ts'
import { VoiceRouter } from '../src/shared/router.ts'
import { FAR, tongueOf } from '../src/shared/tongues.ts'
import { stageIn } from '../src/web/stage.ts'
import { dateIn, words } from '../src/web/words.ts'

const e = samplePlan().exercises[0]!
const intent = (t: string) => matchKeyword(t)?.intent

it('stays in English until the words have arrived', () => {
  expect(words('ta-IN')('Close')).toBe('Close')
  expect(render({ kind: 'form', n: 0 }, e, 'ta-IN')).toContain(teaching('knee_extension', 'en-IN')[0])
  expect(stageIn('ta-IN')).toMatchObject({ own: false, t: { pain: 'I have pain' } })
  expect(dateIn(new Date(2026, 11, 28), 'ta-IN', 'day')).toMatch(/December/)
})

describe.each(FAR)('%s', (lang) => {
  beforeAll(learnAll)
  it('has every line of the app, with its numbers, in its own script', () => expect(broken(tongueOf(lang)!, lang)).toEqual([]))
  it('is used on the screens, for the movements and in the teaching', () => {
    const w = words(lang)
    expect(w('Exercise {n} of {m}', { n: 1, m: 3 })).toMatch(/1.*3|3.*1/)
    expect(w('Heel slides needs a name.')).toMatch(/^(?!Heel slides needs a name\.$).*Heel slides/)
    for (const id of Object.keys(MOVE_WORDS) as MoveId[]) { expect(moveWords(id, lang)).toHaveLength(2); for (const t of teaching(id, lang)) expect(t).not.toMatch(/[A-Za-z]|\d/) }
    expect(stageIn(lang).own).toBe(true)
  })
  // ask_pain, pain, severe and paused have to use these words, as in the other languages.
  it('never says a stop or pain word by itself, or the app would halt itself', () => {
    const allowed = new Set((['ask_pain', 'pain', 'severe', 'paused'] as const).map((kind) => render({ kind }, e, lang)).flatMap((t) => [t, byTouch(t)]))
    const said = [...fixedPrompts(lang), ...promptsFor({ ...e, precautions_text: null }, lang, { teach: true }), ...(Object.keys(MOVE_WORDS) as MoveId[]).flatMap((id) => moveWords(id, lang)!), render({ kind: 'upcoming', next: samplePlan().exercises[1]! }, e, lang, samplePlan().exercises.map((x) => x.id)), render({ kind: 'upcoming', next: null }, e, lang)]
    expect(said.filter((t) => !allowed.has(t)).flatMap((t) => { const hit = matchKeyword(t); return hit && isSafetyIntent(hit.intent) ? [`${t} -> ${hit.phrase}`] : [] })).toEqual([])
  })
  it('says the name of an exercise in its own language, before the exercise and when asked what comes next', () => {
    const [knee, slides] = samplePlan().exercises, shown = [knee!.id, slides!.id], said = (x: typeof e, ids = shown) => render({ kind: 'instruction', more: true }, { ...x, instruction_text: null }, lang, ids)
    for (const line of [said(knee!), render({ kind: 'upcoming', next: slides! }, knee!, lang, shown), render({ kind: 'warning' }, { ...knee!, precautions_text: '-' }, lang)]) expect(line).not.toMatch(/[A-Za-z]/)
    // A name we do not know stays as the sheet has it.
    expect(said({ ...knee!, name: 'Towel twist' })).toContain('Towel twist')
  })
  it('keeps the name on the sheet when the user has said no to the picture, or was never asked', () => {
    const [knee, slides] = samplePlan().exercises
    for (const shown of [[], [slides!.id]]) expect(render({ kind: 'instruction' }, knee!, lang, shown)).toMatch(/^Seated knee extension\./)
    expect(render({ kind: 'upcoming', next: slides! }, knee!, lang, [knee!.id])).toContain('Heel slides')
    expect(promptsFor(knee!, lang).filter((t) => t.includes(tongueOf(lang)!.screen['Seated knee extension']!))).toEqual([])
  })
  it('has no exercise name that sounds like a word that halts', () => expect(LIBRARY.map((m) => tongueOf(lang)!.screen[m.name]!).filter((n) => { const hit = matchKeyword(n); return hit && isSafetyIntent(hit.intent) })).toEqual([]))
  it('has buttons that carry a word the app understands', () => {
    const { t } = stageIn(lang)
    expect(intent(t.start)).toBe('resume'); expect(intent(t.pause)).toBe('pause'); expect(intent(t.repeat)).toBe('repeat'); expect(intent(t.done)).toBe('completed'); expect(intent(t.end)).toBe('stop'); expect(intent(t.skip)).toBe('skip')
    expect(intent(t.pain)).toBe('pain_or_problem')
    expect(intent(PRACTICE_WORD[lang])).toBe('pause')
  })
  it('names a button, and not a word to say, when there is no microphone', () => {
    const { t } = stageIn(lang)
    for (const kind of ['open_start', 'rest_open', 'paused', 'cannot_answer'] as const) expect(byTouch(render({ kind }, e, lang))).not.toBe(render({ kind }, e, lang))
    expect(byTouch(render({ kind: 'paused' }, e, lang))).toContain(t.start)
    expect(byTouch(render({ kind: 'paused' }, e, lang))).toContain(t.end)
    expect(byTouch(render({ kind: 'open_start' }, e, lang))).toContain(t.done)
  })
  it('writes dates in its own language, with the digits of the sheet', () => {
    for (const how of ['day', 'moment'] as const) { const d = dateIn(new Date(2026, 11, 28, 9, 5), lang, how); expect(d).toMatch(/28/); expect(d).not.toMatch(/Dec/) }
  })
})
it('does not take the name of an exercise, in its own voice, for a command', () => {
  learnAll()
  const heard: string[] = []
  for (const lang of [...FAR, 'hi-IN'] as const) for (const m of LIBRARY) {
    const name = (lang === 'hi-IN' ? HINDI_NAMES : tongueOf(lang)!.screen)[m.name]!, prompt = `${name}. ${render({ kind: 'instruction' }, { ...e, name: null, instruction_text: null }, lang)}`
    const s = { ...reduce(createSession(confirmPlan(samplePlan(), 0)), { type: 'START' }, 1), phase: 'exercising' as const }, words = name.split(' ')
    for (let n = 1; n <= words.length; n++) for (const piece of [words.slice(0, n), words.slice(-n)]) {
      const out = new VoiceRouter().route({ type: 'final', text: piece.join(' '), utterance: 1 }, prompt, s)
      if (out && 'event' in out) heard.push(`${lang} ${piece.join(' ')}`)
    }
  }
  expect(heard).toEqual([])
}, 30_000)
it('finds broken translations', () => {
  expect(wrong('{n} sets', 'செட்', 'ta-IN')).toBe('a slot is lost')
  expect(wrong('Wait 10 seconds', '1 விநாடி', 'ta-IN')).toBe('a number changed')
  expect(wrong('Close', 'बंद', 'ta-IN')).toBe('not in its own script')
  expect(wrong('Close the camera', 'கேமரா close', 'ta-IN')).toBe('English left')
  expect(wrong('Close', 'மூடு', 'ta-IN')).toBeNull()
})
