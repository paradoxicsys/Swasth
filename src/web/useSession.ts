import { useCallback, useEffect, useRef, useState } from 'react'
import { createSession, current, nextUp, reduce, stateOf, suspend, type Session, type SessionEvent, type Via } from '../shared/engine.ts'
import { BargeIn } from '../shared/bargein.ts'
import { cameraMove, FormTracker, spineFor, VIEW_CUES, ViewCheck, viewOf, type Cue, type FormCue, type Point, type Seen, type View } from '../shared/form.ts'
import { contextOf, NO_PROFILE, TURNS, type Profile, type Turn } from '../shared/context.ts'
import { byTouch, cuePrompts, placePrompts, promptsFor, render, urgentPrompts } from '../shared/lines.ts'
import { VoiceRouter, type Routed } from '../shared/router.ts'
import { minutesIn, type AskReply } from '../shared/asks.ts'
import { phraseFor, type PainReply } from '../shared/safety.ts'
import { breakFor, choose, clearlyTheirs, spokenAt, stillHalts, stillWanted, TALKS, type Moment } from '../shared/reply.ts'
import type { Classification, Intent, Lang, Plan, SttMessage } from '../shared/types.ts'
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
/** They have been asked to move into the picture. After this long the voice guides them where they are, and does not ask again. */
const STAYS_MS = 9000
/** One good picture is not yet being seen. */
const SETTLED_MS = 2000
/** The app's own pauses wait this long for a sentence to end. */
const FINISH_MS = 5000
/** Longest wait for the answer about the microphone. The buttons work meanwhile. */
const MIC_MS = 10_000
const TIMED = new Set<Session['phase']>(['exercising', 'holding', 'resting'])
const CHECKS = new Set<Session['phase']>(['placing', 'instructing', 'ready', 'resting', 'paused'])
/** Body points kept for tuning, with ?debug=1 only: about two minutes. Never pictures. */
const KEEP = 1500
const post = <T,>(path: string, body: unknown): Promise<T> =>
  fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(5000) })
    .then((r) => (r.ok ? (r.json() as Promise<T>) : Promise.reject(new Error())))
const meaningOf = (text: string, s: Session, lang: Lang, moment: string) => post<Classification>('/api/classify', {
  text, moment, exercises: s.exercises.slice(0, 40).map((e, i) => { const own = agreedName(e, lang, s.teach); return { name: [e.name, own !== e.name && own].filter(Boolean).join(', ').slice(0, 200), state: stateOf(s, i) } }),
})
/** Answers worth remembering in a conversation. Counts and cues are not. */
const TOLD = new Set(['reply', 'side', 'left', 'not_on_sheet', 'cannot_answer', 'upcoming', 'why'])
/** The next number may take its place. Anything longer is said to the end. */
const NUMBER = /^\S{1,12}$/u
const isViewCue = (cue: Cue) => (VIEW_CUES as readonly string[]).includes(cue)
/** `on`: the server lets the voice hold a conversation. */
export interface Talk { on: boolean; profile: Profile }
export interface DebugRow { heard: string; result: string; ms: number | null }

/** Connects the engine to the speaker, the microphone and the clock. The engine makes every decision. */
export function useSession(plan: Plan, lang: Lang, sarvam: boolean, figures: string[], earlier?: Session, talk: Talk = { on: false, profile: NO_PROFILE }) {
  /** The language the user picked. It stays the same for the whole session, whatever language they speak. */
  const tongue = useRef(lang)
  const [session, setSession] = useState(() => (earlier ? suspend(earlier) : createSession(plan, figures)))
  /** On a real sheet, only the user knows whether our figure is their exercise. Without a yes we neither teach it nor judge it. */
  const noSpine = useRef(false)
  const [spineLost, setSpineLost] = useState(false)
  const follows = useCallback((s: Session) => {
    const move = cameraMove(current(s), DEBUG, figures.includes(current(s).id))
    // Without the second model these are only a mirror, as if they could not be followed at all.
    return noSpine.current && spineFor(move) ? null : move
  }, [figures])
  const [mic, setMic] = useState<MicStatus>('off')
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
  /** Only what was obeyed or tapped. Words that turn out to mean nothing are not in it. */
  const acted = useRef(0)
  /** The last few things said by either side. Kept only here, and gone with the page. */
  const turns = useRef<Turn[]>([])
  const remember = (who: Turn['who'], text: string) => { turns.current = [...turns.current, { who, text: text.slice(0, 700) }].slice(-TURNS) }
  /** The app's own last few sentences, to tell them from the user's. */
  const lately = useRef<string[]>([])
  /** When a voice that was not our speaker was last heard. */
  const voiceAt = useRef(-Infinity)
  const [thinking, setThinking] = useState(false)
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
  const tracker = useRef<{ key: string; form: FormTracker } | null>(null)
  const checker = useRef<{ index: number; check: ViewCheck } | null>(null)
  const [seeing, setSeeing] = useState<Seen['view'] | null>(null)
  const [noticing, setNoticing] = useState<{ view: Seen['view']; live: FormCue | null } | null>(null)
  const talking = useRef(false)
  /** The exercise in which the camera has asked them to move, and since when they have been badly or well seen. Once for each exercise. */
  const placeAsked = useRef<{ index: number; bad: number | null; good: number | null } | null>(null)
  /** The exercise that goes on without the camera, because they stayed where they are. */
  const [blind, setBlind] = useState<number | null>(null)
  const unseen = useRef(false)
  const waited = useRef(0)
  const points = useRef<unknown[]>([])
  const [reading, setReading] = useState('')

  const dispatch = useCallback((ev: SessionEvent) => {
    const before = live.current
    const next = reduce(before, ev, Date.now())
    if (next === before) return
    live.current = next
    setSession(next)
    if (next.seq === before.seq) return
    const { seq, line } = next
    talking.current = !!line
    if (!line) return speaker.current?.stop()
    speaker.current?.pace(next.pace)
    lately.current = [...lately.current, aloud(render(line, current(next), tongue.current, next.teach))].slice(-4)
    if (TOLD.has(line.kind)) remember('app', render(line, current(next), tongue.current, next.teach))
    void speaker.current?.say(aloud(render(line, current(next), tongue.current, next.teach)), URGENT.has(line.kind) || line.kind === 'feel').then((finished) => {
      if (live.current.seq === seq && finished) talking.current = false
      if (finished) dispatch({ type: 'SPEECH_DONE', seq })
    })
    if (next.index !== before.index || before.seq === 0) {
      const upcoming = [current(next), next.exercises[nextUp(next) ?? -1]].filter((e) => !!e).flatMap((e) => promptsFor(e, tongue.current, { teach: next.teach.includes(e.id), watched: !!camera.current, first: e === next.exercises[0] })).map(aloud)
      void speaker.current?.prepare(upcoming)
    }
  }, [])

  const command = useCallback((intent: Intent, via: Via = 'touch', phrase?: string) => dispatch({ type: 'INTENT', intent, via, ...(phrase && { phrase }) }), [dispatch])

  /** Before an exercise that needs the camera somewhere else, say where. Once for each place, unless the user asks. */
  const toPlace = useCallback((again = false) => {
    const s = live.current, move = follows(s)
    if (!camera.current || !move || s.seq === 0) return
    const view = viewOf(move)
    if (!again && (placedFor.current === view || !(s.phase === 'instructing' || s.phase === 'ready'))) return
    placedFor.current = view
    dispatch({ type: 'PLACE', view })
  }, [dispatch, follows])
  const begin = useCallback(() => {
    if (live.current.seq > 0) return
    clearTimeout(soon.current)
    dispatch({ type: 'START' })
    toPlace()
  }, [dispatch])

  const painReplies = useRef(0)
  const spokenIn = useRef<({ utterance: number } & ReturnType<typeof spokenAt>) | null>(null)
  /** `typed`: from the debug box, so there was no voice to hear. */
  const hear = useCallback((m: SttMessage, typed = false) => {
    if (m.type === 'ready') spokenIn.current = null
    if (m.type === 'speech_start') utteranceFrom.current = performance.now()
    const sp = speaker.current
    // People answer "are you in pain?" at once, in the question's own words. Only what is sounding now can be its echo.
    const asking = live.current.asking_pain || !!live.current.ask
    const out = router.current.route(m, (asking ? sp?.text : sp?.echo) ?? null, live.current, bargeIn.current.someone, asking ? null : sp?.before)
    // A halting word pauses at once, but the sentence was said in the middle of whatever went on before it.
    if ('utterance' in m && spokenIn.current?.utterance !== m.utterance) spokenIn.current = { utterance: m.utterance, ...spokenAt(live.current) }
    const note = (result: string) => {
      if (!DEBUG || !('text' in m)) return
      const ms = utteranceFrom.current === null ? null : Math.round(performance.now() - utteranceFrom.current)
      setDebug((d) => [{ heard: m.text, result, ms }, ...d].slice(0, 30))
    }
    if (!out) return m.type === 'final' ? note('ignored: our own voice, or already handled') : undefined
    if ('handled' in out) return m.type === 'final' ? note('already handled') : undefined
    if ('event' in out) {
      turn.current++
      acted.current++
      setThinking(false)
      dispatch(out.event)
      if (out.event.type === 'INTENT' && 'text' in m) setHeard(m.text)
      note(out.event.type === 'INTENT' ? out.event.intent : out.event.type)
      if (out.ask === undefined) return
    }
    if ('pain' in out) {
      turn.current++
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
      turn.current++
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
      if (heardAll.word) command(heardAll.word, 'voice')
      return note(heardAll.word ?? 'no keyword')
    }
    const now = live.current
    const then: Moment = { turn: ++turn.current, index: now.index, set: now.set }, did = acted.current
    const asked = performance.now(), { moment, paused } = spokenIn.current ?? { ...spokenAt(now), paused: false }
    // Our own count can sound just as they finish, which hides that they spoke. So look at the whole sentence.
    const theirs = (typed || voiceAt.current >= (utteranceFrom.current ?? Infinity)) && clearlyTheirs(heardAll.classify, lately.current)
    // What came before this sentence. It becomes part of the conversation only if it was meant for us.
    const before = turns.current
    setThinking(true)
    const late = () => { const is = !stillWanted(then, turn.current, live.current); if (is) note('too late'); return is }
    void (async () => {
      const c = await meaningOf(heardAll.classify, now, tongue.current, moment).catch(() => null)
      note(c ? `Prism: ${c.intent} ${JSON.stringify(c.probabilities)}` : 'Prism unavailable')
      const what = choose(c, talkRef.current.on && TALKS.includes(tongue.current), !!heardAll.safetyOnly, heardAll.word, theirs, paused)
      // "I will carry on in half an hour": the app keeps the time.
      const rest = moment === 'paused' && live.current.phase === 'paused' && !heardAll.safetyOnly ? breakFor(what && 'intent' in what ? what.intent : null, c?.minutes) : null
      if (rest) { if (late()) return; acted.current++; return dispatch({ type: 'BREAK', minutes: rest, via: 'voice' }) }
      if (!what) return note(heardAll.safetyOnly ? 'ignored: may be our own voice' : 'ignored: not meant for the app')
      // A slow answer to anything but pain is out of date once the user or the session has moved on.
      const pain = 'intent' in what && (what.intent === 'severe_symptom' || what.intent === 'pain_or_problem' || what.intent === 'possible_pain')
      // After a pain stop nothing goes on, but they can still ask for the report.
      const ends = 'intent' in what && what.intent === 'stop' && now.phase === 'pain_stopped' && live.current.phase === 'pain_stopped' && then.turn === turn.current
      // Somebody talking in the room must not make a "stop" too late. Only a newer command or tap does.
      const halts = 'intent' in what && (what.intent === 'stop' || what.intent === 'pause') && stillHalts(did, acted.current, live.current)
      if (!pain && !ends && !halts && late()) return
      if ('intent' in what) acted.current++
      if ('intent' in what && what.intent === 'go_to' && c?.target != null) return dispatch({ type: 'GO_TO', index: c.target, via: 'model' })
      if ('intent' in what) return command(what.intent, 'model', what.intent === 'question' && c?.topic ? phraseFor(c.topic) : undefined)
      remember('user', heardAll.classify)
      const { reply: text, refer } = await post<{ reply: string | null; refer: boolean }>('/api/chat', { text: heardAll.classify, lang: tongue.current, context: contextOf(now, tongue.current), profile: talkRef.current.profile, turns: before, refer: what.refer }).catch(() => ({ reply: null, refer: false }))
      if (late()) return
      if (text) dispatch({ type: 'REPLY', text, refer })
      else if (what.otherwise) command(what.otherwise, 'model', what.otherwise === 'question' && c?.topic ? phraseFor(c.topic) : undefined)
      note(text ? `answered in ${Math.round(performance.now() - asked)} ms` : 'no reply could be spoken')
    })().finally(() => { if (turn.current === then.turn) setThinking(false) })
  }, [begin, command, dispatch, sarvam])

  const level = useCallback((now: number) => {
    loud.current = now
    const sp = speaker.current
    if (bargeIn.current.someone) voiceAt.current = performance.now()
    const act = bargeIn.current.frame(now, sp?.playing ?? null, !URGENT.has(live.current.line?.kind ?? ''), sp?.ducks === false ? 3 : 1)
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
  const watch = useCallback((p: Point[] | null, aspect: number, at: number, took: number) => {
    const s = live.current
    const move = follows(s), { side } = current(s)
    const note = (view: Seen['view'], cue: FormCue | null) => {
      if (camera.current) camera.current.fault = !!cue
      setNoticing((was) => (was?.view === view && was.live === cue ? was : { view, live: cue }))
    }
    // Before the counting starts, and while paused, only show whether the camera sees enough.
    if (move && CHECKS.has(s.phase)) {
      if (checker.current?.index !== s.index) checker.current = { index: s.index, check: new ViewCheck(move, side) }
      setSeeing(checker.current.check.frame(p, aspect, at))
    } else if (checker.current) { checker.current = null; setSeeing(null) }
    unseen.current = false
    if (!move || !SEES.has(s.phase) || s.seq === 0) { tracker.current = null; if (camera.current) camera.current.fault = false; return setNoticing(null) }
    // Moving and holding are one set, so nothing is forgotten between them.
    const key = `${s.index}:${s.set}:${s.phase === 'ready'}`
    if (tracker.current?.key !== key) tracker.current = { key, form: new FormTracker(move, side, tracker.current?.form) }
    const out = tracker.current.form.frame(p, aspect, at, !talking.current && !bargeIn.current.someone)
    note(out.view, s.phase === 'ready' ? null : out.live)
    unseen.current = out.view !== 'ok'
    const once = placeAsked.current?.index === s.index ? placeAsked.current : null
    if (once && out.view === 'ok') { once.good ??= at; if (at - once.good >= SETTLED_MS) once.bad = null }
    else if (once) { once.good = null; once.bad ??= at; if (at - once.bad >= STAYS_MS && !talking.current) setBlind(s.index) }
    // Guided by the voice alone, so the camera neither counts nor asks. The screen still shows what it needs.
    if (!s.watching) return
    if (out.reached) dispatch({ type: 'CAMERA_REACHED' })
    if (out.rep) dispatch({ type: 'CAMERA_REP', quiet: talking.current && !NUMBER.test(lately.current.at(-1) ?? '') })
    if (out.cue && isViewCue(out.cue)) {
      if (!once) { placeAsked.current = { index: s.index, bad: at, good: null }; dispatch({ type: 'CAMERA_CUE', cue: out.cue }) }
    } else if (out.cue) dispatch({ type: 'CAMERA_CUE', cue: out.cue })
    if (!DEBUG) return
    setReading(`${move} ${out.view} ${out.angle === null ? '-' : Math.round(out.angle)}° ${Math.round(took)} ms`)
    if (out.rep) setDebug((d) => [{ heard: `camera: rep ${live.current.seen}`, result: out.faults?.join(', ') || 'nothing noticed', ms: null }, ...d].slice(0, 30))
    points.current.push({ t: Math.round(at), aspect, move, phase: s.phase, p: p?.map((x) => [x.x, x.y, x.visibility].map((v) => Math.round(v * 1000) / 1000)) ?? null })
    if (points.current.length > KEEP) points.current.shift()
  }, [dispatch, follows])
  const closeCamera = useCallback(() => { camera.current?.stop(); camera.current = null; setCameraStatus('off'); setNoticing(null); setSeeing(null); dispatch({ type: 'CAMERA_FOLLOWS', on: false }) }, [dispatch])
  /** Must run inside a tap. Turning the camera on can take the microphone away on some phones. */
  const openCamera = useCallback(() => {
    camera.current?.stop()
    const { exercises, index, teach } = live.current
    void speaker.current?.prepare([...cuePrompts(tongue.current), ...placePrompts(tongue.current), ...exercises.slice(index, index + 2).flatMap((e) => promptsFor(e, tongue.current, { teach: teach.includes(e.id), watched: true, first: e === exercises[0] }))])
    camera.current = new Camera(watch, setCameraStatus)
    void camera.current.start(Camera.ask(false)).then(() => micRef.current?.wake())
  }, [watch])

  /** Must run inside a tap. */
  const start = useCallback((withMic: boolean, withCamera = false) => {
    voiced.current = withMic
    const sp = (speaker.current = new Speaker(tongue.current, sarvam))
    sp.onFallback = () => setBackupVoice(true)
    sp.unlock()
    // A pain message must be ready at once.
    void sp.prepare(urgentPrompts(tongue.current).map(aloud), tongue.current, true)
    let request: Promise<MediaStream> | undefined
    if (withCamera) {
      void sp.prepare([...placePrompts(tongue.current), ...cuePrompts(tongue.current)])
      request = Camera.ask(withMic && MIC_SOUND)
      camera.current = new Camera(watch, setCameraStatus)
      void camera.current.start(request)
    }
    // Taking up an earlier session: carry straight on.
    const again = live.current.seq > 0
    if (withMic) {
      micRef.current = new Mic(tongue.current, hear, (status) => {
        setMic(status)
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
  }, [begin, dispatch, hear, level, sarvam, watch])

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
      if (ms <= 2000) dispatch({ type: 'TICK', ms, unseen: unseen.current })
      else if (TIMED.has(live.current.phase)) command('pause', 'app')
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
    camera.current?.stop()
    // The report can be asked for by voice too, so the microphone goes there. Any other way out turns it off.
    if (live.current.phase === 'summary' && micRef.current?.alive && speaker.current && sarvam) return leaveVoice(micRef.current, speaker.current)
    micRef.current?.stop()
    speaker.current?.dispose()
  }, [])

  // Between sets they may have moved into the picture, and then the camera counts again. Never in the middle of one.
  const seenAgain = blind !== null && (blind !== session.index || seeing === 'ok')
  useEffect(() => { if (seenAgain) setBlind(null) }, [seenAgain])
  const wanted = !over && !!follows(session) && blind !== session.index
  const watching = wanted && cameraStatus === 'on'
  useEffect(() => { if (session.watching !== watching) dispatch({ type: 'CAMERA_FOLLOWS', on: watching }) }, [watching, session.watching, dispatch])
  const { phase, index } = session
  useEffect(() => {
    if (cameraStatus === 'on' || cameraStatus === 'starting') return toPlace()
    // The camera may have been asked for a moment ago, before its first status arrives.
    if (cameraStatus === 'off' && camera.current) return
    placedFor.current = null
    if (phase === 'placing') dispatch({ type: 'PLACED' })
  }, [cameraStatus, dispatch, index, phase, toPlace])
  // It goes on by itself once the camera sees enough and the voice has finished.
  useEffect(() => {
    if (phase !== 'placing' || seeing !== 'ok') return
    const from = performance.now()
    const id = setInterval(() => { if (!talking.current && performance.now() - from >= GOOD_MS) dispatch({ type: 'PLACED' }) }, 250)
    return () => clearInterval(id)
  }, [dispatch, phase, seeing])
  const spined = over || cameraStatus !== 'on' ? null : spineFor(follows(session))
  useEffect(() => {
    void camera.current?.addSpine(spined).then((ok) => { if (!ok) { noSpine.current = true; setSpineLost(true) } })
  }, [spined])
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
    acted.current++
    setThinking(false)
    void micRef.current?.wake()
    command(intent)
  }, [command])

  const showing = cameraStatus === 'on' || cameraStatus === 'starting'
  return { camera: { status: cameraStatus, view: showing ? camera.current : null, counting: wanted && cameraStatus === 'on', check: wanted && cameraStatus === 'on' && CHECKS.has(session.phase) ? seeing : null, noticing: wanted && cameraStatus === 'on' ? noticing : null, open: openCamera, place: () => toPlace(true), close: closeCamera, reading, points, spineLost }, session, mic, backupVoice, awake, debug, start, command: tap, dispatch, hear, heard, pulse, begin, thinking }
}
