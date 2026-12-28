import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { createSession, reduce, type Session } from '../src/shared/engine.ts'
import { byTouch, fixedPrompts, PRACTICE_WORD, practicePrompt, promptsFor, render } from '../src/shared/lines.ts'
import { confirmPlan, normalise } from '../src/shared/plan.ts'
import { practised } from '../src/shared/practice.ts'
import { VoiceRouter } from '../src/shared/router.ts'
import { isSafetyIntent, matchKeyword, painAnswer, saysMore } from '../src/shared/safety.ts'
import { samplePlan } from '../src/shared/sample.ts'
import { TRIAL, TRIAL_COPY, TRIAL_WORDS, type Trial } from '../src/shared/trial.ts'
import type { Intent } from '../src/shared/types.ts'

const rows = readFileSync('samples/trial-commands.tsv', 'utf8').trim().split('\n').slice(1).map((l) => l.split('\t') as [string, Trial, string])
const GROUP: Record<string, Intent[]> = { pause: ['pause', 'stop'], stop: ['stop', 'pause'], pain: ['pain_or_problem', 'possible_pain'], severe: ['severe_symptom'] }
const start = (): Session => ({ ...reduce(createSession(confirmPlan(samplePlan(), 0)), { type: 'START' }, 1), index: 1, phase: 'exercising' })
const said = (text: string) => ({ type: 'final' as const, text, utterance: 1 })
const intentOf = (out: ReturnType<VoiceRouter['route']>) => (out && 'event' in out && out.event.type === 'INTENT' ? out.event.intent : null)

/** Two tests go through every sentence the app can say, which takes a slower machine more than the usual 5 seconds. */
const SLOW_MS = 30_000

describe.each(TRIAL)('%s', (lang) => {
  const mine = rows.filter(([, l]) => l === lang)
  const prompts = [...new Set([...fixedPrompts(lang), ...samplePlan().exercises.flatMap((e) => promptsFor(e, lang))])]
  // Without a microphone "End" is named as a button. Nothing is listening then.
  const halting = new Set([byTouch(TRIAL_COPY[lang].fixed.paused), ...(['ask_pain', 'pain', 'severe', 'paused'] as const).map((k) => TRIAL_COPY[lang].fixed[k]), ...prompts.filter((p) => samplePlan().exercises.some((e) => e.precautions_text && p.includes(e.precautions_text)))])

  test('has the full set of phrases', () => expect(mine).toHaveLength(28))

  test.each(mine.filter(([, , want]) => want in GROUP))('halts: %s', (text, _, want) => {
    expect(GROUP[want]).toContain(matchKeyword(text)?.intent)
  })
  test('halts over every sentence the app says', () => {
    for (const [text, , want] of mine) if (want in GROUP) for (const p of prompts) for (const someone of [true, false]) {
      const got = intentOf(new VoiceRouter().route(said(text), p, start(), someone))
      expect(got && isSafetyIntent(got), `${text} over ${p}`).toBe(true)
    }
  }, SLOW_MS)
  test.each(mine.filter(([, , want]) => !(want in GROUP)))('does not halt: %s', (text, _, want) => {
    expect(matchKeyword(text)?.intent ?? 'none').toBe(want)
    if (want !== 'none') expect(saysMore(text, want as Intent), 'needs no model').toBe(false)
  })

  test('its own voice cannot halt it', () => {
    for (const p of prompts) if (!halting.has(p)) {
      const hit = matchKeyword(p)
      expect(hit && isSafetyIntent(hit.intent) ? `${p} -> ${hit.phrase}` : null).toBeNull()
    }
  })
  test('its own voice is no command, whole or cut at any word', () => {
    for (const p of prompts) if (!halting.has(p)) {
      const words = p.split(' ')
      for (let n = 1; n <= words.length; n++) for (const piece of [words.slice(0, n), words.slice(-n)]) {
        const out = new VoiceRouter().route(said(piece.join(' ')), p, start())
        expect(out && 'event' in out ? `${piece.join(' ')} -> ${JSON.stringify(out)}` : null).toBeNull()
      }
    }
  }, SLOW_MS)

  test('every word shown on the screen does what it says', () => {
    const DOES: Record<string, Intent> = { pause: 'pause', start: 'resume', repeat: 'repeat', done: 'completed', next: 'next', 'stop for pain': 'pain_or_problem', end: 'stop' }
    for (const [word, does] of TRIAL_WORDS[lang].hints) {
      expect(matchKeyword(word)?.intent, word).toBe(DOES[does])
      expect(saysMore(word, DOES[does]!), `${word} needs no model`).toBe(false)
    }
  })
  test('the practice word is heard, and our own prompt does not say it', () => {
    expect(practised(PRACTICE_WORD[lang])).toBe('heard')
    expect(practised(practicePrompt(lang))).toBeNull()
  })

  test('answers the pain question', () => {
    const { yes, no, noPain, bear, pain_or_problem: pain } = TRIAL_WORDS[lang]
    for (const w of yes) expect(painAnswer(w), w).toBe('yes')
    for (const w of no) expect(painAnswer(w), w).toBe('no')
    for (const w of noPain) {
      expect(painAnswer(w), w).toBe('no')
      // In the middle of an exercise it asks at most. It never ends the session.
      expect([null, 'possible_pain'], w).toContain(matchKeyword(w)?.intent ?? null)
    }
    // "I cannot bear the pain" has a "not" in it too.
    expect(painAnswer(`${pain![0]} ${bear[0]} ${no[0]}`)).toBe('yes')
    const asking = { ...start(), phase: 'paused' as const, asking_pain: true }
    const question = TRIAL_COPY[lang].fixed.ask_pain
    expect(new VoiceRouter().route(said(question), question, asking), 'the question is not its own answer').toBeNull()
  })

  test('says only the numbers it is given, and "plan" for a changed value', () => {
    const e = samplePlan().exercises[0]!, c = TRIAL_COPY[lang]
    const known = [e.repetitions, e.sets, e.hold_seconds, e.duration_seconds]
    for (const n of render({ kind: 'instruction' }, e, lang).match(/\d+/g)!) expect(known).toContain(Number(n))
    for (const t of [...Object.values(c.sideAnswer), c.left.sheet_reps(7), c.fixed.not_on_sheet, c.warning]) expect(t).toContain(c.planNotSheet[0])
  })
})

// Exactly as the speech service wrote our own voice on 27 Dec 2026: the sheet's English words, in the letters of the language.
test.each([
  ['ta-IN', 'ஸ்டாப் இஃப் பெயின் இன்க்ரீசஸ்.'], ['te-IN', 'స్టాప్ ఇఫ్ పెయిన్ ఇంక్రీజెస్.'], ['bn-IN', 'স্টপ ইফ পেইন ইনক্রিজেস।'], ['mr-IN', 'स्टॉप इफ पेन इन्क्रीजेस.'],
  ['gu-IN', 'સ્ટોપ ઇફ પેઇન ઇન્ક્રીઝીસ.'], ['ml-IN', 'സ്റ്റോപ്പ് ഇഫ് പെയിൻ ഇൻക്രീസസ്.'], ['pa-IN', 'ਸਟੋਪ ਇਫ ਪੇਨ ਇਨਕਰੀਜ਼ਸ।'], ['od-IN', 'ଷ୍ଟପ୍ ଇଫ୍ ପେନ୍ ଇନ୍କ୍ରିଜେସ୍।'],
] as const)('%s: reading the warning on the sheet does not halt it, and the user still can', (lang, heard) => {
  const s = start()
  s.exercises[1] = { ...s.exercises[1]!, precautions_text: 'Stop if pain increases' }
  const prompt = render({ kind: 'warning' }, s.exercises[1]!, lang)
  const words = `${TRIAL_COPY[lang].warning} ${heard}`.split(' ')
  const r = new VoiceRouter()
  for (let n = 1; n <= words.length; n++) expect(intentOf(r.route({ type: n === words.length ? 'final' : 'partial', text: words.slice(0, n).join(' '), utterance: 1 }, prompt, s)), words.slice(0, n).join(' ')).toBeNull()
  for (const word of [TRIAL_WORDS[lang].hints[0]![0], TRIAL_WORDS[lang].hints[5]![0]]) {
    const got = intentOf(new VoiceRouter().route(said(`${words.join(' ')} ${word}`), prompt, s, true))
    expect(got && isSafetyIntent(got), word).toBe(true)
  }
})

// "Breathe in, then breathe out slowly as you lift" and "swing your arm in small circles", as Sarvam 105B wrote them.
test.each([
  ['ta-IN', "மூச்சு உள்ளிழுத்து, பிறகு தூக்கும்போது மெதுவாக வெளியே விடுங்கள்.", "உங்கள் கையை கீழே தொங்கவிட்டு, சிறிய வட்டங்களில் மெதுவாக ஆட்டுங்கள்."],
  ['te-IN', "శ్వాస లోపలికి పీల్చుకుని, ఆపై పైకి లేచేటప్పుడు నెమ్మదిగా బయటకు వదలండి.", "మీ చేతిని కిందకు వేలాడదీసి చిన్న వృత్తాలలో నెమ్మదిగా ఊపండి."],
  ['bn-IN', "শ্বাস নিন গভীরভাবে, তারপর ধীরে ধীরে শ্বাস ছাড়ুন যখন আপনি উঠবেন।", "আপনার হাতটি নিচে ঝুলতে দিন এবং ছোট বৃত্তে ধীরে ধীরে দুলুন।"],
  ['mr-IN', "श्वास आत घ्या आणि मग उचलताना हळूहळू श्वास बाहेर सोडा.", "हात खाली लटकू द्या आणि तो हलक्या हाताने लहान वर्तुळांमध्ये फिरवा."],
  ['gu-IN', "શ્વાસ અંદર લો, પછી શ્વાસ બહાર કાઢો ધીમેથી જ્યારે તમે ઊંચા કરો છો.", "તમારા હાથને નીચે લટકવા દો અને તેને હળવા ગોળાકારમાં ધીમેથી ફેરવો."],
  ['ml-IN', "ശ്വാസമെടുത്ത് ആഴത്തിൽ ഉള്ളിലേക്ക് എടുക്കുക, തുടർന്ന് ഉയർത്തുമ്പോൾ പതുക്കെ പുറത്തേക്ക് ശ്വാസം വിടുക.", "കൈ താഴേക്ക് തൂക്കിയിട്ട് ചെറിയ വട്ടത്തിൽ പതുക്കെ ആട്ടുക."],
  ['pa-IN', "ਸਾਹ ਅੰਦਰ ਲਓ ਅਤੇ ਫਿਰ ਸਾਹ ਬਾਹਰ ਕੱਢੋ ਜਦੋਂ ਤੁਸੀਂ ਚੁੱਕਦੇ ਹੋ।", "ਆਪਣੀ ਬਾਂਹ ਨੂੰ ਹੇਠਾਂ ਲਟਕਣ ਦਿਓ ਅਤੇ ਇਸਨੂੰ ਹੌਲੀ-ਹੌਲੀ ਛੋਟੇ ਚੱਕਰਾਂ ਵਿੱਚ ਘੁਮਾਓ।"],
  ['od-IN', "ନିଶ୍ୱାସ ନିଅ ଏବଂ ତାପରେ ଉଠାଇବା ସମୟରେ ଧୀରେ ଧୀରେ ନିଶ୍ୱାସ ଛାଡ଼।", "ବାହୁକୁ ତଳକୁ ଝୁଲାଇବା ଦିଅ ଏବଂ ଏହାକୁ ଧୀରେ ଧୀରେ ଛୋଟ ବୃତ୍ତରେ ଘୁରାଅ।"],
])('%s: an instruction about breathing or circles is not an emergency', (_, breathe, circles) => {
  for (const text of [breathe, circles]) {
    const hit = matchKeyword(text)
    expect(hit && isSafetyIntent(hit.intent) ? hit.phrase : null, text).toBeNull()
  }
})
test('Marathi "ho" is yes on its own, and not inside a Hindi sentence', () => {
  expect(painAnswer('हो')).toBe('yes')
  expect(painAnswer('सब ठीक हो गया')).toBeNull()
})

test('digits of every script are read', () => {
  for (const text of ['१०', '১০', '੧੦', '૧૦', '୧୦', '௧௦', '౧౦', '೧೦', '൧൦']) expect(normalise(text)).toBe('10')
})
test('no language takes a word of another for something else', () => {
  const kind = (i?: string) => (['pause', 'stop'].includes(i!) ? 'halt' : i)
  for (const lang of TRIAL) for (const [intent, list] of Object.entries(TRIAL_WORDS[lang])) {
    if (['hints', 'yes', 'no', 'noPain', 'bear', 'polite'].includes(intent)) continue
    for (const w of list as string[]) expect(kind(matchKeyword(w)?.intent), `${lang} ${w}`).toBe(kind(intent))
  }
})
