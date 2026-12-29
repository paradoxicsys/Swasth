import { useCallback, useEffect, useRef, useState } from 'react'
import { demoFor } from '../shared/moves.ts'
import { alsoLost, type Angle, angleOf, type AngleWish, turnsTo } from '../shared/angles.ts'
import { asksHow, awaitsStart, breakOver, inBreak, createSession, current, greeting, hasHurt, nextUp, restOffered, mayAdvise, reduce, stateOf, suspend, type Session, type SessionEvent, type Via } from '../shared/engine.ts'
import { BargeIn } from '../shared/bargein.ts'
import { cameraMove, cuesOf, FormTracker, limitsOf, VIEW_CUES, ViewCheck, viewOf, type Cue, type FormCue, type Point, type Seen, type View } from '../shared/form.ts'
import { ProposedChecks } from '../shared/checks.ts'
import { limitsFor, WarmUp, type Limits } from '../shared/range.ts'
import { turned, type World } from '../shared/turn.ts'
import { Coach } from '../shared/coach.ts'
import { frameOf, type Frame } from '../shared/record.ts'
import { contextOf, NO_PROFILE, TURNS, type Profile, type Turn } from '../shared/context.ts'
import { byTouch, cueClips, placePrompts, promptsFor, render, urgentPrompts } from '../shared/lines.ts'
import { VoiceRouter, type Routed } from '../shared/router.ts'
import { minutesIn, type AskReply, type FeelsReply } from '../shared/asks.ts'
import { isSafetyIntent, onlyYes, phraseFor, type PainReply } from '../shared/safety.ts'
import { breakFor, choose, clearlyTheirs, FEELS_TO_APP, firstBreak, fromBreak, moreBreak, nextBreak, onlyFeels, spokenAt, stillHalts, stillWanted, TALKS, type Moment } from '../shared/reply.ts'
import type { Classification, Intent, Lang, Plan, Sounds, SttMessage } from '../shared/types.ts'
import { Mic, MIC_SOUND, Speaker, type MicStatus } from './audio.ts'
import { Camera, type CameraStatus } from './camera.ts'
import { leaveVoice } from './useReportVoice.ts'
import { agreedName } from '../shared/library.ts'

export const DEBUG = new URLSearchParams(location.search).has('debug')
/** Messages that must be heard in full, whatever noise there is. */
const URGENT = new Set(['pain', 'severe'])
const SEES = new Set<Session['phase']>(['ready', 'exercising', 'holding'])
/** The view has to stay good this long before the exercise is explained. */
const GOOD_MS = 1500
/** At an angle: this long to turn, before it goes on anyway. */
const ANGLE_MS = 6000
/** A cue older than this is about something that has passed. */
const WAITS_MS = 3500
/** No answer from the camera for this long is like not being in the picture. */
const BLIND_MS = 1500
/** After the rest has been announced. */
const CHECK_IN_MS = 1500
/** "आगे से दिखाओ" holds the word for "next". Together with an angle, none of these moves on. */
const STAYS = new Set<Intent>(['repeat', 'next', 'previous'])
/** How long the word about a small movement stays, to be read. */
const NEAR_MS = 2000
/** They have been asked to move into the picture. After this long the voice guides them where they are, and does not ask again. */
const STAYS_MS = 15_000
/** One good picture is not yet being seen. */
const SETTLED_MS = 2000
/** The app's own pauses wait this long for a sentence to end. */
const FINISH_MS = 5000
/** Longest wait for the answer about the microphone. The buttons work meanwhile. */
const MIC_MS = 10_000
/** The server writes a reply and then checks it, and that can take longer than a reading of one sentence. */
const CHAT_MS = 7000
const TIMED = new Set<Session['phase']>(['exercising', 'holding', 'resting'])
const CHECKS = new Set<Session['phase']>(['placing', 'instructing', 'ready', 'resting', 'paused'])
/** Body points kept for tuning, with ?debug=1 only: about two minutes. Never pictures. */
const KEEP = 1500
const post = <T,>(path: string, body: unknown, ms = 5000): Promise<T> =>
  fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) })
    .then((r) => (r.ok ? (r.json() as Promise<T>) : Promise.reject(new Error())))
const meaningOf = (text: string, s: Session, lang: Lang, moment: string) => post<Classification>('/api/classify', {
  text, moment, exercises: s.exercises.slice(0, 40).map((e, i) => { const own = agreedName(e, lang, s.teach); return { name: [e.name, own !== e.name && own].filter(Boolean).join(', ').slice(0, 200), state: stateOf(s, i) } }),
})
/** Answers worth remembering in a conversation. Counts and cues are not. */
const TOLD = new Set(['hello', 'how', 'good', 'hard', 'tired', 'unclear', 'reply', 'side', 'left', 'not_on_sheet', 'cannot_answer', 'upcoming', 'why'])
/** The next number may take its place. Anything longer is said to the end. */
const NUMBER = /^\S{1,12}$/u
const isViewCue = (cue: Cue) => (VIEW_CUES as readonly string[]).includes(cue)
/** `on`: the server lets the voice hold a conversation. */
export interface Talk { on: boolean; profile: Profile }
export interface DebugRow { heard: string; result: string; ms: number | null }

/** Connects the engine to the speaker, the microphone and the clock. The engine makes every decision. */
export function useSession(plan: Plan, lang: Lang, sarvam: boolean, figures: string[], earlier?: Session, talk: Talk = { on: false, profile: NO_PROFILE }, sounds: Sounds = 'woman') {
  /** The language the user picked. It stays the same for the whole session, whatever language they speak. */
  const tongue = useRef(lang)
  const [session, setSession] = useState(() => (earlier ? suspend(earlier) : createSession(plan, figures)))
  /** On a real sheet, only the user knows whether our figure is their exercise. Without a yes we neither teach it nor judge it. */
  const follows = useCallback((s: Session) => cameraMove(current(s), DEBUG, figures.includes(current(s).id)), [figures])
  /** What the camera could say about this exercise, so that the few words come at once. */
  const cueClipsFor = useCallback((s: Session) => { const move = follows(s); return move ? cueClips(cuesOf(move), tongue.current) : [] }, [follows])
  const [mic, setMic] = useState<MicStatus>('off')
  const listens = useRef(false)
  const checkIn = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  listens.current = mic === 'listening'
  /** False without a microphone: then no line may ask for a word to be said. */
  const voiced = useRef(false)
  const aloud = useCallback((text: string) => (voiced.current ? text : byTouch(text)), [])
  const [backupVoice, setBackupVoice] = useState(!sarvam)
  const [awake, setAwake] = useState(true)
  const [debug, setDebug] = useState<DebugRow[]>([])
  const [heard, setHeard] = useState<string | null>(null)
  const loud = useRef(0)
  /** Everything the user has said or tapped, counted, so that a slow answer can be told from a wanted one. */
  const turn = useRef(0)
  /** The turn of the newest thing that was obeyed or tapped. Words that turn out to mean nothing are not in it. */
  const obeyed = useRef(0)
  const obey = (which = turn.current) => { obeyed.current = Math.max(obeyed.current, which) }
  /** The last few things said by either side. Kept only here, and gone with the page. */
  const turns = useRef<Turn[]>([])
  const remember = (who: Turn['who'], text: string) => { turns.current = [...turns.current, { who, text: text.slice(0, 700) }].slice(-TURNS) }
  /** The app's own last few sentences, to tell them from the user's. */
  const lately = useRef<string[]>([])
  /** When a voice that was not our speaker was last heard. */
  const voiceAt = useRef(-Infinity)
  const [thinking, setThinking] = useState(false)
  const busy = useRef(false)
  busy.current = thinking
  const talkRef = useRef(talk)
  talkRef.current = talk
  /** Which place the user was last shown for the camera. */
  const placedFor = useRef<View | null>(null)
  /** The voice waits for the microphone, so nobody answers the phone's question while the exercise is explained. */
  const soon = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const live = useRef(session)
  const speaker = useRef<Speaker | null>(null)
  const micRef = useRef<Mic | null>(null)
  const router = useRef(new VoiceRouter())
  const bargeIn = useRef(new BargeIn())
  const utteranceFrom = useRef<number | null>(null)
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>('off')
  const camera = useRef<Camera | null>(null)
  /** What has been said about form in this set. A pause does not make it forget. */
  const coach = useRef<{ key: string; coach: Coach } | null>(null)
  /** Only with ?debug=1: how far this person goes in slow repetitions before they press Start. None of it comes off the sheet. */
  const warm = useRef<{ index: number; up: WarmUp; limits: Limits | null } | null>(null)
  /** A cue for right after what is being said. */
  const waiting = useRef<{ ev: SessionEvent; at: number } | null>(null)
  /** When the camera last gave an answer, in the clock of the page. */
  const answered = useRef(0)
  const tracker = useRef<{ key: string; form: FormTracker } | null>(null)
  const checker = useRef<{ index: number; check: ViewCheck } | null>(null)
  const [seeing, setSeeing] = useState<Seen['view'] | null>(null)
  /** Not quite side-on, but it can be counted like that. */
  const [angled, setAngled] = useState(false)
  /** A movement was just too small to count. */
  const [near, setNear] = useState(false)
  const nearly = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [noticing, setNoticing] = useState<{ view: Seen['view']; live: FormCue | null } | null>(null)
  const talking = useRef(false)
  const points = useRef<Frame[]>([])
  /** The exercise in which the camera has asked them to move, and since when they have been badly or well seen. Once for each exercise. */
  const placeAsked = useRef<{ index: number; bad: number | null; good: number | null } | null>(null)
  /** The exercise that goes on without the camera, because they stayed where they are. */
  const [blind, setBlind] = useState<number | null>(null)
  const unseen = useRef(false)
  const waited = useRef(0)
  const [reading, setReading] = useState('')

  const dispatch = useCallback((ev: SessionEvent) => {
    const before = live.current
    const next = reduce(before, ev, Date.now())
    if (next === before) return
    live.current = next
    setSession(next)
    if (next.seq === before.seq) return
    const { seq, line } = next, said = turn.current
    talking.current = !!line
    if (!line) return speaker.current?.stop()
    speaker.current?.pace(next.pace)
    lately.current = [...lately.current, aloud(render(line, current(next), tongue.current, next.teach))].slice(-4)
    if (TOLD.has(line.kind)) remember('app', render(line, current(next), tongue.current, next.teach))
    void speaker.current?.say(aloud(render(line, current(next), tongue.current, next.teach)), URGENT.has(line.kind) || line.kind === 'feel').then((finished) => {
      if (live.current.seq === seq && finished) talking.current = false
      if (finished) dispatch({ type: 'SPEECH_DONE', seq })
      // Once the rest has been announced, the one thing that was never put right.
      // It is about the set that has just ended, and never about another exercise.
      const { phase, seq: now, index, set } = live.current, late = finished && now === seq && phase === 'resting' && coach.current?.key === `${index}:${set - 1}` ? coach.current.coach.between() : null
      if (late) dispatch({ type: 'CAMERA_CUE', cue: late, between: true })
      // One thing at a time, and only somebody who can be heard is asked.
      // They may be about to speak themselves, so it waits a moment, and then only asks into silence.
      else if (finished && now === seq && phase === 'resting') {
        clearTimeout(checkIn.current)
        checkIn.current = setTimeout(() => { if (live.current.seq === seq && listens.current && !talking.current && !bargeIn.current.someone && turn.current === said) dispatch({ type: 'CHECK_IN' }) }, CHECK_IN_MS)
      }
      // A cue that came together with a number or with "hold" has waited for it.
      const next = waiting.current
      waiting.current = null
      if (next && finished && now === seq && performance.now() - next.at < WAITS_MS && mayAdvise(live.current)) dispatch(next.ev)
    })
    if (next.index !== before.index || before.seq === 0) {
      const sets = Object.values(next.progress).reduce((n, p) => n + p.sets_done, 0), now = current(next)
      const upcoming = [now, next.exercises[nextUp(next) ?? -1]].filter((e) => !!e).flatMap((e) => promptsFor(e, tongue.current, { done: e === now ? sets : sets + (now.sets ?? 1), teach: next.teach.includes(e.id), watched: !!camera.current, first: e === next.exercises[0] })).map(aloud)
      void speaker.current?.prepare([...(camera.current ? cueClipsFor(next) : []), ...upcoming])
    }
  }, [])

  const command = useCallback((intent: Intent, via: Via = 'touch', phrase?: string) => dispatch({ type: 'INTENT', intent, via, ...(phrase && { phrase }) }), [dispatch])

  /** Before an exercise that needs the camera somewhere else, say where. Once for each place, unless the user asks. */
  const toPlace = useCallback((again = false) => {
    const s = live.current, move = follows(s)
    if (!camera.current || !move || s.seq === 0 || greeting(s)) return
    const view = viewOf(move)
    if (!again && (placedFor.current === view || !(s.phase === 'instructing' || s.phase === 'ready'))) return
    placedFor.current = view
    dispatch({ type: 'PLACE', view })
  }, [dispatch, follows])
  const begin = useCallback(() => {
    if (live.current.seq > 0) return
    clearTimeout(soon.current)
    dispatch({ type: 'START', greet: listens.current })
    toPlace()
  }, [dispatch])

  /** The exercise whose figure is seen from its second angle. Every exercise begins with the usual one. */
  const [turnedAt, setTurnedAt] = useState<number | null>(null)
  const turnedNow = useRef<number | null>(null)
  const seeFrom = useCallback((wish: AngleWish): Angle | null => {
    const s = live.current, move = figures.includes(current(s).id) ? demoFor(current(s)) : null
    if (!move) return null
    const on = turnsTo(move.id, wish, turnedNow.current === s.index)
    setTurnedAt((turnedNow.current = on ? s.index : null))
    return angleOf(move.id, on)
  }, [figures])

  const painReplies = useRef(0)
  const spokenIn = useRef<({ utterance: number } & ReturnType<typeof spokenAt>) | null>(null)
  /** `typed`: from the debug box, so there was no voice to hear. */
  const hear = useCallback((m: SttMessage, typed = false) => {
    if (m.type === 'ready') spokenIn.current = null
    if (m.type === 'speech_start') utteranceFrom.current = performance.now()
    const sp = speaker.current
    // People answer "are you in pain?" at once, in the question's own words. Only what is sounding now can be its echo.
    const asking = live.current.asking_pain || !!live.current.ask
    // The whole sentence can arrive after the prompt has carried on, so a voice heard during it counts as well.
    const someone = bargeIn.current.someone || (m.type === 'final' && utteranceFrom.current !== null && voiceAt.current >= utteranceFrom.current)
    const out = router.current.route(m, (asking ? sp?.text : sp?.echo) ?? null, live.current, someone, asking ? null : sp?.before)
    // A halting word pauses at once, but the sentence was said in the middle of whatever went on before it.
    if ('utterance' in m && spokenIn.current?.utterance !== m.utterance) spokenIn.current = { utterance: m.utterance, ...spokenAt(live.current) }
    const note = (result: string) => {
      if (!DEBUG || !('text' in m)) return
      const ms = utteranceFrom.current === null ? null : Math.round(performance.now() - utteranceFrom.current)
      setDebug((d) => [{ heard: m.text, result, ms }, ...d].slice(0, 30))
    }
    if (!out) return m.type === 'final' ? note('ignored: our own voice, or already handled') : undefined
    if ('handled' in out) return m.type === 'final' ? note('already handled') : undefined
    // "You can rest for a moment if you like." "Yes."
    const plainYes = m.type === 'final' && ('classify' in out || ('event' in out && out.event.type === 'INTENT' && out.event.intent === 'resume')) && onlyYes(m.text)
    // "Your break is over. Shall we go on?" "ಹೌದು." A yes alone has no context for the model.
    if (plainYes && breakOver(live.current)) { turn.current++; obey(); setHeard(m.text); note('yes, after the break'); return command('resume', 'voice') }
    // "Say start when you are ready." "हाँ जी।" Only when it cannot be our own voice.
    if (plainYes && awaitsStart(live.current) && !('safetyOnly' in out)) { turn.current++; obey(); setHeard(m.text); note('yes, to begin'); return command('resume', 'voice') }
    if (plainYes && restOffered(live.current, Date.now())) { turn.current++; obey(); setHeard(m.text); note('yes to a rest'); return command('pause', 'voice') }
    // "समझ नहीं आ रहा, साइड से दिखाओ": the figure turns at once. The sentence is still read for pain below, and for nothing else.
    const resting = inBreak(live.current)
    const wish = !resting && m.type === 'final' && ('classify' in out || ('event' in out && out.event.type === 'INTENT' && STAYS.has(out.event.intent))) ? out.angle : null
    const seen = wish && seeFrom(wish)
    if (seen && 'text' in m) {
      setHeard(m.text)
      note(`angle: ${wish}`)
      turn.current++
      obey()
      dispatch({ type: 'ANGLE', seen, lost: ('event' in out && out.event.type === 'INTENT' && out.event.intent === 'repeat') || ('word' in out && out.word === 'repeat') || (!('safetyOnly' in out) && alsoLost(m.text)) })
      if ('event' in out && out.ask === undefined) return
    }
    if ('event' in out && !seen) {
      turn.current++
      obey()
      setThinking(false)
      dispatch(out.event)
      if (out.event.type === 'INTENT' && 'text' in m) setHeard(m.text)
      note(out.event.type === 'INTENT' ? out.event.intent : out.event.type)
      if (out.ask === undefined) return
    }
    if ('pain' in out) {
      obeyed.current = ++turn.current
      const mine = ++painReplies.current
      const answered = (answer: PainReply) => {
        note(`pain: ${answer}`)
        // "It is my chest" matters even if a button was pressed meanwhile.
        if (answer === 'severe') return command('severe_symptom', 'model')
        // "No, I'm fine. Actually, it does hurt" can arrive as two replies. Pain always counts, a "no" only if nothing was said after it.
        if (answer === true && !live.current.asking_pain) return command('pain_or_problem', 'model')
        if (!live.current.asking_pain || (answer !== true && mine !== painReplies.current)) return
        if (answer === 'stop') return command('stop', 'model')
        if (answer === null) return talking.current ? undefined : command('repeat', 'model')
        dispatch({ type: 'PAIN_ANSWER', pain: answer, via: 'voice' })
      }
      const byWords: PainReply = out.answer === 'yes' ? true : out.answer === 'no' ? false : out.answer
      if (!sarvam) return answered(byWords)
      void post<{ answer: PainReply }>('/api/pain-reply', { text: out.pain }).then((r) => r.answer, () => byWords).then(answered)
      return
    }
    if ('reply' in out) {
      obeyed.current = ++turn.current
      const mine = ++painReplies.current, { to } = out
      const answered = (answer: AskReply, minutes: number | null = null) => {
        note(`${to}: ${answer}${minutes ? `, ${minutes} min` : ''}`)
        // Pain counts however late it is known. Anything else only while this is still the question, and nothing was said after it.
        if (answer === 'severe') return command('severe_symptom', 'model')
        if (live.current.ask !== to) return answer === 'pain' ? command('pain_or_problem', 'model') : undefined
        if (answer !== 'pain' && mine !== painReplies.current) return
        // "I do not mind how long" gets five minutes.
        if ((answer === 'stay' || answer === null) && (minutes || (answer && to === 'later'))) return dispatch({ type: 'BREAK', minutes: minutes ?? 5, via: 'voice' })
        if (answer === null) return talking.current ? undefined : command('repeat', 'model')
        dispatch({ type: 'ANSWER', to, answer, via: 'voice' })
      }
      const alone = () => answered(out.answer, to === 'later' ? minutesIn(out.reply) : null)
      if (!sarvam || out.plain) return alone()
      setThinking(true)
      void post<{ answer: AskReply; minutes: number | null }>('/api/ask-reply', { text: out.reply, ask: to }).then((r) => answered(r.answer, r.minutes), alone).finally(() => { if (mine === painReplies.current) setThinking(false) })
      return
    }
    // It has halted already. Now find out if the sentence said more, such as where it hurts.
    const heardAll: Extract<Routed, { classify: string }> = 'event' in out ? { classify: out.ask!, word: out.word, halted: true, ...(out.safetyOnly && { safetyOnly: true as const }), ...(out.by && { by: out.by }) } : out
    if (!sarvam) {
      if (seen) return
      if (heardAll.word) command(heardAll.word, 'voice')
      return note(heardAll.word ?? 'no keyword')
    }
    const now = live.current
    const then: Moment = { turn: ++turn.current, index: now.index, set: now.set }
    const asked = performance.now(), { moment, paused } = spokenIn.current ?? { ...spokenAt(now), paused: false }
    // Our own count can sound just as they finish, which hides that they spoke. So look at the whole sentence.
    const theirs = (typed || voiceAt.current >= (utteranceFrom.current ?? Infinity)) && clearlyTheirs(heardAll.classify, lately.current)
    // What came before this sentence. It becomes part of the conversation only if it was meant for us.
    const before = turns.current
    // They may be answering "how did that one feel?". Both are asked at once, so that a question or a command is still understood.
    const feels = asksHow(now) && !heardAll.halted ? post<{ answer: FeelsReply }>('/api/feels', { text: heardAll.classify }).then((r) => r.answer, () => null) : null
    // In a break nobody is waiting for an answer.
    if (!resting) setThinking(true)
    const late = () => { const is = !stillWanted(then, obeyed.current, live.current); if (is) note('too late'); return is }
    const unclear = () => { if (then.turn === turn.current && !late()) dispatch({ type: 'UNCLEAR' }) }
    void (async () => {
      const c = await meaningOf(heardAll.classify, now, tongue.current, moment).catch(() => null)
      note(c ? `Prism: ${c.intent} ${JSON.stringify(c.probabilities)}` : 'Prism unavailable')
      // The angle has been answered already. What is left to find in that sentence is pain, or a wish to pause.
      const meant = seen ? choose(c, false, true) : choose(c, talkRef.current.on && TALKS.includes(tongue.current), !!heardAll.safetyOnly, heardAll.word ?? (c ? undefined : heardAll.unread), theirs, paused)
      const what = resting ? fromBreak(meant, c) : meant
      // "I will carry on in half an hour": the app keeps the time.
      // In a pause a halting word has halted nothing, so "did you turn off the gas?" must not become a wish for a break.
      const wants = c && moment === 'paused' ? c.intent : meant && 'intent' in meant ? meant.intent : null
      const rest = (heardAll.safetyOnly && !theirs) || live.current.seq === 0 ? null : resting ? moreBreak(wants, c?.minutes, c) : moment !== 'paused' ? firstBreak(wants, c?.minutes) : live.current.phase !== 'paused' ? null : (breakOver(now) ? nextBreak : breakFor)(wants, c?.minutes)
      if (rest) { if (late()) return; obey(then.turn); return dispatch({ type: 'BREAK', minutes: rest, via: 'voice' }) }
      const how = await feels
      if (how) note(`feels: ${how}`)
      const serious = what && 'intent' in what && isSafetyIntent(what.intent)
      // Pain counts however late it is known. A command or a question in the same sentence comes before small talk.
      if (how === 'severe') return command('severe_symptom', 'model')
      if (how === 'pain' && !serious) return command('pain_or_problem', 'model')
      if (how && how !== 'pain' && !seen && (c?.probabilities.to_app ?? 0) >= FEELS_TO_APP && onlyFeels(how, what, heardAll.classify, heardAll.word)) { if (late()) return; obey(then.turn); return dispatch({ type: 'FEELS', how }) }
      if (!what) {
        note(heardAll.safetyOnly ? 'ignored: may be our own voice' : 'ignored: not meant for the app')
        // It sounded as if it was for us. Say once that it was not understood, instead of nothing.
        // When the meaning could not be looked up, it may have been pain. Nobody is kept moving on a sentence that was never read.
        if (!c && !heardAll.safetyOnly && (live.current.phase === 'exercising' || live.current.phase === 'holding') && !late()) { obey(then.turn); return command('pause', 'model') }
        if ((c ? c.talk : true) && !seen && !heardAll.safetyOnly) unclear()
        return
      }
      // A slow answer to anything but pain is out of date once the user or the session has moved on.
      const pain = 'intent' in what && (what.intent === 'severe_symptom' || what.intent === 'pain_or_problem' || what.intent === 'possible_pain')
      // After a pain stop nothing goes on, but they can still ask for the report.
      const ends = 'intent' in what && what.intent === 'stop' && now.phase === 'pain_stopped' && live.current.phase === 'pain_stopped' && then.turn === turn.current
      // Somebody talking in the room must not make a "stop" too late. Only a newer command or tap does.
      const halts = 'intent' in what && (what.intent === 'stop' || what.intent === 'pause') && stillHalts(then.turn, obeyed.current, live.current)
      if (!pain && !ends && !halts && late()) return
      if ('intent' in what) obey(then.turn)
      if ('intent' in what && what.intent === 'go_to' && c?.target != null) return dispatch({ type: 'GO_TO', index: c.target, via: 'model' })
      if ('intent' in what) return command(what.intent, 'model', what.intent === 'question' && c?.topic ? phraseFor(c.topic) : undefined)
      // A health question is not part of what the model is told, or it comes back to it in its next answers.
      if ('fixed' in what) { obey(then.turn); note(what.fixed); return dispatch({ type: 'FIXED', kind: what.fixed }) }
      remember('user', heardAll.classify)
      const { reply: text, refer } = await post<{ reply: string | null; refer: boolean }>('/api/chat', { text: heardAll.classify, lang: tongue.current, context: contextOf(now, tongue.current), profile: talkRef.current.profile, turns: before }, CHAT_MS).catch(() => ({ reply: null, refer: false }))
      if (late()) return
      if (text || refer) obey(then.turn)
      if (text) dispatch({ type: 'REPLY', text, refer })
      // What the model wrote was advice, and nobody hears it.
      else if (refer) dispatch({ type: 'FIXED', kind: 'ask_physio' })
      else if (what.otherwise) command(what.otherwise, 'model', what.otherwise === 'question' && c?.topic ? phraseFor(c.topic) : undefined)
      else unclear()
      note(text ? `answered in ${Math.round(performance.now() - asked)} ms` : 'no reply could be spoken')
    })().finally(() => { if (turn.current === then.turn) setThinking(false) })
  }, [begin, command, dispatch, sarvam])

  const level = useCallback((now: number) => {
    loud.current = now
    const sp = speaker.current
    if (bargeIn.current.someone) voiceAt.current = performance.now()
    const act = bargeIn.current.frame(now, sp?.playing ?? null, !URGENT.has(live.current.line?.kind ?? '') && !sp?.tone, sp?.ducks === false ? 3 : 1)
    if (act === 'hold') sp?.hold()
    if (act === 'release') sp?.release()
  }, [])

  // Shown briefly, so the user knows which words were understood.
  useEffect(() => {
    if (heard === null) return
    const id = setTimeout(() => setHeard(null), 2500)
    return () => clearTimeout(id)
  }, [heard])
  const pulse = useCallback(() => ({ loud: loud.current, speaking: !!speaker.current?.speaking }), [])

  /** The camera only reports. The engine decides whether anything may be counted or said. */
  const watch = useCallback((p: Point[] | null, aspect: number, at: number, took: number, world: World[] | null) => {
    answered.current = performance.now()
    const turn = turned(world)
    const s = live.current
    const move = follows(s), { side } = current(s)
    const note = (view: Seen['view'], cue: FormCue | null) => {
      if (camera.current) camera.current.fault = !!cue
      setNoticing((was) => (was?.view === view && was.live === cue ? was : { view, live: cue }))
    }
    // Before the counting starts, and while paused, only show whether the camera sees enough.
    if (move && CHECKS.has(s.phase)) {
      if (checker.current?.index !== s.index) checker.current = { index: s.index, check: new ViewCheck(move, side) }
      const view = checker.current.check.frame(p, aspect, at, turn)
      setSeeing(view)
      setAngled(view === 'sideways' && checker.current.check.countable)
    } else if (checker.current) { checker.current = null; setSeeing(null); setAngled(false) }
    unseen.current = false
    if (!move || !SEES.has(s.phase) || s.seq === 0) { tracker.current = null; if (camera.current) camera.current.fault = false; return setNoticing(null) }
    // Moving and holding are one set, so nothing is forgotten between them.
    const key = `${s.index}:${s.set}:${s.phase === 'ready'}`, set = `${s.index}:${s.set}`
    if (coach.current?.key !== set) coach.current = { key: set, coach: new Coach(coach.current?.key.startsWith(`${s.index}:`) ? coach.current.coach.told_so_far() : undefined) }
    if (tracker.current?.key !== key) tracker.current = { key, form: new FormTracker(move, side, tracker.current?.form, coach.current!.coach, warm.current?.index === s.index ? warm.current.limits : null, DEBUG ? new ProposedChecks(move) : null) }
    // In a hold, and until they are back from it, what matters is whether they are still in the position.
    const holding = s.watching && (s.phase === 'holding' || (s.phase === 'exercising' && s.cue === 'return'))
    const free = !talking.current && !bargeIn.current.someone
    const out = tracker.current.form.frame(p, aspect, at, free, holding, free && mayAdvise(s), turn)
    // At a slight angle it still counts. Then they are seen: turning is asked for once, and the screen does not go on about it.
    const counts = out.angle !== null
    note(counts && s.phase !== 'ready' ? 'ok' : out.view, s.phase === 'ready' ? null : out.live)
    const today = DEBUG ? limitsOf(move) : null
    if (today && s.phase === 'ready' && s.set === 1 && out.angle !== null) {
      if (warm.current?.index !== s.index) warm.current = { index: s.index, up: new WarmUp(today), limits: null }
      const w = warm.current
      if (!w.limits) { w.up.add(at, out.angle); const range = w.up.result(); if (range) w.limits = limitsFor(range, today) }
    }
    unseen.current = !counts
    const once = placeAsked.current?.index === s.index ? placeAsked.current : null
    if (once && counts) { once.good ??= at; if (at - once.good >= SETTLED_MS) once.bad = null }
    else if (once) { once.good = null; once.bad ??= at; if (at - once.bad >= STAYS_MS && !talking.current && !holding) setBlind(s.index) }
    // Leaving a hold is the engine's business: it keeps the time and asks them back.
    // Guided by the voice alone, so the camera neither counts nor asks. The screen still shows what it needs.
    if (!s.watching) return
    const { seq } = live.current
    if (out.reached) dispatch({ type: 'CAMERA_REACHED', ago: out.arrived })
    if (out.hold) dispatch({ type: 'CAMERA_HOLD', ...out.hold })
    if (out.rep) dispatch({ type: 'CAMERA_REP', quiet: talking.current && !NUMBER.test(lately.current.at(-1) ?? '') })
    if (out.small) {
      const before = live.current
      dispatch({ type: 'CAMERA_SMALL', aloud: out.small === 'clear' && !talking.current && !bargeIn.current.someone, fine: coach.current.coach.smallerIsFine, rested: coach.current.coach.offeredRest })
      // The coach has to know, or it offers the same rest again.
      const { line } = live.current
      if (live.current.seq !== before.seq && line?.kind === 'small' && line.n > 0) coach.current.coach.heard(line.n === 2 ? 'rest' : 'smaller')
      // The engine decides whether it was the time for one. Lying down nobody sees the screen, so there is a soft sound too.
      // After pain nobody is shown or played "a little more".
      if (live.current !== before && !hasHurt(live.current)) {
        clearTimeout(nearly.current)
        setNear(true)
        nearly.current = setTimeout(() => setNear(false), NEAR_MS)
        if (viewOf(move) === 'floor' && !talking.current && !bargeIn.current.someone) void speaker.current?.soft()
      }
    }
    // A few words while they move. Before the start there is time for the whole sentence about where to stand.
    // Where to stand is asked once for each exercise.
    const asksPlace = !!out.cue && isViewCue(out.cue)
    // The whole sentence is said once in a session. After that two or three words do.
    const again = asksPlace && placeAsked.current !== null
    if (asksPlace && !once) placeAsked.current = { index: s.index, bad: at, good: null }
    if (out.cue && !(asksPlace && once)) {
      const ev: SessionEvent = { type: 'CAMERA_CUE', cue: out.cue, ...((out.step || again || s.phase !== 'ready') && { step: out.step ?? 'short' }) }
      // "Too fast" and "better" come with the number of a repetition. The number is said first.
      if (live.current.seq !== seq && live.current.line) waiting.current = { ev, at: performance.now() }
      else dispatch(ev)
    }
    if (!DEBUG) return
    setReading(`${move} ${out.view} ${out.angle === null ? '-' : Math.round(out.angle)}° ${Math.round(took)} ms${warm.current?.limits ? ` counts from ${Math.round(warm.current.limits.work)}°` : ''}${out.proposed?.length ? ` proposed: ${out.proposed.join(', ')}` : ''}`)
    if (out.rep) setDebug((d) => [{ heard: `camera: rep ${live.current.seen}`, result: out.faults?.join(', ') || 'nothing noticed', ms: null }, ...d].slice(0, 30))
    points.current.push(frameOf({ t: at, aspect, move, side, phase: s.phase, set: key, holding, turn, limits: warm.current?.index === s.index ? warm.current.limits : null }, p))
    if (points.current.length > KEEP) points.current.shift()
  }, [dispatch, follows])
  const closeCamera = useCallback(() => { coach.current = null; camera.current?.stop(); camera.current = null; setCameraStatus('off'); setNoticing(null); setSeeing(null); setAngled(false); dispatch({ type: 'CAMERA_FOLLOWS', on: false }) }, [dispatch])
  /** Must run inside a tap. Turning the camera on can take the microphone away on some phones. */
  const openCamera = useCallback(() => {
    camera.current?.stop()
    const { exercises, index, teach } = live.current
    void speaker.current?.prepare([...cueClipsFor(live.current), ...placePrompts(tongue.current), ...exercises.slice(index, index + 2).flatMap((e) => promptsFor(e, tongue.current, { teach: teach.includes(e.id), watched: true, first: e === exercises[0] }))])
    camera.current = new Camera(watch, setCameraStatus)
    void camera.current.start(Camera.ask(false)).then(() => micRef.current?.wake())
  }, [watch])

  /** Must run inside a tap. */
  const start = useCallback((withMic: boolean, withCamera = false) => {
    voiced.current = withMic
    const sp = (speaker.current = new Speaker(tongue.current, sarvam, sounds))
    sp.onFallback = () => setBackupVoice(true)
    sp.unlock()
    // A pain message must be ready at once.
    void sp.prepare(urgentPrompts(tongue.current).map(aloud), tongue.current, true)
    let request: Promise<MediaStream> | undefined
    if (withCamera) {
      void sp.prepare([...placePrompts(tongue.current), ...cueClipsFor(live.current)])
      request = Camera.ask(withMic && MIC_SOUND)
      camera.current = new Camera(watch, setCameraStatus)
      void camera.current.start(request)
    }
    // Taking up an earlier session: carry straight on.
    const again = live.current.seq > 0
    if (withMic) {
      micRef.current = new Mic(tongue.current, hear, (status) => {
        setMic(status)
        listens.current = status === 'listening'
        voiced.current = status !== 'denied' && status !== 'lost'
        if (!again && status !== 'starting') begin()
      }, level)
      void micRef.current.start(request)
      if (!again) soon.current = setTimeout(begin, MIC_MS)
      if (again) dispatch({ type: 'INTENT', intent: 'resume', via: 'touch' })
      return
    }
    if (again) return dispatch({ type: 'INTENT', intent: 'resume', via: 'touch' })
    begin()
  }, [begin, dispatch, hear, level, sarvam, sounds, watch])

  useEffect(() => {
    let last = performance.now()
    const id = setInterval(() => {
      const now = performance.now()
      const ms = now - last
      last = now
      // The phone slept or froze: time that nobody was guided through must not count.
      // While it is still explaining nothing is being timed, and loading the figure or camera may freeze a slow phone.
      const s = live.current
      // The gap before "hold" and the rest between sets are over only when the sentence is.
      const ending = s.remaining_ms !== null && s.remaining_ms <= ms && !current(s).duration_seconds && (s.phase === 'exercising' || s.phase === 'resting')
      if (ending && talking.current && ms <= 2000 && waited.current < FINISH_MS) { waited.current += ms; return }
      waited.current = 0
      if (ms <= 2000) dispatch({ type: 'TICK', ms, unseen: unseen.current, busy: talking.current || bargeIn.current.someone || busy.current })
      else if (TIMED.has(live.current.phase)) command('pause', 'app')
      // When the camera stops answering in a hold, nobody knows whether it is still held.
      const { watching, phase } = live.current, blind = now - answered.current
      if (watching && phase === 'holding' && ms <= 2000 && blind > BLIND_MS) dispatch({ type: 'CAMERA_HOLD', state: 'unseen', ago: blind })
    }, 100)
    return () => clearInterval(id)
  }, [command, dispatch])

  useEffect(() => {
    let lock: WakeLockSentinel | null = null
    const get = async () => {
      try {
        lock = await navigator.wakeLock.request('screen')
        setAwake(true)
      } catch { setAwake(false) }
    }
    const change = () => {
      if (document.hidden) return command('pause', 'app')
      void get()
      void micRef.current?.wake()
    }
    void get()
    document.addEventListener('visibilitychange', change)
    return () => { document.removeEventListener('visibilitychange', change); void lock?.release() }
  }, [command])

  const over = session.phase === 'pain_stopped' || session.phase === 'completed' || session.phase === 'summary'
  useEffect(() => () => {
    clearTimeout(soon.current)
    clearTimeout(checkIn.current)
    camera.current?.stop()
    // The report can be asked for by voice too, so the microphone goes there. Any other way out turns it off.
    if (live.current.phase === 'summary' && micRef.current?.alive && speaker.current && sarvam) return leaveVoice(micRef.current, speaker.current)
    micRef.current?.stop()
    speaker.current?.dispose()
  }, [])

  // Between sets they may have moved into the picture, and then the camera counts again. Never in the middle of one.
  const seenAgain = blind !== null && (blind !== session.index || seeing === 'ok' || angled)
  useEffect(() => { if (seenAgain) setBlind(null) }, [seenAgain])
  const wanted = !over && !!follows(session) && blind !== session.index
  const watching = wanted && cameraStatus === 'on'
  useEffect(() => { if (session.watching !== watching) dispatch({ type: 'CAMERA_FOLLOWS', on: watching }) }, [watching, session.watching, dispatch])
  /** The camera is on, and this is an exercise it cannot check. */
  const mirror = !over && cameraStatus === 'on' && !follows(session)
  useEffect(() => { if (session.mirror !== mirror) dispatch({ type: 'CAMERA_MIRROR', on: mirror }) }, [mirror, session.mirror, dispatch])
  const { phase, index } = session, hello = greeting(session)
  useEffect(() => {
    if (cameraStatus === 'on' || cameraStatus === 'starting') return toPlace()
    // The camera may have been asked for a moment ago, before its first status arrives.
    if (cameraStatus === 'off' && camera.current) return
    placedFor.current = null
    if (phase === 'placing') dispatch({ type: 'PLACED' })
  }, [cameraStatus, dispatch, index, phase, toPlace, hello])
  // It goes on by itself once the camera sees enough and the voice has finished.
  useEffect(() => {
    // Sitting at an angle can be good enough, and not everybody has room to turn. They are asked, and then it goes on.
    if (phase !== 'placing' || (seeing !== 'ok' && !angled)) return
    // The time to turn begins when they have been told.
    let from = performance.now()
    const needed = seeing === 'ok' ? GOOD_MS : ANGLE_MS
    const id = setInterval(() => {
      if (talking.current) { if (angled) from = performance.now() } else if (performance.now() - from >= needed) dispatch({ type: 'PLACED' })
    }, 250)
    return () => clearInterval(id)
  }, [dispatch, phase, seeing, angled])
  useEffect(() => {
    if (over) return closeCamera()
    const look = () => camera.current?.look(true, !document.hidden)
    look()
    document.addEventListener('visibilitychange', look)
    return () => document.removeEventListener('visibilitychange', look)
  }, [over, cameraStatus, closeCamera])

  /** A tap is the one moment a phone will let a stopped microphone start again. */
  const tap = useCallback((intent: Intent) => {
    turn.current++
    obey()
    setThinking(false)
    void micRef.current?.wake()
    command(intent)
  }, [command])

  const showing = cameraStatus === 'on' || cameraStatus === 'starting'
  return { turned: turnedAt === session.index, seeFrom, camera: { status: cameraStatus, view: showing ? camera.current : null, counting: wanted && cameraStatus === 'on', check: wanted && cameraStatus === 'on' && CHECKS.has(session.phase) ? seeing : null, noticing: wanted && cameraStatus === 'on' ? noticing : null, near, open: openCamera, place: () => toPlace(true), close: closeCamera, reading, points }, session, mic, backupVoice, awake, debug, start, command: tap, dispatch, hear, heard, pulse, begin, thinking }
}
