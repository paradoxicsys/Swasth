import { useCallback, useEffect, useRef, useState } from 'react'
import { BargeIn } from '../shared/bargein.ts'
import { asHeard } from '../shared/language.ts'
import { render, reportLine } from '../shared/lines.ts'
import { heardWords, matchKeyword, painAnswer, withoutOurs } from '../shared/safety.ts'
import type { Exercise, Lang, SttMessage, Wish } from '../shared/types.ts'
import type { Mic, MicStatus, Speaker } from './audio.ts'

/** The session leaves its microphone and speaker here, because a phone may not open new ones without a tap. */
let left: { mic: Mic; speaker: Speaker } | null = null
export const leaveVoice = (mic: Mic, speaker: Speaker) => { left = { mic, speaker } }

/** The microphone never stays on by itself: it goes off when nothing has been asked for this long. */
const QUIET_MS = 180_000
/** After "tell me your note", later talk is not the note any more. */
const NOTE_MS = 30_000

export interface ReportActions {
  /** What to read aloud, one piece at a time. */
  lines: () => string[]
  pdf: () => Promise<void>
  print: () => void
  /** Opens the picture. Only a tap may open the phone's own share menu. */
  send: () => Promise<void>
  note: (text: string) => void
}

/** Lets the user finish without touching the phone: hear the report, keep it, add a note, or get it ready to send. */
export function useReportVoice(lang: Lang, e: Exercise, act: ReportActions) {
  const [status, setStatus] = useState<MicStatus>('off')
  const own = useRef<typeof left>(null)
  const now = useRef({ act, lang })
  now.current = { act, lang }
  /** Until when the next sentence is the note. */
  const noting = useRef(0)
  /** The newest request. Kept apart from `turn`, so that somebody talking in the room does not end the reading. */
  const wanted = useRef(0)
  /** The sentence that brought up 112. It is said once, and not begun again with every further word. */
  const alarmed = useRef<number | null>(null)
  /** A pain message is being said. Noise in the room must not hold it up. */
  const urgent = useRef(false)
  const barge = useRef(new BargeIn())
  const said = useRef<string[]>([])
  const turn = useRef(0)
  const busy = useRef(false)
  const halted = useRef<number | null>(null)
  const off = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const stop = useCallback(() => {
    clearTimeout(off.current)
    turn.current++
    own.current?.mic.stop()
    own.current?.speaker.dispose()
    own.current = null
    setStatus('off')
  }, [])

  /** False if it was interrupted. */
  const say = useCallback(async (...texts: string[]): Promise<boolean> => {
    const mine = ++turn.current
    urgent.current = false
    busy.current = true
    for (const t of texts) {
      if (mine !== turn.current || !own.current) return false
      said.current = [...said.current, t].slice(-4)
      if (!(await own.current.speaker.say(t))) return false
    }
    if (mine !== turn.current) return false
    busy.current = false
    return true
  }, [])
  const warn = useCallback((kind: 'pain' | 'severe', e: Exercise, l: Lang) => {
    const told = say(render({ kind }, e, l))
    urgent.current = true
    void told.then((whole) => { if (whole) urgent.current = false })
  }, [say])

  const hear = useCallback(async (m: SttMessage) => {
    // A new connection numbers its sentences from the start.
    if (m.type === 'ready') halted.current = alarmed.current = null
    if (m.type !== 'partial' && m.type !== 'final') return
    // This sentence has already stopped the reading, so its last words ask for nothing more.
    if (m.utterance === halted.current || m.utterance === alarmed.current) return
    const sp = own.current?.speaker
    if (!sp) return
    const { act: a, lang: l } = now.current
    // Our own voice comes back through the microphone, and the report we read says "pain" and "stopped".
    const echo = sp.echo, ours = said.current.map((t) => asHeard(t, m.text))
    const rest = withoutOurs(m.text, ours)
    const known = new Set(ours.flatMap(heardWords))
    const hit = matchKeyword(rest)
    // One "stop" over our reading is enough, also between two lines of it, unless it is a word we have just read out.
    if (busy.current && (hit?.intent === 'pause' || hit?.intent === 'stop') && (barge.current.someone || heardWords(hit.phrase).some((w) => !known.has(w)))) {
      turn.current++
      wanted.current++
      busy.current = false
      noting.current = 0
      halted.current = m.type === 'final' ? null : m.utterance
      return sp.stop()
    }
    // A bare "stop" with nothing to stop.
    if ((hit?.intent === 'pause' || hit?.intent === 'stop') && heardWords(rest).length < 3) { noting.current = 0; return }
    if (!rest || (echo && !barge.current.someone && heardWords(rest).filter((w) => !known.has(w)).length < 2)) return
    if (hit?.intent === 'severe_symptom') { alarmed.current = m.utterance; return void warn('severe', e, l) }
    if (m.type !== 'final') return
    // Only something asked for keeps the microphone on. A television in the room must not.
    const asked = () => { clearTimeout(off.current); off.current = setTimeout(stop, QUIET_MS) }
    if (noting.current > Date.now()) {
      noting.current = 0
      asked()
      a.note(rest)
      return void say(reportLine(l, 'noted'))
    }
    // "No pain now" is not a report of pain, and "add a note that my knee hurts" is a note.
    const hurts = hit?.intent === 'pain_or_problem' && painAnswer(rest) === 'yes'
    const mine = ++wanted.current
    const out = await fetch('/api/wish', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: rest.slice(0, 300) }), signal: AbortSignal.timeout(5000) })
      .then((r) => (r.ok ? (r.json() as Promise<{ wish: Wish; pain: number; severe: number }>) : null)).catch(() => null)
    if (!own.current) return
    if (!out) return hurts ? void warn('pain', e, l) : undefined
    if (out.severe >= 0.6) return void warn('severe', e, l)
    if ((hurts || out.pain >= 0.6) && out.wish !== 'note') return void warn('pain', e, l)
    if (mine !== wanted.current) return
    if (out.wish !== 'other') asked()
    try {
      switch (out.wish) {
        case 'read': return void say(...a.lines())
        case 'pdf': await a.pdf(); return void say(reportLine(l, 'saved'))
        case 'print': return a.print()
        case 'send': await a.send(); return void say(reportLine(l, 'tap'))
        case 'note': if (await say(reportLine(l, 'note'))) noting.current = Date.now() + NOTE_MS; return
        case 'quiet': return stop()
      }
    } catch { void say(reportLine(l, 'failed')) }
  }, [e, say, stop, warn])

  useEffect(() => {
    if (!left) return
    own.current = left
    left = null
    const { mic, speaker } = own.current
    speaker.lang = now.current.lang
    mic.hand((m) => void hear(m), setStatus, (level) => {
      const what = barge.current.frame(level, speaker.playing, !urgent.current, speaker.ducks ? 1 : 3)
      if (what === 'hold') speaker.hold()
      if (what === 'release') speaker.release()
    })
    off.current = setTimeout(stop, QUIET_MS)
    // The closing words of the session may still be sounding.
    void say(reportLine(now.current.lang, 'ready'))
    return stop
  }, [])
  // A locked phone or another app can take the microphone away.
  useEffect(() => {
    const back = () => { if (document.visibilityState === 'visible') void own.current?.mic.wake() }
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [])
  useEffect(() => { if (own.current) { own.current.speaker.lang = lang; own.current.mic.listenIn(lang) } }, [lang])

  return { status, stop }
}
