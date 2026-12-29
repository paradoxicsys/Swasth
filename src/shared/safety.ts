import { normalise } from './plan.ts'
import { trialPhrases, trialWords } from './trial.ts'
import type { Intent } from './types.ts'

// The deterministic fast path. It runs on every partial transcript, before any model.
// Order matters: severe, pain, stop and pause win over everything else.

/** Questions the confirmed plan can answer. Anything else goes to the classifier. */
export type Topic = 'side' | 'left'
/** Also what comes after this exercise, and why the app halted. */
export type Question = Topic | 'upcoming' | 'why'
const QUESTIONS: Record<Question, string[]> = {
  side: [
    'which leg', 'which side', 'which knee', 'which foot', 'which arm', 'which hand', 'which shoulder',
    'kaunsa pair', 'kaun sa pair', 'konsa pair', 'kaunse pair', 'kaun se pair', 'kis pair', 'kaunsa haath', 'kaun sa haath', 'kis haath', 'kaunsi taraf', 'kaun si taraf', 'kis taraf', 'kaunsa ghutna', 'kaun sa ghutna',
    'कौन सा पैर', 'कौनसा पैर', 'कौन से पैर', 'कौनसे पैर', 'किस पैर', 'कौन सा हाथ', 'कौनसा हाथ', 'किस हाथ', 'कौन सी तरफ', 'कौनसी तरफ', 'किस तरफ', 'कौन सा घुटना', 'कौनसा घुटना',
    'ಯಾವ ಕಾಲು', 'ಯಾವ ಕಡೆ', 'yava kaalu', 'yava kade',
  ],
  left: [
    'how many left', 'how many are left', 'how many more times', 'how many more reps', 'how much time left', 'how much time is left',
    'kitne bache', 'kitni bachi', 'kitna bacha', 'kitne baki', 'kitni baki', 'kitna baki', 'kitne baaki', 'kitni baaki', 'kitna baaki', 'aur kitni baar', 'aur kitne baar', 'kitne aur',
    'कितने बचे', 'कितनी बची', 'कितना बचा', 'कितने बाकी', 'कितनी बाकी', 'कितना बाकी', 'और कितनी बार', 'और कितने बार', 'कितने और',
    'ಎಷ್ಟು ಉಳಿದಿದೆ', 'eshtu ulidide',
  ],
  upcoming: [
    'what is next', 'what s next', 'whats next', 'what comes next', 'what exercise is next', 'which exercise is next', 'what is the next', 'what s the next', 'which is the next',
    'aage kya', 'agla kya', 'agli kya', 'next kya', 'agla kaun', 'agli kaun', 'iske baad kya',
    'आगे क्या', 'अगला क्या', 'अगली क्या', 'नेक्स्ट क्या', 'अगला कौन', 'अगली कौन', 'इसके बाद क्या',
    'ಮುಂದೆ ಏನು', 'ಮುಂದೇನು', 'ಮುಂದೆ ಯಾವುದು', 'ಮುಂದಿನದು ಏನು', 'ಮುಂದಿನದು ಯಾವುದು', 'ಮುಂದಿನ ವ್ಯಾಯಾಮ ಯಾವುದು', 'ಮುಂದಿನ ವ್ಯಾಯಾಮ ಏನು', 'ಇದರ ನಂತರ ಏನು', 'munde enu', 'mundenu', 'munde yavudu', 'mundina vyayama yavudu',
  ],
  why: [
    'why did you stop', 'why did we stop', 'why did it stop', 'why have you stopped', 'why have we stopped', 'why has it stopped', 'why did you pause', 'why is it paused', 'why are we paused', 'why are you waiting',
    'kyun ruke', 'kyon ruke', 'kyu ruke', 'kyun ruk gaye', 'kyon ruk gaye', 'kyu ruk gaye', 'kyun ruk gaya', 'kyu ruk gaya', 'kyun roka', 'kyon roka', 'kyu roka', 'kyun rok diya', 'kyu rok diya', 'kyun band kiya',
    'क्यों रुके', 'क्यों रुक गए', 'क्यों रुक गये', 'क्यों रुक गया', 'क्यों रुका', 'क्यों रोका', 'क्यों रोक दिया', 'क्यों बंद किया',
    'ಯಾಕೆ ನಿಲ್ಲಿಸಿದೆ', 'ಯಾಕೆ ನಿಲ್ಲಿಸಿದಿರಿ', 'ಯಾಕೆ ನಿಲ್ಲಿಸಿದ್ದೀರಿ', 'ಯಾಕೆ ನಿಂತಿದೆ', 'ಯಾಕೆ ನಿಂತಿತು', 'ಏಕೆ ನಿಲ್ಲಿಸಿದೆ', 'ಏಕೆ ನಿಲ್ಲಿಸಿದಿರಿ', 'ಏಕೆ ನಿಲ್ಲಿಸಿದ್ದೀರಿ', 'ಏಕೆ ನಿಂತಿದೆ', 'ಏಕೆ ನಿಂತಿತು', 'yaake nillisidiri', 'yaake nintide',
  ],
}
// Words that can surround such a question without changing it. With any other word, such as
// "which leg, my knee is burning", the classifier has to read the whole sentence.
const FILLER = new Set(('is it this the do does i should use now please are there in to left more reps times set of ok okay and so '
  + 'hai hain h ab abhi aur mein me se ka ki ke karna karni karne wala wali bhai ji to toh is iss set baar baki baaki '
  + 'है हैं अब अभी और में से का की के करना करनी करने वाला वाली जी तो इस सेट बार बाकी ಇನ್ನು ಇನ್ನೂ ಈಗ').split(' '))
const ALSO = new Set('exercise one you we you re kaunsi kaunsa kaun si sa hum aap aapne tum tumne app ne एक्सरसाइज व्यायाम कौनसी कौनसा कौन सी सा हम आप आपने तुम तुमने ऐप ने'.split(' ').map(normalise))
function isWholeQuestion(t: string, phrase: string): boolean {
  const padded = ` ${t} `
  const at = padded.indexOf(` ${phrase}`)
  const rest = padded.slice(0, at) + padded.slice(padded.indexOf(' ', at + phrase.length + 1))
  const more = [...QUESTIONS.upcoming, ...QUESTIONS.why].some((p) => normalise(p) === phrase)
  return rest.split(' ').every((w) => !w || FILLER.has(w) || (more && ALSO.has(w)))
}
/** The engine finds the topic from the words, so this gives it plain ones. */
export const phraseFor = (topic: Question): string => normalise(QUESTIONS[topic][0]!)
export const topicOf = (phrase?: string): Question | null =>
  (['side', 'left', 'upcoming', 'why'] as const).find((t) => QUESTIONS[t].some((p) => normalise(p) === phrase)) ?? null

/** "I got hurt", or "it took time". Enough to ask about pain, but not an answer to that question. */
const MAYBE_HURT = ['lag gaya', 'lag gayi', 'लग गया', 'लग गई', 'लग गयी']

const P: [Intent, string[]][] = [
  ['severe_symptom', [
    'chest pain', 'pain in my chest', 'chest hurts', 'chest is hurting', 'chest tightness', 'cant breathe', 'can t breathe', 'cannot breathe', 'short of breath',
    'breathless', 'breathlessness', 'trouble breathing', 'i fell', 'i have fallen', 'fell down', 'numb', 'numbness', 'fainting', 'i fainted', 'going to faint',
    'sudden weakness', 'cant move my', 'can t move my', 'cannot move my', 'call ambulance', 'call an ambulance', 'emergency',
    'seene mein dard', 'seene me dard', 'sine me dard', 'chhati mein dard', 'chati me dard', 'chest mein dard', 'chest me dard', 'saans nahi', 'saans phool', 'sans phool', 'sans nahi',
    'gir gaya', 'gir gayi', 'gir gya', 'sunn ho', 'sun ho gaya', 'behosh', 'ambulance bulao',
    'सीने में दर्द', 'छाती में दर्द', 'चेस्ट में दर्द', 'चेस्ट पेन', 'सांस नहीं', 'साँस नहीं', 'सांस फूल', 'साँस फूल', 'गिर गया', 'गिर गई', 'गिर गयी', 'सुन्न', 'बेहोश', 'एम्बुलेंस',
    'ಎದೆ ನೋವು', 'ಎದೆನೋವು', 'ಉಸಿರಾಡಲು ಆಗ', 'ಉಸಿರು ಕಟ್ಟ', 'ಉಸಿರಾಟ', 'ಬಿದ್ದೆ', 'ಬಿದ್ದುಬಿಟ್ಟೆ', 'ಮರಗಟ್ಟ', 'ಜೋಮು',
    'dizzy', 'dizziness', 'डिज़ी', 'chakkar', 'चक्कर', 'ತಲೆ ಸುತ್ತ', 'ತಲೆಸುತ್ತ', 'tale suttu',
    'is spinning', 'head spinning', 'sir ghoom', 'sar ghoom', 'सिर घूम', 'सर घूम', 'ತಲೆ ತಿರುಗ', 'tale tirug',
    'breathe properly',
    'ede novu', 'usiru', 'bidde',
  ]],
  ['pain_or_problem', [
    'pain', 'pains', 'painful', 'paining', 'hurt', 'hurts', 'hurting', 'ouch', 'ow', 'aching', 'cramp', 'cramps', 'feeling faint', 'feel sick', 'not feeling well', 'feel unwell',
    'kheench', 'khinch', 'खिंच', 'खींच', 'dard', 'dukh raha', 'dukh rahe', 'dukhne', 'dukh gaya', 'dukh gayi', 'dukh rahi', 'dukh rha', 'dukhta', 'takleef', 'taklif', 'jalan', 'aah', 'tabiyat',
    'दर्द', 'दुख रहा', 'दुख रहे', 'दुखने', 'दुख गया', 'दुख गई', 'दुख रही', 'दुखता', 'तकलीफ', 'तकलीफ़', 'जलन', 'पेन हो', 'पेन है', 'हर्ट', 'आह', 'तबीयत', 'तबियत',
    // Not a bare "ನೋವಿ": "ನೋವಿಲ್ಲ" means there is no pain.
    'ನೋವಿದೆ', 'novide', 'ನೋವು', 'ನೋವಾಗ', 'ನೋಯ', 'novu', 'noyuttide', 'novagtide',
  ]],
  ['stop', [
    'band karna', 'बंद करना', 'bas karo', 'बस करो', 'want to stop', 'saku nillisi', 'band karo', 'band kar do', 'band kardo', 'bandh karo', 'khatam karo', 'khatam kar do', 'bas ho gaya', 'end session', 'end the session', 'finish session', 'stop session', 'stop the session', 'quit', 'exit',
    'बंद करो', 'बंद कर दो', 'बन्द करो', 'खत्म करो', 'ख़त्म करो', 'बस हो गया',
    'ನಿಲ್ಲಿಸಿಬಿಡಿ', 'ಮುಗಿಸಿ', 'ಮುಗಿಸು', 'ಸಾಕು', 'mugisi', 'saaku', 'saku',
  ]],
  ['pause', [
    'stop', 'pause', 'wait', 'hold on', 'one minute', 'ruko', 'ruku', 'roku', 'rukiye', 'ruk jao', 'ruk ja', 'rukna', 'ek minute', 'thehro', 'bas', 'roko',
    'रुको', 'रूको', 'रुकिए', 'रुकिये', 'रुक जाओ', 'रुक जा', 'रुकना', 'रोको', 'ठहरो', 'एक मिनट', 'स्टॉप', 'पॉज', 'पॉज़', 'वेट', 'बस',
    // Ways of saying "enough for today". They pause, so a misunderstanding never ends the session.
    'done for today', 'done for now', 'done for the day', 'enough for now', 'enough for today', 'finish here', 'end here', 'call it a day',
    'khatam karte', 'aur nahi karna', 'aur nahin karna', 'kal karenge', 'baad mein karenge', 'baad me karenge', 'rehne do ab', 'ab rehne do',
    'खत्म करते', 'ख़त्म करते', 'और नहीं करना', 'कल करेंगे', 'बाद में करेंगे', 'रहने दो अब', 'अब रहने दो', 'ಮಾಡಲ್ಲ', 'madalla',
    'ನಿಲ್ಲಿ', 'ನಿಲ್ಲು', 'ನಿಲ್ಲಿಸು', 'ನಿಲ್ಲಿಸಿ', 'ತಡಿ', 'ತಾಳಿ', 'ಸ್ಟಾಪ್', 'ಒಂದು ನಿಮಿಷ', 'nillisu', 'nillisi', 'nillu', 'nilli', 'thaali',
  ]],
  ['possible_pain', MAYBE_HURT],
  ['question', [...QUESTIONS.side, ...QUESTIONS.left, ...QUESTIONS.upcoming]],
  ['repeat', [
    'repeat', 'say again', 'say that again', 'once more', 'again please', 'baar phir', 'samajh nahi', 'kya bola', 'समझ नहीं', 'क्या बोला', 'not understand', 'didn t understand', 'did you say', 'arthavaaglilla', 'ಅರ್ಥವಾಗಲಿಲ್ಲ', 'phir se', 'fir se', 'dobara', 'dubara', 'wapas batao', 'ek baar aur',
    'फिर से', 'दोबारा', 'दुबारा', 'रिपीट', 'एक बार और', 'ಮತ್ತೆ ಹೇಳಿ', 'ಮತ್ತೊಮ್ಮೆ', 'ಇನ್ನೊಮ್ಮೆ', 'matte heli', 'mattomme', 'innomme',
  ]],
  ['skip', ['cannot do this', 'can t do this', 'idu bidu', 'madoke agalla', 'skip', 'chhod do', 'chod do', 'chhodo', 'स्किप', 'छोड़ दो', 'छोड़ो', 'छोड दो', 'ಸ್ಕಿಪ್', 'ಬಿಟ್ಟುಬಿಡಿ', 'bittubidi']],
  ['previous', ['previous', 'go back', 'last one', 'pichla', 'pichhla', 'pehle wala', 'पिछला', 'पिछली', 'पहले वाला', 'ಹಿಂದಿನ', 'hindina']],
  ['completed', [
    'mugitu', 'done', 'finished', 'completed', 'i did it', 'ho gaya', 'hogaya', 'ho gya', 'kar liya', 'kar li', 'हो गया', 'कर लिया', 'डन', 'ಆಯ್ತು', 'ಆಯಿತು', 'ಮುಗಿಯಿತು', 'aytu', 'aayitu',
  ]],
  // "aage" alone means next, but "aage badho" means carry on.
  ['resume', ['aage badho', 'आगे बढ़ो', 'mundhuvarisi', 'पुढे चालू', 'આગળ વધો', 'આગળ ચાલો', 'ਅੱਗੇ ਵਧੋ', 'ଆଗକୁ ବଢ଼']],
  ['next', ['next', 'agla', 'agli', 'aage', 'agey', 'अगला', 'अगली', 'आगे', 'नेक्स्ट', 'ಮುಂದೆ', 'ಮುಂದಿನ', 'ನೆಕ್ಸ್ಟ್', 'munde', 'mundina']],
  ['resume', [
    'resume', 'continue', 'start', 'start again', 'carry on', 'go on', 'sharu', 'shiru', 'शरू', 'shuru', 'shuru karo', 'chalu', 'chalu karo', 'chalo', 'शुरू', 'शुरु', 'चालू', 'चलो', 'रिज्यूम', 'कंटिन्यू', 'स्टार्ट',
    'ಶುರು', 'ಮುಂದುವರಿಸಿ', 'ಪ್ರಾರಂಭಿಸಿ', 'shuru maadi', 'munduvarisi',
  ]],
  ['slower', ['slower', 'slow down', 'too fast', 'dheere', 'dhire', 'aaram se', 'धीरे', 'आराम से', 'स्लो', 'ನಿಧಾನ', 'nidhana']],
  ['louder', ['louder', 'speak up', 'zor se', 'jor se', 'tez awaaz', 'ज़ोर से', 'जोर से', 'तेज आवाज', 'ಜೋರಾಗಿ', 'joragi']],
  ['quieter', ['quieter', 'softer', 'too loud', 'dheemi awaaz', 'धीमी आवाज', 'ಮೆಲ್ಲಗೆ', 'mellage']],
]

const HARD = new Set<Intent>(['severe_symptom', 'pain_or_problem', 'stop', 'pause'])
export const isSafetyIntent = (i: Intent) => HARD.has(i) || i === 'possible_pain'

// "No pain" must not end the session, yet "I can't bear the pain" also has a negation.
// Neither is ignored: both pause and ask.
const NEGATED = /(^| )(no|not|dont|don t|isnt|isn t|without|nahi|nahin|nhi|नहीं|नही|ಇಲ್ಲ|illa)( |$)/u
const CANNOT_BEAR = /(bear|tolerate|stand|sah|bardasht|सह|बर्दाश्त|ತಡೆ)/u

const NO = new Set(trialWords('no').map(normalise)), NO_PAIN_TRIAL = trialWords('noPain').map(normalise), BEAR = trialWords('bear').map(normalise)
const negated = (t: string) => NEGATED.test(t) || t.split(' ').some((w) => NO.has(w)) || NO_PAIN_TRIAL.some((p) => has(t, p))
const unbearable = (t: string) => CANNOT_BEAR.test(t) || BEAR.some((p) => t.includes(p))
/** "There is no pain", with nothing after it that could turn it round. */
const saysNoPain = (t: string) => NO_PAIN.test(t) || NO_PAIN_TRIAL.some((p) => ` ${t}`.endsWith(` ${p}`))

const WHY = QUESTIONS.why.map(normalise)
// The added languages add their words to the last list of each kind.
const COMPILED = P.map(([intent, phrases], i) => [intent, [...phrases, ...(P.some(([x], j) => j > i && x === intent) ? [] : trialPhrases(intent))].map(normalise)] as const)

/** Indic words take suffixes, so those phrases also match as a word prefix. */
function has(hay: string, phrase: string): boolean {
  const padded = ` ${hay} `
  if (padded.includes(` ${phrase} `)) return true
  return phrase.length > 3 && /[\u0900-\u0dff]/.test(phrase) && padded.includes(` ${phrase}`)
}

export function matchKeyword(transcript: string): { intent: Intent; phrase: string } | null {
  const t = normalise(transcript)
  if (!t) return null
  // "Why did you stop?" is not "stop", but only when nothing else was said.
  const why = WHY.find((p) => has(t, p) && isWholeQuestion(t, p))
  if (why) return { intent: 'question', phrase: why }
  for (const [intent, phrases] of COMPILED) {
    const phrase = phrases.find((p) => has(t, p))
    if (!phrase) continue
    if (intent === 'question' && !phrases.some((p) => has(t, p) && isWholeQuestion(t, p))) return null
    if (intent === 'pain_or_problem' && negated(t) && !unbearable(t)) return { intent: 'possible_pain', phrase }
    return { intent, phrase }
  }
  return null
}

// Commands that are only a word or two. Inside a longer sentence the same word can mean something else:
// "चलो अब ख़त्म करते हैं" is not "start", and "I am done for today" is not "this set is done".
const ORDINARY = new Set<Intent>(['repeat', 'skip', 'previous', 'completed', 'next', 'resume', 'slower', 'louder', 'quieter'])
const POLITE = new Set(('thoda zara jara थोड़ा थोडा ज़रा जरा a one ones exercise again me my karo kare karein kijiye do dijiye de batao bataiye bolo boliye yeh ye ise isko wapas phir fir idu heli maadi '
  + 'करो करें कीजिए दो दीजिए दे बताओ बताइए बोलो बोलिए यह ये इसे इसको वापस फिर व्यायाम एक्सरसाइज एक ಹೇಳಿ ಮಾಡಿ ಇದು ವ್ಯಾಯಾಮ').split(' ').concat(trialWords('polite')).map(normalise))

/** True when an ordinary command word sits in a sentence that says more, so the meaning has to be checked. */
export function saysMore(transcript: string, intent: Intent): boolean {
  return ORDINARY.has(intent) && leaves(transcript, intent)
}
/** True when a halting word sits in such a sentence. The halt never waits for this. */
export const haltsAndMore = (transcript: string, intent: Intent): boolean => (intent === 'pause' || intent === 'stop') && leaves(transcript, intent)
function leaves(transcript: string, intent: Intent): boolean {
  let t = ` ${normalise(transcript)} `
  const phrases = COMPILED.filter(([i]) => i === intent).flatMap(([, p]) => p).sort((a, b) => b.length - a.length)
  for (const p of phrases) t = t.replaceAll(` ${p} `, '  ')
  const suffixed = (w: string) => phrases.some((p) => p.length > 3 && /[\u0900-\u0dff]/.test(p) && w.startsWith(p))
  return t.split(' ').some((w) => w && !FILLER.has(w) && !POLITE.has(w) && !(HARD.has(intent) && suffixed(w)))
}

/**
 * Decides whether a transcript is the user or our own speaker. A safety word that
 * could be an echo still pauses the session; it is never dropped.
 */
export function interpret(transcript: string, speaking: string | null): { intent: Intent; phrase: string } | 'echo' | null {
  const hit = matchKeyword(transcript)
  const t = normalise(transcript)
  const said = speaking ? normalise(speaking) : ''
  const exact = !!t && ` ${said} `.includes(` ${t} `)
  if (!exact) {
    // Our own voice, slightly misheard. Never applied to a safety word.
    const words = t.split(' ')
    const spoken = new Set(said.split(' '))
    const close = words.length >= 3 && words.filter((w) => spoken.has(w)).length / words.length >= 0.7
    return close && !(hit && isSafetyIntent(hit.intent)) ? 'echo' : hit
  }
  if (hit && HARD.has(hit.intent)) {
    return hit.intent === 'pause' || hit.intent === 'stop' ? { ...hit, intent: 'pause' } : { ...hit, intent: 'possible_pain' }
  }
  return 'echo'
}

/** The speech service writes हाँ and हां for the same word. */
export const heardWords = (s: string): string[] => normalise(s).replaceAll('\u0901', '\u0902').split(' ').filter(Boolean)

/** A small mishearing of the same word, such as बोली for बोलिए. */
export function nearly(a: string, b: string): boolean {
  if (a === b) return true
  if (a[0] !== b[0] || Math.min(a.length, b.length) < 4) return false
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return row[b.length]! <= 2
}

/** What is left of a transcript once whole phrases of our own prompts are taken out of it. */
export function withoutOurs(transcript: string, prompts: string[]): string {
  const words = heardWords(transcript)
  const all = prompts.map(heardWords)
  const kept: string[] = []
  // Two prompts can share a phrase, so take the longest run in any of them. One at a time, the first
  // would eat a piece of the second and leave its last words looking like the user's.
  for (let i = 0; i < words.length;) {
    let best = 0
    for (const ours of all) for (let j = 0; j < ours.length; j++) {
      let n = 0, exact = 0
      while (i + n < words.length && j + n < ours.length && nearly(words[i + n]!, ours[j + n]!)) {
        if (words[i + n] === ours[j + n]) exact++
        n++
      }
      // One or two shared words could just as well be the user.
      if (exact >= 3 && n > best) best = n
    }
    if (best) i += best
    else kept.push(words[i++]!)
  }
  return kept.join(' ')
}

/** Commands that only change what is being done. "The next question, after this break", on the television, must not be one. */
const STEPS = new Set<Intent>(['next', 'previous', 'skip', 'skip_set', 'completed', 'go_to', 'repeat', 'slower', 'louder', 'quieter'])
/**
 * Said to somebody else in the room. Never decides about stopping, pausing or pain: people say those without turning to the app.
 * On 29 Dec 2026 talk in a room had at most 0.11 for `to_app` in 34 of 35 sentences, and requests to the app at least 0.4.
 */
export const forTheRoom = (p: { intent: number; to_app: number }, top: Intent): boolean =>
  (top === 'other' && p.intent >= THRESHOLDS.intent && p.to_app < 0.5) || ((top === 'other' || STEPS.has(top)) && p.to_app < 0.15)

/**
 * What to do with the model's reading of a sentence. Null means do nothing.
 * `maybeOurs`: it may be our own voice misheard. `word`: it also holds an ordinary command word.
 * `paused`: the app was paused before they spoke. A rest or a countdown is not a pause: there, "wait" does halt something.
 */
export function settle(heard: Intent, maybeOurs: boolean, word?: Intent, aside = false, paused = false): Intent | null {
  const meaning = aside && STEPS.has(heard) ? 'other' : heard
  if (isSafetyIntent(meaning)) return meaning === 'stop' && maybeOurs ? 'pause' : meaning
  // "Start from where we stopped", said in a break. The halting word halted nothing, so they mean what they say.
  if (paused && !maybeOurs && meaning === 'resume') return meaning
  // A halting word has already halted. The meaning may add to that, but it never sets anyone moving again.
  if (word === 'pause' || word === 'stop') return maybeOurs || meaning === 'other' || meaning === 'resume' ? 'pause' : meaning
  // "The phone is ringing again" holds the word "again", and is clearly for somebody else.
  if (word && aside && meaning === 'other') return null
  // They did ask for something. If it is not clear what, pausing is safer than carrying on.
  if (word) return meaning === 'other' ? 'pause' : meaning
  return maybeOurs ? null : meaning
}

export const THRESHOLDS = { severe: 0.3, pain: 0.6, possible_pain: 0.25, faint_pain: 0.15, pain_in_halt: 0.4, intent: 0.6, gentle: 0.45, to_app: 0.3, halt: 0.35 }
/** Easy to undo, so they need less proof, but only when the app was spoken to: "the TV is too quiet" is not for us. */
const GENTLE = new Set<Intent>(['repeat', 'slower', 'louder', 'quieter', 'question', 'go_to'])

/** What a question or a remark is easily mistaken for. Pain, a possible pain and ending are never among them.
 * "Say that again" and "slower" ask for words too, and are understood already. */
const MISTAKEN = new Set<Intent>(['skip', 'next', 'previous', 'resume', 'go_to'])
/** Between the least of 13 questions and remarks (0.66) and the most of 20 requests (0.51), 29 Dec 2026. */
const WORDS = 0.6
/** "Why am I doing this one?" must not skip it. Answering halts just like a pause does, so nobody is kept moving.
 * A wish for a pause stays one: "I feel like resting now" is a remark too. */
export const wantsWords = (intent: Intent, words = 0): Intent => (words >= WORDS && MISTAKEN.has(intent) ? 'question' : intent)

/**
 * Pain outranks whatever else the classifier thinks was said.
 * `halt`: how likely it is that they want to stop or pause, whichever of the two it is.
 */
export function decide(p: { pain: number; severe: number; unclear: number; intent: number; halt?: number; to_app?: number; words?: number }, top: Intent): Intent {
  // "Let me catch my breath" can score as high as a real struggle to breathe, so it gets no exception: 112 is shown.
  if (p.severe >= THRESHOLDS.severe) return p.severe >= 0.6 || p.pain >= THRESHOLDS.pain ? 'severe_symptom' : 'possible_pain'
  if (p.pain >= THRESHOLDS.pain) return 'pain_or_problem'
  // "I need a short rest" has a trace of pain in it, and a pause is easy to go on from. Before ending, we ask, so that the report has it.
  const halting = top === 'pause' && p.intent >= THRESHOLDS.intent
  if (p.pain >= (halting ? THRESHOLDS.pain_in_halt : THRESHOLDS.possible_pain)) return 'possible_pain'
  // "I have no problem" is about problems too, but then the pain answer is next to nothing.
  if (top === 'pain_or_problem' && p.pain >= THRESHOLDS.faint_pain) return 'possible_pain'
  if ((top === 'louder' || top === 'quieter') && (p.to_app ?? 1) < THRESHOLDS.to_app) return 'other'
  if (top !== 'pain_or_problem' && p.intent >= THRESHOLDS.intent) return wantsWords(top, p.words)
  if (GENTLE.has(top) && p.intent >= THRESHOLDS.gentle && (top === 'slower' || (p.to_app ?? 0) >= THRESHOLDS.to_app)) return wantsWords(top, p.words)
  // Probably "stop", but not surely. A pause is easy to undo, and carrying on is not.
  // "That's enough now" is part stop and part pause, so neither may look likely on its own.
  const halt = p.halt ?? (top === 'stop' || top === 'pause' ? p.intent : 0)
  return halt >= THRESHOLDS.halt ? 'pause' : 'other'
}

/** What the model may turn into "that exercise". Halting, pain, skipping and finishing are never overruled. */
const MOVES = new Set<Intent>(['go_to', 'next', 'previous', 'resume'])
/** "Let's carry on" hints at an exercise too, so there it must be plain which one. */
const WHICH = { move: 0.5, sure: 0.85 }
/** Measured on 28 Dec 2026 with samples/hands-free.tsv. `which`: the exercise it thinks was meant, or null for none in particular. */
export function aim(intent: Intent, top: Intent, which: { index: number | null; p: number } | null, at: { now?: number; to_app?: number } = {}): { intent: Intent; target: number | null } {
  if (isSafetyIntent(intent) || !which || which.index === null) return { intent, target: null }
  // "The one where I slide my heel" sounds like a question about it. If nothing else was understood, a sure exercise is the answer.
  // An unsure "I finished", "stop" or "no problem with the leg raise" names one too, and must move nobody.
  const described = intent === 'other' && (top === 'question' || top === 'repeat') && which.index !== at.now
  if (!described && !MOVES.has(top)) return { intent, target: null }
  if (which.p < (described || top === 'resume' ? WHICH.sure : WHICH.move)) return { intent, target: null }
  // A weak guess counts only if they were talking to the app, and not to a child in the room.
  if (intent === 'other' && (at.to_app ?? 1) < THRESHOLDS.to_app) return { intent, target: null }
  // "Let's carry on with this one" goes on from where it was. Going to it would begin it again.
  if (top === 'resume' && which.index === at.now) return { intent, target: null }
  return { intent: 'go_to', target: which.index }
}

const YES = [...trialWords('yes').map(normalise), 'yes', 'yeah', 'yep', 'haan', 'han', 'ha', 'haa', 'ji', 'हाँ', 'हां', 'हा', 'जी', 'ಹೌದು', 'haudu', 'houdu']
/** Marathi for yes. In Hindi it is part of "ठीक हो गया", so it counts only on its own. */
const MARATHI_YES = /^हो( हो)*$/u
const NO_PAIN = /(no pain|not (in )?pain|not hurting|dard (nahi|nahin|nhi)|(nahi|nahin|nhi) dard|दर्द (नहीं|नही)|(नहीं|नही) दर्द|ನೋವು ಇಲ್ಲ|ನೋವಿಲ್ಲ|novu illa)/u

/** The reply to "Are you in pain?" by its meaning. true: it hurts. null: that was no answer, so ask again. "No" needs the most proof. */
export type PainReply = boolean | 'severe' | 'stop' | null
export function painMeant(p: { hurts: number; fine: number; end?: number; severe: number }): PainReply {
  if (p.severe >= 0.6) return 'severe'
  if (p.hurts >= 0.5 || p.severe >= THRESHOLDS.severe) return true
  if ((p.end ?? 0) >= 0.6 && p.hurts < 0.2) return 'stop'
  return p.fine >= 0.7 ? false : null
}

/** Reads the reply to "Are you in pain?". Any remaining mention of pain counts as yes. */
export function painAnswer(transcript: string): 'yes' | 'no' | null {
  const t = normalise(transcript)
  const hit = matchKeyword(t)
  if (hit?.intent === 'severe_symptom') return 'yes'
  if (saysNoPain(t) && !unbearable(t)) return 'no'
  if (hit?.intent === 'pain_or_problem' || (hit?.intent === 'possible_pain' && !MAYBE_HURT.some((p) => normalise(p) === hit.phrase))) return 'yes'
  if (negated(t)) return 'no'
  return MARATHI_YES.test(t) || t.split(' ').some((w) => YES.includes(w)) ? 'yes' : null
}

/** The pain comes first here. "No pain" and "नहीं दर्द" are left out: without the comma they are also "no, pain". */
const EASED = [
  'does not hurt', 'doesn t hurt', 'doesnt hurt', 'not hurting', 'no longer hurts', 'not in pain', 'not in any pain',
  ...['dard nahi', 'dard nahin', 'dard nhi'].flatMap((p) => [p, `${p} hai`, `${p} ho raha`, `${p} ho raha hai`]),
  ...['दर्द नहीं', 'दर्द नही'].flatMap((p) => [p, `${p} है`, `${p} हो रहा`, `${p} हो रहा है`]),
  'ನೋವು ಇಲ್ಲ', 'ನೋವಿಲ್ಲ', 'novu illa', ...NO_PAIN_TRIAL.filter((p) => !NO.has(p.split(' ')[0]!)),
].map(normalise)
const NOS = ['no', 'nahi', 'nahin', 'nhi', 'नहीं', 'नही', 'ಇಲ್ಲ', 'illa', ...NO].map(normalise)
const GO_ON = COMPILED.filter(([i]) => i === 'resume').flatMap(([, p]) => p)
/** Words that change nothing beside a yes. No "hai": "haan, hai" may mean that it still hurts. */
const BESIDE = ['i can', 'ok', 'okay', 'fine', 'theek hai', 'theek', 'thik hai', 'ठीक है', 'ठीक', 'now', 'ab', 'अब', 'it', 'i m', 'i am', 'any more', 'anymore', 'let s', 'please', 'karo', 'करो', 'karte hain', 'करते हैं'].map(normalise)

/** What is left of a sentence without these phrases. `|` marks where one was. */
function without(rest: string, phrases: string[]): string {
  for (const p of [...phrases].sort((a, b) => b.length - a.length)) while (rest.includes(` ${p} `)) rest = rest.replace(` ${p} `, ' | ')
  return rest
}
const nothing = (rest: string): boolean => rest.split(' ').every((w) => !w || w === '|')
/** "No, go on": only a "no" in front leaves the rest as it is. */
const afterNo = (rest: string): string => {
  const words = rest.trim().split(' ')
  while (NOS.includes(words[0]!)) words.shift()
  return ` ${words.join(' ')} `
}
const YESES = YES.map(normalise)

/**
 * True when all of it is a yes, "go on" or "it does not hurt". A word that is left over may turn it round, as in
 * "cannot continue" or "no, it hurts", so then this is false. `no`: a "no" in front is fine, as in "no, go on".
 */
export function clearlyOn(transcript: string, no = false): boolean {
  const t = normalise(transcript)
  if (MARATHI_YES.test(t)) return true
  const eased = without(` ${t} `, EASED), rest = without(without(eased, GO_ON), YESES)
  if (rest === ` ${t} `) return false
  return nothing(without(no || eased !== ` ${t} ` ? afterNo(rest) : rest, BESIDE))
}
/** True when it says yes and nothing more. "Yes, keep going" is no yes to finishing. */
export function onlyYes(transcript: string): boolean {
  const t = normalise(transcript), rest = without(` ${t} `, YESES)
  return MARATHI_YES.test(t) || (rest !== ` ${t} ` && nothing(without(rest, BESIDE)))
}
/** True when "skip" or "next" is all that was asked for, with or without a yes or no in front. "आगे करते हैं" is "let us go on". */
export function onlySkips(transcript: string): boolean {
  const rest = without(afterNo(` ${normalise(transcript)} `), YESES).replaceAll('|', ' ')
  return !saysMore(rest, 'skip') || !saysMore(rest, 'next')
}
