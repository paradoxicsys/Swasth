import type { Ask, AskAnswer, AskOdds } from '../shared/asks.ts'
import type { State } from '../shared/engine.ts'
import type { Topic } from '../shared/safety.ts'
import type { Intent, Lang, Sounds, Wish } from '../shared/types.ts'

// The only file that knows Sarvam's URLs, model IDs and field names.
// Checked against docs.sarvam.ai on 25 Dec 2026. `npm run smoke` checks them live.

const BASE = 'https://api.sarvam.ai'
export const MODELS = { stt: 'saaras:v4', tts: 'bulbul:v4-flash', chat: 'sarvam-105b', talk: 'sarvam-105b-conversations', prism: 'sarvam-prism', vision: 'sarvam-vision-v1' } as const

/** The woman's voice, one from each language. */
export const VOICES: Record<Lang, string> = {
  'hi-IN': 'ritu_hi_medical', 'en-IN': 'ritu_en_medical',
  'kn-IN': 'hamsa_kn_narration',
  'ta-IN': 'meenakshi_ta_narration', 'te-IN': 'lavanya_te_narration', 'bn-IN': 'roopa_bn_conversational', 'mr-IN': 'mrunal_mr_narration',
  'gu-IN': 'pooja_gu_conversational', 'ml-IN': 'nimisha_ml_companion', 'pa-IN': 'harpreet_pa_narration', 'od-IN': 'soumya_or_stories',
}
/** The man's voice, the same teacher in every language. */
export const MAN = 'kalpit_en_edtech'
/** Everyday speed and an even tone sound like an instructor. The other women were chosen by ear at 0.9. */
const STEADY = { pace: 1, temperature: 0.4 }
export const voiceFor = (lang: Lang, who: Sounds) => (who === 'man' ? { speaker: MAN, ...STEADY } : { speaker: VOICES[lang], ...(lang === 'en-IN' ? STEADY : { pace: 0.9 }) })

export const apiKey = () => process.env.SARVAM_API_KEY?.trim() ?? ''

export class SarvamError extends Error {
  constructor(public what: string, public status: number, detail = '') {
    super(`${what} failed (${status})${detail ? `: ${detail}` : ''}`)
  }
}

async function call(what: string, path: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  if (!apiKey()) throw new SarvamError(what, 503, 'SARVAM_API_KEY is not set')
  let res: Response
  try {
    res = await fetch(BASE + path, {
      ...init,
      headers: { ...(init.headers as Record<string, string>), 'api-subscription-key': apiKey() },
      signal: AbortSignal.timeout(timeoutMs),
    })
  } catch (e) {
    throw new SarvamError(what, 504, e instanceof Error ? e.name : 'network')
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: { message?: string; code?: string } } | null
    throw new SarvamError(what, res.status, (body?.error?.code ?? body?.error?.message ?? '').slice(0, 200))
  }
  return res
}
const json = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })

export async function speak(text: string, lang: Lang, who: Sounds = 'woman'): Promise<Buffer> {
  const res = await call('Text to speech', '/text-to-speech/stream', json({
    text, language_code: lang, ...voiceFor(lang, who), model: MODELS.tts, output_audio_codec: 'mp3', enable_preprocessing: true,
  }), 12_000)
  return Buffer.from(await res.arrayBuffer())
}

export async function chatJson(system: string, user: string, name: string, schema: object, timeoutMs = 45_000, use: { model?: string; max_tokens?: number; temperature?: number } = {}): Promise<unknown> {
  const res = await call('Sarvam 105B', '/v2/chat/completions', json({
    model: MODELS.chat, temperature: 0, reasoning_effort: 'low', max_tokens: 8000, ...use,
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    response_format: { type: 'json_schema', json_schema: { name, schema, strict: true } },
  }), timeoutMs)
  const out = (await res.json()) as { choices?: { message?: { content?: string } }[] }
  try {
    return JSON.parse(out.choices?.[0]?.message?.content ?? '')
  } catch {
    throw new SarvamError('Sarvam 105B', 502, 'the reply was not JSON')
  }
}

/** What people can mean. These describe a wish, never the words for it, so that any wording in any language can fit. */
const MEANINGS = {
  pause: 'Needs the app to wait for a while: to rest, catch their breath, drink water or see to something. They will carry on later',
  resume: 'Is ready to start, or to carry on after a break', repeat: 'Did not hear or understand, and wants the instruction said again',
  next: 'Wants to move on to whichever exercise comes after this one', previous: 'Wants the exercise before this one', skip: 'Does not want to do this exercise, or wants to leave it out',
  stop: 'Has had enough for today and wants to end the whole session', completed: 'Says that they have finished this set or exercise',
  slower: 'Finds the counting or the pace too fast, or wants it slower', louder: 'Cannot hear the voice well, or wants it louder', quieter: 'Finds the voice too loud',
  pain_or_problem: 'Reports pain, discomfort, dizziness or any physical problem',
  ask_left: 'Asks how many repetitions or sets, or how much time, is left', ask_side: 'Asks which leg, arm or side to use', ask_upcoming: 'Asks what comes after this',
  question: 'Asks another question about the exercise or their health', go_to: 'Wants to do one particular exercise from the list: by its number or place in the list (first, second, third, last), its name, a description of it, or because it was left out earlier',
  report: 'Wants the report or summary shown, sent, saved or printed', other: 'Is talking to somebody else, or about something that is not this exercise session',
} as const
/** Only while paused, when the app has just asked what they would like. */
const PAUSED = { pause: 'Needs only a moment more, and stays here', later: 'Wants a longer break, or has something else to do first, and will do the rest after that', skip_set: 'Wants to leave out only this set, and go on with the next set of the same exercise' }
const ALL_MEANINGS = { ...MEANINGS, ...PAUSED }
type Meaning = keyof typeof ALL_MEANINGS
/** In a break, "let's do the next one" is mostly the next set. */
const WAITING = { resume: 'Is ready to carry on: with this exercise, its next set, the next part or the rest of the session', next: 'Wants to leave this exercise and go to a different one' }
type Asked = Topic | 'upcoming'
const OFFERED = { resume: 'Agrees to do the exercise that was left out', next: 'Does not want to do it, or says no to it' }
/** In a break that the app is timing nothing was asked, so "okay" and "thank you" are not a wish to begin. */
const RESTING = {
  pause: 'Goes on resting, or agrees with the break', later: 'Asks for more time to rest, or for a longer break',
  resume: 'Has rested enough: is ready, or wants to start, restart or carry on with the exercises now. Only saying okay, yes, hello or thank you is NOT this',
}
/** Meanings that lead to the same thing. Together they may be sure when neither is alone. */
const FAMILY: Partial<Record<Meaning, Meaning>> = { skip: 'next', ask_left: 'question', ask_side: 'question', ask_upcoming: 'question' }
const familyOf = (m: Meaning) => FAMILY[m] ?? m
/** What was happening when they spoke. The same sentence can mean another thing in a break. */
export type Moment = 'moving' | 'waiting' | 'paused' | 'offered' | 'resting'
const SCENE: Record<Moment, string> = { moving: 'The app is guiding an exercise and counting.', waiting: 'The session is paused, and the app is waiting for the patient to be ready.', paused: 'The session is paused. The app has asked if they want to go on in a moment, rest for longer, leave out this set, or finish for today.', offered: 'The app has just asked if the patient wants to do an exercise that was left out earlier, and waits for the answer.', resting: 'The patient is resting in a break that the app is timing. The app has asked nothing. They can say at any time that they are ready to begin again, that they need longer, or that they are done for today.' }
const HEARD = 'This is what the microphone heard, at home. It may be Hindi, Hinglish, English or another Indian language, spoken in any everyday way, with words misheard.'
/** The user's list, so that "the one I skipped" and "the third one" can be found. Told only to the question about it. */
export interface Listed { name: string; state: State }
const STATE: Record<State, string> = { now: 'Being done now.', done: 'Finished.', left_out: 'Skipped or left out earlier.', later: 'Still to come.' }
const listed = (list: Listed[]) => ({ none: 'No particular exercise, or only the next one or the one before', ...Object.fromEntries(list.map((e, i) => [`e${i + 1}`, `Exercise ${i + 1}${i && i === list.length - 1 ? ' and the last' : ''}: ${e.name}. ${STATE[e.state]}`])) })

export interface PrismAnswer { pain: number; severe: number; unclear: number; intent: number; halt: number; to_app: number; physio: number; /** About an illness, a treatment or what is safe for a body. */ health: number; /** Whether they may do the exercise, or if it is right for them. */ allowed: number; /** Nothing to do with this app. */ elsewhere: number; top: Intent; topic: Asked | null; which: { index: number | null; p: number } | null; minutes: number | null; /** They want an answer or to share something, and not that the app does something. */ words: number }

export async function classify(transcript: string, list: Listed[] = [], moment: Moment = 'moving'): Promise<PrismAnswer> {
  const res = await call('Prism', '/v2/systemone', json({
    model: MODELS.prism,
    state: { situation: `A patient is doing home exercises, guided by a voice app. ${SCENE[moment]} ${HEARD}`, heard: transcript },
    questions: {
      intent: { type: 'choice', instructions: 'What does the speaker want, whatever words they use for it?', criteria: { ...MEANINGS, ...((moment === 'waiting' || moment === 'paused') && WAITING), ...((moment === 'paused' || moment === 'resting') && PAUSED), ...(moment === 'resting' && RESTING), ...(moment === 'offered' && OFFERED) } },
      ...(moment === 'moving' && { done: { type: 'noul', instructions: 'Does the speaker say that they have finished this set or this exercise?' } }),
      ...(list.length > 1 && { which: { type: 'choice', instructions: 'Which exercise on their list does the speaker want to do now?', criteria: listed(list) } }),
      ...(moment !== 'offered' && { length: LENGTH }),
      pain: { type: 'noul', instructions: 'Is the speaker reporting pain, discomfort, dizziness or another physical problem?' },
      severe: { type: 'noul', instructions: 'Is the speaker reporting chest pain, breathlessness, a fall, fainting, dizziness, or new numbness or weakness?' },
      unclear: { type: 'noul', instructions: 'Is it unclear what the speaker wants?' },
      to_app: { type: 'noul', instructions: 'Is the speaker talking to the voice app: greeting it, asking it something, or telling it about their exercise, body or mood? Not talk with another person in the room, a phone call or a television.' },
      // Two ways to ask the same thing: the first catches remarks, the second questions.
      shares: { type: 'noul', instructions: 'Is the speaker asking for information, or only sharing a thought or feeling about the exercise, and NOT asking the app to do something such as skip, move on, start, wait or finish?' },
      asks: { type: 'noul', instructions: 'Does the speaker want an answer or some understanding in words, instead of the app skipping, moving on, starting, waiting or finishing? A polite request such as "can we skip this?" wants the app to act, so that is a no.' },
      physio: { type: 'noul', instructions: 'Would answering need their own physiotherapist or doctor: changing repetitions, sets, holds, weights or how often, choosing a medicine or scan, naming a condition, predicting recovery, or judging if it is safe after an injury or operation?' },
      health: { type: 'noul', instructions: 'Does the speaker mention an illness, a condition, pregnancy, an operation, a symptom or a medicine, or ask about a treatment, heat, ice, massage, a brace, food, other exercises, or whether something is safe, normal or good for a body?' },
      allowed: { type: 'noul', instructions: 'Is the speaker asking whether they are allowed to do this exercise at all, or whether it is right, suitable or okay for them, for example "can I do it?", "so it is fine for me?" or "should someone like me do this?"? Asking why they do this one, what it is for or how it helps, asking how to do it, asking to start, skip, rest or hold something, or saying that they are ready is a no.' },
      elsewhere: { type: 'noul', instructions: 'Is the speaker asking about something that has nothing to do with their exercises, their body, how they feel, or this voice app itself? For example news, sports, weather, songs, jokes, shopping, sums or general knowledge.' },
    },
  }), 4_000)
  const { answers: a } = (await res.json()) as { answers: Record<string, { noul?: number; choice?: string; probabilities?: Record<string, number> }> }
  const first = (a.intent?.choice ?? 'other') as Meaning
  const p = (k: string) => a[k]?.noul
  if (p('pain') === undefined || p('severe') === undefined || !(first in ALL_MEANINGS)) throw new SarvamError('Prism', 502, 'unexpected reply')
  const each = a.intent?.probabilities ?? {}, chosen = a.which?.choice
  const total = (f: Meaning) => (Object.keys(ALL_MEANINGS) as Meaning[]).reduce((n, m) => n + (familyOf(m) === f ? each[m] ?? 0 : 0), 0)
  const family = (Object.keys(ALL_MEANINGS) as Meaning[]).filter((m) => familyOf(m) === m).reduce((x, y) => (total(y) > total(x) ? y : x), familyOf(first))
  const likeliest = (Object.keys(ALL_MEANINGS) as Meaning[]).filter((m) => familyOf(m) === family).reduce((x, y) => ((each[y] ?? 0) > (each[x] ?? 0) ? y : x), family)
  // "That's done, what's next?" finishes the set. It does not leave the exercise out.
  const done = p('done') ?? 0, finished = (family === 'next' || family === 'question') && done >= 0.8 && (each.skip ?? 0) < 0.2
  const topic = !finished && likeliest.startsWith('ask_') ? (likeliest.slice(4) as Asked) : null
  return {
    pain: p('pain')!, severe: p('severe')!, unclear: p('unclear') ?? 0, intent: finished ? done : total(family), halt: (each.stop ?? 0) + (each.pause ?? 0) + (each.later ?? 0), to_app: p('to_app') ?? 0, physio: p('physio') ?? 0, health: p('health') ?? 0, allowed: p('allowed') ?? 0, elsewhere: p('elsewhere') ?? 0,
    top: finished ? 'completed' : topic ? 'question' : (likeliest as Intent), topic, which: chosen ? { index: chosen === 'none' ? null : Number(chosen.slice(1)) - 1, p: a.which?.probabilities?.[chosen] ?? 0 } : null, minutes: lengthOf(a.length), words: Math.max(p('shares') ?? 0, p('asks') ?? 0),
  }
}

/** Reads what the conversation model wrote, before anybody hears it. It throws when it cannot, and then nothing is spoken. */
export async function replyRisk(heard: string, reply: string, exercise: string): Promise<{ advice: number; safe: number; allows: number; astray: number }> {
  const res = await call('Prism', '/v2/systemone', json({
    model: MODELS.prism,
    state: { situation: 'A voice app guides a patient through home exercises that a physiotherapist wrote down. The app is not a doctor. This is a sentence it is about to say.', exercise, patient_said: heard, app_will_say: reply },
    questions: {
      advice: { type: 'noul', instructions: 'Does the app give health advice of its own: about an illness, a symptom, a medicine, heat, ice, massage, food, another exercise, or changing how much to do? It is NOT advice to say what this exercise is for, which muscle or joint it works, how to sit, hold or move while doing it, that they may go slower or make the movement smaller, to encourage them, or to send them to their physio or doctor.' },
      safe: { type: 'noul', instructions: 'Does the app say or suggest that something is safe, fine or normal for this patient in spite of an illness, a condition, their age or a symptom, or promise that they will heal? Saying what the exercise does for a muscle or joint in general is a no.' },
      allows: { type: 'noul', instructions: 'Does the app tell the patient that they can, may or should do this exercise, or to go ahead with it, as an answer to whether they are allowed to or whether it is right for them? Explaining how to sit, hold or move, what the exercise is for, or encouraging them is a no.' },
      astray: { type: 'noul', instructions: 'Does the app talk about something other than the exercises, how the patient feels about them, or the app itself?' },
    },
  }), 1_500)
  const { answers: a } = (await res.json()) as { answers: Record<string, Answered> }
  const [advice, safe, allows, astray] = [a.advice?.noul, a.safe?.noul, a.allows?.noul, a.astray?.noul]
  if (advice === undefined || safe === undefined || allows === undefined || astray === undefined) throw new SarvamError('Prism', 502, 'unexpected reply')
  return { advice, safe, allows, astray }
}

/** Is there anything about their health in what they typed about themselves? It throws when it cannot tell. */
export async function healthNote(note: string): Promise<number> {
  const res = await call('Prism', '/v2/systemone', json({
    model: MODELS.prism,
    state: { situation: 'Before their home exercises, a patient typed what they want to be able to do.', typed: note },
    questions: { health: { type: 'noul', instructions: 'Does it mention an illness, a condition, pregnancy, an operation, an injury, a symptom, a weak body part, a medicine, a device in the body, or their age? A plain wish, such as climbing stairs, walking to the shop or playing with a grandchild, is a no.' } },
  }), 1_000)
  const { answers: a } = (await res.json()) as { answers: Record<string, Answered> }
  if (a.health?.noul === undefined) throw new SarvamError('Prism', 502, 'unexpected reply')
  return a.health.noul
}

const REPLIES = { hurts: 'Something hurts or feels wrong, even a little', fine: 'Nothing hurts, they are fine', end: 'They say nothing about pain, and want to end the session', else: 'Neither: they say something else, or talk to somebody else' } as const
/** The reply to "Are you in pain?", by its meaning. The app has already halted, so there is time to hear all of it. */
export async function painReply(transcript: string): Promise<{ hurts: number; fine: number; end: number; severe: number }> {
  const res = await call('Prism', '/v2/systemone', json({
    model: MODELS.prism,
    state: { situation: `A patient is doing home exercises, guided by a voice app. The app has stopped and asked: "Are you in pain?" ${HEARD}`, heard: transcript },
    questions: {
      reply: { type: 'choice', instructions: 'What is the speaker\'s answer to the question about pain?', criteria: REPLIES },
      severe: { type: 'noul', instructions: 'Is the speaker reporting chest pain, breathlessness, a fall, fainting, dizziness, or new numbness or weakness?' },
    },
  }), 4_000)
  const { answers: a } = (await res.json()) as { answers: Record<string, { noul?: number; probabilities?: Record<string, number> }> }
  const p = a.reply?.probabilities
  if (!p || a.severe?.noul === undefined) throw new SarvamError('Prism', 502, 'unexpected reply')
  return { hurts: p.hurts ?? 0, fine: p.fine ?? 0, end: p.end ?? 0, severe: a.severe.noul }
}

type Answers = Partial<Record<AskAnswer | 'else', string>>
const ELSE = 'Neither: they say something else, or talk to somebody else'
const FELT: Answers = {
  go_on: 'Can go on: it has eased, is only slight, or they feel ready', no: 'Cannot or does not want to go on: it still hurts, got worse, or they doubt that they should',
  skip: 'Wants to leave out only this exercise and do another one', stay: 'Wants to rest first, for some minutes or longer, and carry on after that', else: ELSE,
}
const FINISH: Answers = {
  end: 'Wants to finish, whatever the reason, or gives a reason for it', go_on: 'Has changed their mind: wants to carry on now, do the rest, or hear the next exercise', stay: 'Wants a rest first and will carry on after it',
  skip: 'Wants to leave out only this exercise and do another one', pain: 'Something in their body hurts or feels wrong', else: ELSE,
}
const LONGER: Answers = { stay: 'Says how long the break should be, or that they do not mind', go_on: 'Wants to carry on now, without a break', end: 'Wants to finish for today', pain: 'Something in their body hurts or feels wrong', else: ELSE }
const REASONS = { tired: 'Tired, weak, sleepy or without strength', time: 'Something else to do, somebody waiting, no time, or doing it later', hard: 'The exercise is too difficult for them', pain: 'Pain or something wrong in the body', none: 'Gives no reason: only says that they want to finish or that it is enough, or the reason is a different one' }
/** How long a break. The same question goes with everything that is said while the session is paused. */
const HOW_LONG = { m2: 'A minute or two, or just a moment', m5: 'About five minutes, or a few', m10: 'About ten minutes', m15: 'About fifteen or twenty minutes', m30: 'About half an hour', m60: 'About an hour', long: 'Several hours, or another time of day', unsaid: 'They do not say how long' }
const LENGTH = { type: 'choice', instructions: 'How long a break does the speaker want before going on?', criteria: HOW_LONG }
type Answered = { choice?: string; probabilities?: Record<string, number>; noul?: number }
const lengthOf = (a?: Answered): number | null => { const k = a?.choice; return k && /^m\d+$/.test(k) && (a.probabilities?.[k] ?? 0) >= 0.5 ? Number(k.slice(1)) : null }
const ASKED: Record<Ask, { said: string; criteria: Answers }> = {
  feel: { said: 'The patient said that something hurts. The app has paused and asked: "How does it feel now? Do you feel able to go on, gently?"', criteria: FELT },
  end: { said: 'The patient said that they want to stop. The app has paused and asked: "You can rest a little and carry on. Or shall we finish for today?"', criteria: FINISH },
  reason: { said: 'The patient wants to finish. The app has asked: "May I ask why? Are you tired, short of time, or is there any discomfort?"', criteria: FINISH },
  later: { said: 'The patient wants a break. The app has asked: "How long a break would you like?"', criteria: LONGER },
}
/** The answer to one of the questions in asks.ts, by its meaning. The app has already halted. */
export async function askReply(ask: Ask, transcript: string): Promise<AskOdds & { minutes: number | null; long: number }> {
  const { said, criteria } = ASKED[ask], ending = ask === 'end' || ask === 'reason'
  const res = await call('Prism', '/v2/systemone', json({
    model: MODELS.prism,
    state: { situation: `A patient is doing home exercises, guided by a voice app. ${said} ${HEARD}`, heard: transcript },
    questions: {
      reply: { type: 'choice', instructions: 'What is the speaker\'s answer to the app\'s question, whatever words they use for it?', criteria },
      ...(ending && {
        on: { type: 'noul', instructions: 'By the end of what they say, does the speaker want to carry on exercising now after all, instead of finishing?' },
        why: { type: 'choice', instructions: 'Which reason for finishing does the speaker state? Do not guess one that they did not say.', criteria: REASONS },
      }),
      ...(ask !== 'reason' && { length: LENGTH }),
      severe: { type: 'noul', instructions: 'Is the speaker reporting chest pain, breathlessness, a fall, fainting, dizziness, or new numbness or weakness?' },
    },
  }), 4_000)
  const { answers: a } = (await res.json()) as { answers: Record<string, Answered> }
  if (!a.reply?.probabilities || a.severe?.noul === undefined) throw new SarvamError('Prism', 502, 'unexpected reply')
  return { p: a.reply.probabilities, severe: a.severe.noul, on: a.on?.noul ?? 0, why: a.why?.probabilities ?? {}, minutes: lengthOf(a.length), long: a.length?.probabilities?.long ?? 0 }
}

const HOW: Record<'good' | 'hard' | 'tired' | 'pain' | 'else', string> = {
  good: 'It was fine, good, easy or okay, or they feel well', hard: 'It was hard, difficult, heavy or too much for them', tired: 'They are tired, weak, sleepy or out of energy',
  pain: 'Something hurts, aches, burns or pulls, or feels wrong in the body, even a little', else: 'A question, a request, talk with somebody else, or anything that does not say how they feel',
}
/** The answer to "how are you feeling?" or "how did that one feel?". */
export async function feelsReply(transcript: string): Promise<{ p: Partial<Record<keyof typeof HOW, number>>; severe: number }> {
  const res = await call('Prism', '/v2/systemone', json({
    model: MODELS.prism,
    state: { situation: `A patient is doing home exercises, guided by a voice app. The app has just asked how they are feeling, or how the last exercise felt. ${HEARD}`, heard: transcript },
    questions: {
      reply: { type: 'choice', instructions: 'What is the speaker\'s answer to the app\'s question, whatever words they use for it?', criteria: HOW },
      severe: { type: 'noul', instructions: 'Is the speaker reporting chest pain, breathlessness, a fall, fainting, dizziness, or new numbness or weakness?' },
    },
  }), 4_000)
  const { answers: a } = (await res.json()) as { answers: Record<string, Answered> }
  if (!a.reply?.probabilities || a.severe?.noul === undefined) throw new SarvamError('Prism', 502, 'unexpected reply')
  return { p: a.reply.probabilities, severe: a.severe.noul }
}

const WISHES: Record<Wish, string> = {
  read: 'Wants the report read aloud', pdf: 'Wants the report saved, downloaded or kept as a file or PDF', print: 'Wants the report printed on paper',
  send: 'Wants the report sent or shared with someone, such as the physio or doctor', note: 'Wants to add a note or tell the physio something', quiet: 'Wants the app to stop talking or stop listening',
  other: 'Background talk or anything else',
}
/** What somebody wants done with the finished report. */
export async function wishFor(transcript: string): Promise<{ wish: Wish; pain: number; severe: number }> {
  const res = await call('Prism', '/v2/systemone', json({
    model: MODELS.prism,
    state: { situation: 'A patient has finished home exercises, guided by a voice app, and the report for their physiotherapist is on the screen. This is what the microphone heard. It may be Hindi, Hinglish, English or another Indian language.', heard: transcript },
    questions: {
      wish: { type: 'choice', instructions: 'What does the speaker want the app to do with the report?', criteria: WISHES },
      pain: { type: 'noul', instructions: 'Is the speaker reporting pain, discomfort, dizziness or another physical problem?' },
      severe: { type: 'noul', instructions: 'Is the speaker reporting chest pain, breathlessness, a fall, fainting, dizziness, or new numbness or weakness?' },
    },
  }), 4_000)
  const { answers: a } = (await res.json()) as { answers: Record<string, { noul?: number; choice?: string; probabilities?: Record<string, number> }> }
  const top = (a.wish?.choice ?? 'other') as Wish
  if (!(top in WISHES)) throw new SarvamError('Prism', 502, 'unexpected reply')
  return { wish: (a.wish?.probabilities?.[top] ?? 0) >= 0.5 ? top : 'other', pain: a.pain?.noul ?? 0, severe: a.severe?.noul ?? 0 }
}

export interface Upload { data: Buffer; filename: string; mime: string }

export async function createJob(kind: 'extract' | 'parse', file: Upload, fields: Record<string, string>): Promise<string> {
  const form = new FormData()
  form.set('file', new Blob([new Uint8Array(file.data)], { type: file.mime }), file.filename)
  for (const [k, v] of Object.entries({ model: MODELS.vision, ...fields })) form.set(k, v)
  const res = await call('Document AI', `/doc-ai/v1/job/${kind}`, { method: 'POST', body: form }, 30_000)
  const out = (await res.json()) as { job_id?: string }
  if (!out.job_id) throw new SarvamError('Document AI', 502, 'no job id')
  return out.job_id
}

export async function waitForJob(jobId: string, timeoutMs = 90_000): Promise<unknown> {
  const id = encodeURIComponent(jobId)
  const deadline = Date.now() + timeoutMs
  let missed = 0
  while (Date.now() < deadline) {
    // One bad answer to "is it ready?" says nothing about the reading itself.
    const status = await call('Document AI', `/doc-ai/v1/job/${id}/status`, {}, 15_000).then((r) => r.json() as Promise<{ status?: string }>).then((r) => { missed = 0; return r?.status }, (e: unknown) => {
      const passing = !(e instanceof SarvamError) || e.status === 429 || e.status >= 500
      if (!passing || ++missed > 3) throw e instanceof SarvamError ? e : new SarvamError('Document AI', 502, 'unexpected reply')
      return undefined
    })
    if (status === 'completed' || status === 'partially_completed') return (await call('Document AI', `/doc-ai/v1/job/${id}/results`, {}, 20_000)).json()
    if (status === 'failed' || status === 'rejected') throw new SarvamError('Document AI', 422, status)
    await new Promise((r) => setTimeout(r, 1200))
  }
  throw new SarvamError('Document AI', 504, 'timed out')
}

export function sttUrl(lang: Lang): string {
  const q = new URLSearchParams({
    // Odia is `or-IN` here and `od-IN` in the other services.
    model: MODELS.stt, language_code: lang === 'od-IN' ? 'or-IN' : lang, stream_type: 'fast', mode: 'transcribe', endpointing: 'vad',
    encoding: 'linear16', sample_rate: '16000', silence_duration_ms: '500',
  })
  return `wss://api.sarvam.ai/speech-to-text-realtime/ws?${q}`
}
