import { Fragment, useEffect, useRef, useState } from 'react'
import { current, type Phase, type Session } from '../shared/engine.ts'
import { render } from '../shared/lines.ts'
import { sheetParts } from '../shared/sheet.ts'
import type { Lang, Plan } from '../shared/types.ts'
import type { MicStatus } from './audio.ts'
import { DEBUG, useSession } from './useSession.ts'

type Label = 'tap' | 'instructing' | 'ready' | 'exercising' | 'holding' | 'resting' | 'paused' | 'stopped' | 'start' | 'pause' | 'pain' | 'done' | 'repeat' | 'skip' | 'end' | 'yes' | 'no' | 'summary' | 'rep' | 'set'
const T: Record<Lang, Record<Label, string>> = {
  'en-IN': { tap: 'Tap to begin', instructing: 'Listen', ready: 'Get ready', exercising: 'Move', holding: 'Hold', resting: 'Rest', paused: 'Paused', stopped: 'Stopped', start: 'Start', pause: 'Pause', pain: 'I have pain', done: 'Done', repeat: 'Repeat', skip: 'Skip', end: 'End', yes: 'Yes, pain', no: 'No pain', summary: 'See summary', rep: 'Rep', set: 'Set' },
  'hi-IN': { tap: 'शुरू करने के लिए दबाएँ', instructing: 'सुनिए', ready: 'तैयार हो जाइए', exercising: 'कीजिए', holding: 'होल्ड', resting: 'आराम', paused: 'रुका हुआ है', stopped: 'रोक दिया', start: 'शुरू', pause: 'रुको', pain: 'दर्द है', done: 'हो गया', repeat: 'फिर से', skip: 'छोड़ो', end: 'बंद करो', yes: 'हाँ, दर्द है', no: 'दर्द नहीं है', summary: 'सारांश देखें', rep: 'बार', set: 'सेट' },
  'kn-IN': { tap: 'ಶುರು ಮಾಡಲು ಒತ್ತಿ', instructing: 'ಕೇಳಿ', ready: 'ಸಿದ್ಧರಾಗಿ', exercising: 'ಮಾಡಿ', holding: 'ಹಿಡಿದಿಡಿ', resting: 'ವಿಶ್ರಾಂತಿ', paused: 'ನಿಂತಿದೆ', stopped: 'ನಿಲ್ಲಿಸಲಾಗಿದೆ', start: 'ಶುರು', pause: 'ನಿಲ್ಲಿಸಿ', pain: 'ನೋವಿದೆ', done: 'ಆಯ್ತು', repeat: 'ಮತ್ತೆ', skip: 'ಬಿಡಿ', end: 'ಮುಗಿಸಿ', yes: 'ಹೌದು, ನೋವಿದೆ', no: 'ನೋವಿಲ್ಲ', summary: 'ಸಾರಾಂಶ ನೋಡಿ', rep: 'ಬಾರಿ', set: 'ಸೆಟ್' },
}
type Info = { of: (n: number, all: number) => string; sheet: string; warning: string; willAsk: string; willTap: string; back: string; phoneVoice: string; mayDim: string; mic: Record<MicStatus, string> }
const EN: Info = {
  of: (n, all) => `Exercise ${n} of ${all}`, sheet: 'On your sheet', warning: 'Warning on your sheet', willAsk: 'Your phone will ask to use the microphone.', willTap: 'You will use the buttons on the screen.', back: 'Go back',
  phoneVoice: 'Using this phone’s own voice', mayDim: 'Your screen may turn off',
  mic: { off: 'Buttons only', starting: 'Connecting microphone', listening: 'Listening', denied: 'No microphone. Use the buttons.', lost: 'Voice control lost. Use the buttons.' },
}
// Kannada uses the English text here until a native speaker has checked it.
const INFO: Record<Lang, Info> = {
  'en-IN': EN, 'kn-IN': EN,
  'hi-IN': {
    of: (n, all) => `एक्सरसाइज़ ${n} / ${all}`, sheet: 'आपकी शीट पर', warning: 'शीट पर चेतावनी', willAsk: 'फ़ोन माइक इस्तेमाल करने की इजाज़त माँगेगा।', willTap: 'आप स्क्रीन के बटन इस्तेमाल करेंगे।', back: 'वापस जाएँ',
    phoneVoice: 'फ़ोन की अपनी आवाज़ चल रही है', mayDim: 'स्क्रीन बंद हो सकती है',
    mic: { off: 'सिर्फ़ बटन', starting: 'माइक जुड़ रहा है', listening: 'सुन रहा हूँ', denied: 'माइक नहीं मिला। बटन दबाइए।', lost: 'आवाज़ सुनना बंद हो गया। बटन दबाइए।' },
  },
}
const PHASE: Partial<Record<Phase, Label>> = {
  instructing: 'instructing', ready: 'ready', exercising: 'exercising', holding: 'holding', resting: 'resting', paused: 'paused', pain_stopped: 'stopped', completed: 'summary',
}

export function SessionScreen({ plan, lang, sarvam, withMic, onDone, onBack }: { plan: Plan; lang: Lang; sarvam: boolean; withMic: boolean; onDone: (s: Session) => void; onBack: () => void }) {
  const { session: s, mic, backupVoice, awake, debug, start, command, dispatch, hear } = useSession(plan, lang, sarvam)
  const t = T[lang]
  const info = INFO[lang]
  const infoLang = info === EN ? 'en' : lang
  const e = current(s)
  const done = useRef(false)
  // These two moments replace every button, so move the reader to the new message instead of losing its place.
  const phaseRef = useRef<HTMLParagraphElement>(null)
  const urgent = s.phase === 'pain_stopped' ? 'stopped' : s.asking_pain ? 'asking' : null
  useEffect(() => { if (urgent) phaseRef.current?.focus({ preventScroll: true }) }, [urgent])
  useEffect(() => { if (s.phase === 'summary' && !done.current) { done.current = true; onDone(s) } }, [s, onDone])

  if (s.seq === 0) {
    // The tap itself is what lets the phone play sound and open the microphone.
    return <main className="stage"><button className="begin" lang={lang} onClick={() => start(withMic)}>{t.tap}</button><div className="begin-note" lang={infoLang}><p>{withMic ? info.willAsk : info.willTap}</p><button className="link" onClick={onBack}>{info.back}</button></div></main>
  }

  const secs = s.remaining_ms === null ? null : Math.ceil(s.remaining_ms / 1000)
  const counted = !!e.repetitions && !!e.hold_seconds && !e.duration_seconds
  const timed = secs !== null && (s.phase === 'holding' || s.phase === 'resting' || (s.phase === 'exercising' && !!e.duration_seconds))
  const big = timed ? secs : counted && s.phase === 'exercising' ? s.rep : null
  const working = s.phase === 'exercising' || s.phase === 'holding'
  const stopped = s.phase === 'pain_stopped'
  const status = [info.mic[mic], backupVoice && info.phoneVoice, !awake && info.mayDim].filter(Boolean).join(' · ')
  const parts = stopped ? [] : sheetParts(e, s.line)
  // The big word already says these, and the sheet shows the rest.
  const caption = s.line && !['count', 'hold', 'timed_start'].includes(s.line.kind)

  return (
    <main className={`stage ${s.phase}`}>
      <p className={`mic ${mic}`} role="status" lang={infoLang}>{status}</p>

      <div className="now" lang={lang}>
        <p className="count" lang={infoLang}>{info.of(s.index + 1, s.exercises.length)}</p>
        <h1>{e.name}</h1>
        <p className="phase" aria-live="polite" ref={phaseRef} tabIndex={-1}>{t[PHASE[s.phase] ?? 'ready']}</p>
        {big !== null && <p className="big">{big}</p>}
        {!stopped && (
          <p className="where">
            {counted && <span>{t.rep} {s.rep}/{e.repetitions}</span>}
            {!counted && e.repetitions && <span>{e.repetitions} {t.rep}</span>}
            {e.sets && <span>{t.set} {s.set}/{e.sets}</span>}
          </p>
        )}
        {caption && <p className="caption">{render(s.line!, e, lang)}</p>}
        {parts.length > 0 && (
          <div className="strip">
            <b lang={infoLang}>{info.sheet}</b>
            <p lang="und">{parts.map((p, i) => <Fragment key={i}>{p.warning ? <strong>{p.lit ? <mark>{p.text.trimEnd()}</mark> : p.text.trimEnd()}</strong> : p.lit ? <mark>{p.text.trimEnd()}</mark> : p.text.trimEnd()}{' '}</Fragment>)}</p>
          </div>
        )}
        {e.precautions_text && !stopped && !parts.some((p) => p.warning) && <p className="warn"><span lang={infoLang}>{info.warning}</span>: {e.precautions_text}</p>}
      </div>

      {stopped ? (
        <div className="pad" lang={lang}>
          {s.line?.kind === 'severe' && <a className="button danger wide" href="tel:112">112</a>}
          <button className="wide" onClick={() => dispatch({ type: 'FINISH' })}>{t.summary}</button>
        </div>
      ) : s.asking_pain ? (
        <div className="pad" lang={lang}>
          <button className="danger wide" onClick={() => dispatch({ type: 'PAIN_ANSWER', pain: true, via: 'touch' })}>{t.yes}</button>
          <button className="wide" onClick={() => dispatch({ type: 'PAIN_ANSWER', pain: false, via: 'touch' })}>{t.no}</button>
        </div>
      ) : (
        <>
          <div className="more" lang={lang}>
            {working ? <button onClick={() => command('completed')}>{t.done}</button> : s.phase !== 'paused' && <button onClick={() => command('pause')}>{t.pause}</button>}
            <button onClick={() => command('repeat')}>{t.repeat}</button>
            <button onClick={() => command('skip')}>{t.skip}</button>
            <button onClick={() => command('stop')}>{t.end}</button>
          </div>
          <div className="pad" lang={lang}>
            {working ? <button className="primary" onClick={() => command('pause')}>{t.pause}</button> : <button className="primary" onClick={() => command('resume')}>{t.start}</button>}
            <button className="danger" onClick={() => command('pain_or_problem')}>{t.pain}</button>
          </div>
        </>
      )}
      {DEBUG && <Debug rows={debug} hear={hear} state={`${s.phase} set ${s.set} rep ${s.rep}`} />}
    </main>
  )
}

/** ?debug=1: type what the microphone would hear, and see how it was understood. */
function Debug({ rows, hear, state }: { rows: ReturnType<typeof useSession>['debug']; hear: ReturnType<typeof useSession>['hear']; state: string }) {
  const [text, setText] = useState('')
  const n = useRef(1_000_000)
  return (
    <form className="debug" onSubmit={(ev) => { ev.preventDefault(); const utterance = n.current++; hear({ type: 'speech_start', utterance }); hear({ type: 'final', text, utterance }); setText('') }}>
      <input value={text} onChange={(ev) => setText(ev.target.value)} placeholder="Type a voice command" aria-label="Type a voice command" />
      <p>{state}</p>
      <ol>{rows.map((r, i) => <li key={i}>{r.heard} → {r.result}{r.ms !== null && ` (${r.ms} ms from speech start)`}</li>)}</ol>
    </form>
  )
}
