import { useEffect, useRef, useState } from 'react'
import { current, type Phase, type Session } from '../shared/engine.ts'
import { render } from '../shared/lines.ts'
import type { Lang, Plan } from '../shared/types.ts'
import { DEBUG, useSession } from './useSession.ts'

type Label = 'tap' | 'instructing' | 'ready' | 'exercising' | 'holding' | 'resting' | 'paused' | 'stopped' | 'start' | 'pause' | 'pain' | 'done' | 'repeat' | 'skip' | 'end' | 'yes' | 'no' | 'summary' | 'rep' | 'set'
const T: Record<Lang, Record<Label, string>> = {
  'en-IN': { tap: 'Tap to begin', instructing: 'Listen', ready: 'Get ready', exercising: 'Move', holding: 'Hold', resting: 'Rest', paused: 'Paused', stopped: 'Stopped', start: 'Start', pause: 'Pause', pain: 'I have pain', done: 'Done', repeat: 'Repeat', skip: 'Skip', end: 'End', yes: 'Yes, pain', no: 'No pain', summary: 'See summary', rep: 'Rep', set: 'Set' },
  'hi-IN': { tap: 'शुरू करने के लिए दबाएँ', instructing: 'सुनिए', ready: 'तैयार हो जाइए', exercising: 'कीजिए', holding: 'होल्ड', resting: 'आराम', paused: 'रुका हुआ है', stopped: 'रोक दिया', start: 'शुरू', pause: 'रुको', pain: 'दर्द है', done: 'हो गया', repeat: 'फिर से', skip: 'छोड़ो', end: 'बंद करो', yes: 'हाँ, दर्द है', no: 'दर्द नहीं है', summary: 'सारांश देखें', rep: 'बार', set: 'सेट' },
  'kn-IN': { tap: 'ಶುರು ಮಾಡಲು ಒತ್ತಿ', instructing: 'ಕೇಳಿ', ready: 'ಸಿದ್ಧರಾಗಿ', exercising: 'ಮಾಡಿ', holding: 'ಹಿಡಿದಿಡಿ', resting: 'ವಿಶ್ರಾಂತಿ', paused: 'ನಿಂತಿದೆ', stopped: 'ನಿಲ್ಲಿಸಲಾಗಿದೆ', start: 'ಶುರು', pause: 'ನಿಲ್ಲಿಸಿ', pain: 'ನೋವಿದೆ', done: 'ಆಯ್ತು', repeat: 'ಮತ್ತೆ', skip: 'ಬಿಡಿ', end: 'ಮುಗಿಸಿ', yes: 'ಹೌದು, ನೋವಿದೆ', no: 'ನೋವಿಲ್ಲ', summary: 'ಸಾರಾಂಶ ನೋಡಿ', rep: 'ಬಾರಿ', set: 'ಸೆಟ್' },
}
const PHASE: Partial<Record<Phase, Label>> = {
  instructing: 'instructing', ready: 'ready', exercising: 'exercising', holding: 'holding', resting: 'resting', paused: 'paused', pain_stopped: 'stopped', completed: 'summary',
}

export function SessionScreen({ plan, lang, sarvam, withMic, onDone }: { plan: Plan; lang: Lang; sarvam: boolean; withMic: boolean; onDone: (s: Session) => void }) {
  const { session: s, mic, backupVoice, awake, debug, start, command, dispatch, hear } = useSession(plan, lang, sarvam)
  const t = T[lang]
  const e = current(s)
  const done = useRef(false)
  useEffect(() => { if (s.phase === 'summary' && !done.current) { done.current = true; onDone(s) } }, [s, onDone])

  if (s.seq === 0) {
    // The tap itself is what lets the phone play sound and open the microphone.
    return <main className="stage"><button className="begin" lang={lang} onClick={() => start(withMic)}>{t.tap}</button><p>{withMic ? 'Your phone will ask to use the microphone.' : 'You will use the buttons on the screen.'}</p></main>
  }

  const secs = s.remaining_ms === null ? null : Math.ceil(s.remaining_ms / 1000)
  const counted = !!e.repetitions && !!e.hold_seconds && !e.duration_seconds
  const timed = secs !== null && (s.phase === 'holding' || s.phase === 'resting' || (s.phase === 'exercising' && !!e.duration_seconds))
  const big = timed ? secs : counted && s.phase === 'exercising' ? s.rep : null
  const working = s.phase === 'exercising' || s.phase === 'holding'
  const stopped = s.phase === 'pain_stopped'
  const micText = { off: 'Buttons only', starting: 'Connecting microphone', listening: 'Listening', denied: 'No microphone. Use the buttons.', lost: 'Voice control lost. Use the buttons.' }[mic]

  return (
    <main className={`stage ${s.phase}`}>
      <p className={`mic ${mic}`} role="status">{micText}{backupVoice && '. Using this phone’s own voice'}{!awake && '. Your screen may turn off'}</p>

      <div className="now" lang={lang}>
        <p className="count" lang="en">{s.index + 1} of {s.exercises.length}</p>
        <h1>{e.name}</h1>
        <p className="phase" aria-live="polite">{t[PHASE[s.phase] ?? 'ready']}</p>
        {big !== null && <p className="big">{big}</p>}
        {!stopped && (
          <p className="where">
            {counted && <span>{t.rep} {s.rep}/{e.repetitions}</span>}
            {!counted && e.repetitions && <span>{e.repetitions} {t.rep}</span>}
            {e.sets && <span>{t.set} {s.set}/{e.sets}</span>}
          </p>
        )}
        {s.line && s.line.kind !== 'count' && <p className="caption">{render(s.line, e, lang)}</p>}
        {e.precautions_text && !stopped && <p className="warn" lang="en">Warning on your sheet: {e.precautions_text}</p>}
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
        <div className="pad" lang={lang}>
          {working ? <button className="primary" onClick={() => command('pause')}>{t.pause}</button> : <button className="primary" onClick={() => command('resume')}>{t.start}</button>}
          <button className="danger" onClick={() => command('pain_or_problem')}>{t.pain}</button>
          {working ? <button className="wide" onClick={() => command('completed')}>{t.done}</button> : s.phase !== 'paused' && <button className="wide" onClick={() => command('pause')}>{t.pause}</button>}
          <div className="wide trio">
            <button onClick={() => command('repeat')}>{t.repeat}</button>
            <button onClick={() => command('skip')}>{t.skip}</button>
            <button onClick={() => command('stop')}>{t.end}</button>
          </div>
        </div>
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
