import { useCallback, useEffect, useRef, useState } from 'react'
import { createSession, current, reduce, suspend, type Session, type SessionEvent, type Via } from '../shared/engine.ts'
import { BargeIn } from '../shared/bargein.ts'
import { cameraMove, FormTracker, spineFor, ViewCheck, type FormCue, type Point, type Seen } from '../shared/form.ts'
import { languageOf } from '../shared/language.ts'
import { isTrial } from '../shared/trial.ts'
import { byTouch, cuePrompts, practicePrompt, promptsFor, render, urgentPrompts } from '../shared/lines.ts'
import { leftover, practiceAnswer, practised } from '../shared/practice.ts'
import { VoiceRouter } from '../shared/router.ts'
import { settle } from '../shared/safety.ts'
import type { Classification, Intent, Lang, Plan, SttMessage } from '../shared/types.ts'
import { Mic, MIC_SOUND, Speaker, type MicStatus } from './audio.ts'
import { Camera, type CameraStatus } from './camera.ts'

export const DEBUG = new URLSearchParams(location.search).has('debug')
/** Messages that must be heard in full, whatever noise there is. */
const URGENT = new Set(['pain', 'severe'])
const SEES = new Set<Session['phase']>(['ready', 'exercising', 'holding'])
const TIMED = new Set<Session['phase']>(['exercising', 'holding', 'resting'])
const CHECKS = new Set<Session['phase']>(['instructing', 'ready', 'resting', 'paused'])
/** Body points kept for tuning, with ?debug=1 only: about two minutes. Never pictures. */
const KEEP = 1500
const meaningOf = (text: string): Promise<Classification> =>
  fetch('/api/classify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }), signal: AbortSignal.timeout(5000) })
    .then((r) => (r.ok ? (r.json() as Promise<Classification>) : Promise.reject(new Error())))
export interface DebugRow { heard: string; result: string; ms: number | null }

/** Connects the engine to the speaker, the microphone and the clock. The engine makes every decision. */
export function useSession(plan: Plan, lang: Lang, onLang: (l: Lang) => void, sarvam: boolean, figures: string[], earlier?: Session) {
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
  const [practice, setPractice] = useState<'off' | 'trying' | 'heard'>('off')
  const practising = useRef(false)
  const practiceWords = useRef<number | null>(null)
  /** The practice sentence during which our own prompt could be heard. */
  const promptOver = useRef<number | null>(null)
  /** Counts connections, because each one numbers its sentences from the start. */
  const connection = useRef(0)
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
  const reply = useRef<{ at: number; say: () => void } | null>(null)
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
    const say = () => void speaker.current?.say(aloud(render(line, current(next), tongue.current))).then((finished) => {
      if (live.current.seq === seq && finished) talking.current = false
      if (finished) dispatch({ type: 'SPEECH_DONE', seq })
    })
    reply.current = { at: performance.now(), say }
    say()
    if (next.index !== before.index || before.seq === 0) {
      const upcoming = next.exercises.slice(next.index, next.index + 2).flatMap((e) => promptsFor(e, tongue.current, next.teach.includes(e.id))).map(aloud)
      void speaker.current?.prepare(upcoming)
    }
  }, [])

  /** Reply in the language the user has just spoken. Words that fit any language change nothing. */
  const follow = useCallback((words?: string) => {
    const spoken = words ? languageOf(words) : null
    // A language on trial was chosen by hand, and its words are not known well enough to leave it by ear.
    if (!spoken || spoken === tongue.current || isTrial(tongue.current)) return
    tongue.current = spoken
    onLang(spoken)
    micRef.current?.listenIn(spoken)
    const sp = speaker.current
    if (!sp) return
    sp.lang = spoken
    const s = live.current
    void sp.prepare([...urgentPrompts(spoken).map(aloud), ...(camera.current ? cuePrompts(spoken) : []), ...s.exercises.slice(s.index, s.index + 2).flatMap((e) => promptsFor(e, spoken, s.teach.includes(e.id))).map(aloud)])
  }, [onLang])

  const command = useCallback((intent: Intent, via: Via = 'touch', phrase?: string) => dispatch({ type: 'INTENT', intent, via, ...(phrase && { phrase }) }), [dispatch])

  const begin = useCallback(() => {
    if (live.current.seq > 0) return
    clearTimeout(soon.current)
    practising.current = false
    setPractice('off')
    dispatch({ type: 'START' })
  }, [dispatch])

  const hear = useCallback((m: SttMessage) => {
    if (m.type === 'ready') { practiceWords.current = promptOver.current = null; connection.current++ }
    if (practising.current && 'utterance' in m && speaker.current?.echo) promptOver.current = m.utterance
    if (practising.current && (m.type === 'partial' || m.type === 'final')) {
      const got = practised(m.text)
      const from = connection.current
      const passed = () => {
        if (practiceWords.current !== null) return
        // On a newer connection this number belongs to another sentence, which must not be dropped.
        if (from === connection.current) practiceWords.current = m.utterance
        speaker.current?.stop()
        setPractice('heard')
        clearTimeout(soon.current)
        soon.current = setTimeout(begin, 1300)
      }
      if (DEBUG && m.type === 'final') setDebug((d) => [{ heard: m.text, result: `practice: ${got ?? 'not the word'}`, ms: null }, ...d].slice(0, 30))
      // The first word tried is enough to choose the language of the whole session.
      if (got) follow(m.text)
      // Pain said now is a real report, so the session opens only to stop.
      if (got === 'pain') begin()
      else {
        if (got === 'heard') passed()
        // Said or spelled another way: go by what it means, as the session does.
        else if (sarvam && m.type === 'final' && m.text.trim()) {
          const maybeOurs = promptOver.current === m.utterance && !bargeIn.current.someone
          void meaningOf(m.text.trim().slice(0, 300)).then((c) => {
            const means = practiceAnswer(c.intent, !practising.current, maybeOurs)
            if (DEBUG) setDebug((d) => [{ heard: m.text, result: `practice, Prism: ${c.intent}`, ms: null }, ...d].slice(0, 30))
            if (!means) return
            if (!maybeOurs) follow(m.text)
            if (means === 'heard') return passed()
            if (means === 'pain') begin()
            command(c.intent, 'model')
          }, () => {})
        }
        return
      }
    }
    if (leftover(m, practiceWords.current)) return
    if (m.type === 'speech_start') utteranceFrom.current = performance.now()
    const sp = speaker.current
    // People answer "are you in pain?" at once, in the question's own words. Only what is sounding now can be its echo.
    const asking = live.current.asking_pain
    const out = router.current.route(m, (asking ? sp?.text : sp?.echo) ?? null, live.current, bargeIn.current.someone, asking ? null : sp?.before)
    const note = (result: string) => {
      if (!DEBUG || !('text' in m)) return
      const ms = utteranceFrom.current === null ? null : Math.round(performance.now() - utteranceFrom.current)
      setDebug((d) => [{ heard: m.text, result, ms }, ...d].slice(0, 30))
    }
    if (!out) return m.type === 'final' ? note('ignored: our own voice, or already handled') : undefined
    if ('handled' in out) {
      const was = tongue.current
      follow(out.by)
      // The reply has only just begun, so begin it again in the right language.
      if (tongue.current !== was && talking.current && reply.current && performance.now() - reply.current.at < 2500) {
        reply.current.say()
        reply.current = null
      }
      return m.type === 'final' ? note('already handled') : undefined
    }
    if ('event' in out) {
      follow(out.by)
      dispatch(out.event)
      if (out.event.type === 'INTENT' && 'text' in m) setHeard(m.text)
      return note(out.event.type === 'INTENT' ? out.event.intent : out.event.type)
    }
    if (!sarvam) {
      if (out.word) follow(out.by)
      if (out.word) command(out.word, 'voice')
      return note(out.word ?? 'no keyword')
    }
    const askedAt = live.current.seq
    meaningOf(out.classify)
      .then((c) => {
        note(`Prism: ${c.intent} ${JSON.stringify(c.probabilities)}`)
        const safety = c.intent === 'severe_symptom' || c.intent === 'pain_or_problem' || c.intent === 'possible_pain'
        const intent = settle(c.intent, !!out.safetyOnly, out.word)
        if (!intent) return
        // A slow answer to an ordinary command is out of date once the session has moved on.
        if (!safety && live.current.seq !== askedAt) return
        if (intent !== 'other') follow(out.by)
        command(intent, 'model')
      })
      .catch((e: unknown) => {
        // Nobody could read the whole sentence, so one word in it must not skip or finish anything.
        if (out.word && live.current.seq === askedAt) { follow(out.by); command('pause', 'voice') }
        throw e
      })
      .catch(() => note('Prism unavailable'))
  }, [begin, command, dispatch, follow, sarvam])

  const level = useCallback((now: number) => {
    loud.current = now
    const sp = speaker.current
    const act = bargeIn.current.frame(now, sp?.playing ?? null, !URGENT.has(live.current.line?.kind ?? ''))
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
    if (!move || !SEES.has(s.phase) || s.seq === 0) { tracker.current = null; if (camera.current) camera.current.fault = false; return setNoticing(null) }
    // Moving and holding are one set, so nothing is forgotten between them.
    const key = `${s.index}:${s.set}:${s.phase === 'ready'}`
    if (tracker.current?.key !== key) tracker.current = { key, form: new FormTracker(move, side) }
    const out = tracker.current.form.frame(p, aspect, at, !talking.current && !bargeIn.current.someone)
    note(out.view, s.phase === 'ready' ? null : out.live)
    if (out.rep) dispatch({ type: 'CAMERA_REP' })
    if (out.cue) dispatch({ type: 'CAMERA_CUE', cue: out.cue })
    if (!DEBUG) return
    setReading(`${move} ${out.view} ${out.angle === null ? '-' : Math.round(out.angle)}° ${Math.round(took)} ms`)
    if (out.rep) setDebug((d) => [{ heard: `camera: rep ${live.current.seen}`, result: out.faults?.join(', ') || 'nothing noticed', ms: null }, ...d].slice(0, 30))
    points.current.push({ t: Math.round(at), aspect, move, phase: s.phase, p: p?.map((x) => [x.x, x.y, x.visibility].map((v) => Math.round(v * 1000) / 1000)) ?? null })
    if (points.current.length > KEEP) points.current.shift()
  }, [dispatch, follows])
  const closeCamera = useCallback(() => { camera.current?.stop(); camera.current = null; setCameraStatus('off'); setNoticing(null); setSeeing(null) }, [])
  /** Must run inside a tap. Turning the camera on can take the microphone away on some phones. */
  const openCamera = useCallback(() => {
    camera.current?.stop()
    void speaker.current?.prepare(cuePrompts(tongue.current))
    camera.current = new Camera(watch, setCameraStatus)
    void camera.current.start(Camera.ask(false)).then(() => micRef.current?.wake())
  }, [watch])

  /** Must run inside a tap. */
  const start = useCallback((withMic: boolean, withCamera = false) => {
    voiced.current = withMic
    const sp = (speaker.current = new Speaker(tongue.current, sarvam))
    sp.onFallback = () => setBackupVoice(true)
    sp.unlock()
    // A pain message must be ready at once in either language.
    void sp.prepare(urgentPrompts(tongue.current).map(aloud)).then(() => { for (const l of ['hi-IN', 'en-IN'] as const) if (l !== tongue.current) void sp.prepare(urgentPrompts(l).map(aloud), l) })
    let request: Promise<MediaStream> | undefined
    if (withCamera) {
      void sp.prepare(cuePrompts(tongue.current))
      request = Camera.ask(withMic && MIC_SOUND)
      camera.current = new Camera(watch, setCameraStatus)
      void camera.current.start(request)
    }
    // Taking up an earlier session: the word was tried then, so carry straight on.
    const again = live.current.seq > 0
    if (withMic) {
      practising.current = !again
      if (!again) setPractice('trying')
      let asked = false
      micRef.current = new Mic(tongue.current, hear, (status) => {
        setMic(status)
        voiced.current = status !== 'denied' && status !== 'lost'
        if (!practising.current) return
        if (status === 'denied') begin()
        if (status === 'listening' && !asked) {
          asked = true
          void sp.say(practicePrompt(tongue.current))
        }
      }, level)
      void micRef.current.start(request)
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
      if (ms <= 2000) dispatch({ type: 'TICK', ms })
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
  useEffect(() => { if (over && session.phase !== 'pain_stopped') micRef.current?.stop() }, [over, session.phase])
  useEffect(() => () => { clearTimeout(soon.current); micRef.current?.stop(); camera.current?.stop(); speaker.current?.dispose() }, [])

  const wanted = !over && !!follows(session)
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
    void micRef.current?.wake()
    command(intent)
  }, [command])

  const showing = cameraStatus === 'on' || cameraStatus === 'starting'
  return { camera: { status: cameraStatus, view: showing ? camera.current : null, counting: wanted && cameraStatus === 'on', check: wanted && cameraStatus === 'on' && CHECKS.has(session.phase) ? seeing : null, noticing: wanted && cameraStatus === 'on' ? noticing : null, open: openCamera, close: closeCamera, reading, points, spineLost }, session, mic, backupVoice, awake, debug, start, command: tap, dispatch, hear, heard, pulse, practice, begin }
}
