import { useCallback, useEffect, useRef, useState } from 'react'
import { createSession, current, reduce, type Session, type SessionEvent, type Via } from '../shared/engine.ts'
import { BargeIn } from '../shared/bargein.ts'
import { practicePrompt, promptsFor, render, urgentPrompts } from '../shared/lines.ts'
import { leftover, practised } from '../shared/practice.ts'
import { VoiceRouter } from '../shared/router.ts'
import { settle } from '../shared/safety.ts'
import type { Classification, Intent, Lang, Plan, SttMessage } from '../shared/types.ts'
import { Mic, Speaker, type MicStatus } from './audio.ts'

export const DEBUG = new URLSearchParams(location.search).has('debug')
/** Messages that must be heard in full, whatever noise there is. */
const URGENT = new Set(['pain', 'severe'])
export interface DebugRow { heard: string; result: string; ms: number | null }

/** Connects the engine to the speaker, the microphone and the clock. The engine makes every decision. */
export function useSession(plan: Plan, lang: Lang, sarvam: boolean) {
  const [session, setSession] = useState(() => createSession(plan))
  const [mic, setMic] = useState<MicStatus>('off')
  const [backupVoice, setBackupVoice] = useState(!sarvam)
  const [awake, setAwake] = useState(true)
  const [debug, setDebug] = useState<DebugRow[]>([])
  const [heard, setHeard] = useState<string | null>(null)
  const loud = useRef(0)
  const [practice, setPractice] = useState<'off' | 'trying' | 'heard'>('off')
  const practising = useRef(false)
  const practiceWords = useRef<number | null>(null)
  const soon = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const live = useRef(session)
  const speaker = useRef<Speaker | null>(null)
  const micRef = useRef<Mic | null>(null)
  const router = useRef(new VoiceRouter())
  const bargeIn = useRef(new BargeIn())
  const utteranceFrom = useRef<number | null>(null)

  const dispatch = useCallback((ev: SessionEvent) => {
    const before = live.current
    const next = reduce(before, ev, Date.now())
    if (next === before) return
    live.current = next
    setSession(next)
    if (next.seq === before.seq) return
    const { seq, line } = next
    if (!line) return speaker.current?.stop()
    void speaker.current?.say(render(line, current(next), lang)).then((finished) => {
      if (finished) dispatch({ type: 'SPEECH_DONE', seq })
    })
    if (next.index !== before.index || before.seq === 0) {
      const upcoming = next.exercises.slice(next.index, next.index + 2).flatMap((e) => promptsFor(e, lang))
      void speaker.current?.prepare(upcoming)
    }
  }, [lang])

  const command = useCallback((intent: Intent, via: Via = 'touch', phrase?: string) => dispatch({ type: 'INTENT', intent, via, ...(phrase && { phrase }) }), [dispatch])

  const begin = useCallback(() => {
    if (live.current.seq > 0) return
    clearTimeout(soon.current)
    practising.current = false
    setPractice('off')
    dispatch({ type: 'START' })
  }, [dispatch])

  const hear = useCallback((m: SttMessage) => {
    if (m.type === 'ready') practiceWords.current = null
    if (practising.current && (m.type === 'partial' || m.type === 'final')) {
      const got = practised(m.text)
      // Pain said now is a real report, so the session opens only to stop.
      if (got === 'pain') begin()
      else {
        if (got !== 'heard' || practiceWords.current !== null) return
        practiceWords.current = m.utterance
        speaker.current?.stop()
        setPractice('heard')
        soon.current = setTimeout(begin, 1300)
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
    if ('event' in out) {
      dispatch(out.event)
      if (out.event.type === 'INTENT' && 'text' in m) setHeard(m.text)
      return note(out.event.type === 'INTENT' ? out.event.intent : out.event.type)
    }
    if (!sarvam) {
      if (out.word) command(out.word, 'voice')
      return note(out.word ?? 'no keyword')
    }
    const askedAt = live.current.seq
    fetch('/api/classify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: out.classify }), signal: AbortSignal.timeout(5000) })
      .then((r) => (r.ok ? (r.json() as Promise<Classification>) : Promise.reject(new Error())))
      .then((c) => {
        note(`Prism: ${c.intent} ${JSON.stringify(c.probabilities)}`)
        const safety = c.intent === 'severe_symptom' || c.intent === 'pain_or_problem' || c.intent === 'possible_pain'
        const intent = settle(c.intent, !!out.safetyOnly, out.word)
        if (!intent) return
        // A slow answer to an ordinary command is out of date once the session has moved on.
        if (safety || live.current.seq === askedAt) command(intent, 'model')
      })
      .catch((e: unknown) => {
        if (out.word && live.current.seq === askedAt) command(out.word, 'voice')
        throw e
      })
      .catch(() => note('Prism unavailable'))
  }, [begin, command, dispatch, sarvam])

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

  /** Must run inside a tap. */
  const start = useCallback((withMic: boolean) => {
    const sp = (speaker.current = new Speaker(lang, sarvam))
    sp.onFallback = () => setBackupVoice(true)
    sp.unlock()
    void sp.prepare(urgentPrompts(lang))
    if (withMic) {
      practising.current = true
      setPractice('trying')
      let asked = false
      micRef.current = new Mic(lang, hear, (status) => {
        setMic(status)
        if (!practising.current) return
        if (status === 'denied') begin()
        if (status === 'listening' && !asked) {
          asked = true
          void sp.say(practicePrompt(lang))
        }
      }, level)
      void micRef.current.start()
      return
    }
    begin()
  }, [begin, hear, lang, level, sarvam])

  useEffect(() => {
    let last = performance.now()
    const id = setInterval(() => {
      const now = performance.now()
      const ms = now - last
      last = now
      // The phone slept or froze: time that nobody was guided through must not count.
      if (ms > 2000) command('pause', 'app')
      else dispatch({ type: 'TICK', ms })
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
  useEffect(() => () => { clearTimeout(soon.current); micRef.current?.stop(); speaker.current?.dispose() }, [])

  /** A tap is the one moment a phone will let a stopped microphone start again. */
  const tap = useCallback((intent: Intent) => {
    void micRef.current?.wake()
    command(intent)
  }, [command])

  /** Turning the camera on can take the microphone away on some phones. */
  const wakeMic = useCallback(() => void micRef.current?.wake(), [])

  return { session, mic, backupVoice, awake, debug, start, command: tap, dispatch, hear, wakeMic, heard, pulse, practice, begin }
}
