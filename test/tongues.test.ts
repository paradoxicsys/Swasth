import { beforeAll, describe, expect, it } from 'vitest'
import { broken } from '../scripts/translation-items.ts'
import { wrong } from '../scripts/translation-checks.ts'
import { learnAll } from '../src/server/tongues.ts'
import { byTouch, fixedPrompts, PRACTICE_WORD, promptsFor, render } from '../src/shared/lines.ts'
import { MOVE_WORDS, moveWords, type MoveId } from '../src/shared/moves.ts'
import { isSafetyIntent, matchKeyword } from '../src/shared/safety.ts'
import { samplePlan } from '../src/shared/sample.ts'
import { teaching } from '../src/shared/teach.ts'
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
    const said = [...fixedPrompts(lang), ...promptsFor({ ...e, precautions_text: null }, lang), ...(Object.keys(MOVE_WORDS) as MoveId[]).flatMap((id) => moveWords(id, lang)!), render({ kind: 'upcoming', name: 'Bridge' }, e, lang), render({ kind: 'upcoming', name: null }, e, lang)]
    expect(said.filter((t) => !allowed.has(t)).flatMap((t) => { const hit = matchKeyword(t); return hit && isSafetyIntent(hit.intent) ? [`${t} -> ${hit.phrase}`] : [] })).toEqual([])
  })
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
it('finds broken translations', () => {
  expect(wrong('{n} sets', 'செட்', 'ta-IN')).toBe('a slot is lost')
  expect(wrong('Wait 10 seconds', '1 விநாடி', 'ta-IN')).toBe('a number changed')
  expect(wrong('Close', 'बंद', 'ta-IN')).toBe('not in its own script')
  expect(wrong('Close the camera', 'கேமரா close', 'ta-IN')).toBe('English left')
  expect(wrong('Close', 'மூடு', 'ta-IN')).toBeNull()
})
