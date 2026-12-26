import { useEffect, useState } from 'react'
import { MOVE_MS } from '../shared/engine.ts'
import { render } from '../shared/lines.ts'
import { moveFor } from '../shared/moves.ts'
import { sameNumbers } from '../shared/plan.ts'
import type { Lang, Plan } from '../shared/types.ts'
import { Stills } from './Figure.tsx'
import { Icon } from './Icon.tsx'
import type { Who } from './person.ts'

// Kannada stays marked as a trial until docs/EVALUATION.md records a full spoken test.
export const LANGS: { id: Lang; name: string; note?: string }[] = [
  { id: 'hi-IN', name: 'हिन्दी' }, { id: 'en-IN', name: 'English' }, { id: 'kn-IN', name: 'ಕನ್ನಡ', note: 'trial' },
]
const WORDS: Record<Lang, [string, string][]> = {
  'hi-IN': [['शुरू', 'start'], ['रुको', 'pause'], ['फिर से', 'repeat'], ['हो गया', 'done'], ['अगला', 'next'], ['कौन सा पैर?', 'which side'], ['कितने बचे?', 'how many left'], ['दर्द हो रहा है', 'stop for pain'], ['बंद करो', 'end']],
  'en-IN': [['start', ''], ['stop', 'pause'], ['repeat', ''], ['done', ''], ['next', ''], ['which side?', ''], ['how many left?', ''], ['it hurts', 'stop for pain'], ['end session', '']],
  'kn-IN': [['ಶುರು', 'start'], ['ನಿಲ್ಲಿಸಿ', 'pause'], ['ಮತ್ತೆ ಹೇಳಿ', 'repeat'], ['ಆಯ್ತು', 'done'], ['ಮುಂದೆ', 'next'], ['ನೋವು', 'stop for pain'], ['ಮುಗಿಸಿ', 'end']],
}

/** After this the sheet's own words are used, so a stuck service cannot block the session. */
const WORDING_LIMIT_MS = 25_000

export function Ready({ plan: confirmed, lang, setLang, who, setWho, sarvam, onBack, onStart }: {
  plan: Plan; lang: Lang; setLang: (l: Lang) => void; who: Who; setWho: (w: Who) => void; sarvam: boolean; onBack: (p: Plan) => void; onStart: (p: Plan, mic: boolean, figures: string[]) => void
}) {
  const [plan, setPlan] = useState(confirmed)
  const [wording, setWording] = useState<'idle' | 'loading' | 'failed'>('idle')
  // We drew the figures for our own sample. On anyone else's sheet, only they know what they were shown.
  const [same, setSame] = useState<Record<string, boolean>>(() => (confirmed.source === 'sample' ? Object.fromEntries(confirmed.exercises.map((e) => [e.id, true])) : {}))
  const [editing, setEditing] = useState<string[]>([])
  const active = plan.exercises.filter((e) => !e.excluded)
  const setSpoken = (id: string, text: string) => setPlan((p) => ({ ...p, exercises: p.exercises.map((e) => (e.id === id ? { ...e, spoken: { ...e.spoken, [lang]: text } } : e)) }))

  useEffect(() => {
    const need = plan.exercises.filter((e) => !e.excluded && e.instruction_text && e.spoken[lang] === undefined)
    if (!need.length || !sarvam) return setWording('idle')
    const abort = new AbortController()
    const limit = setTimeout(() => abort.abort('slow'), WORDING_LIMIT_MS)
    setWording('loading')
    fetch('/api/wording', {
      method: 'POST', headers: { 'content-type': 'application/json' }, signal: abort.signal,
      body: JSON.stringify({ lang, texts: need.map((e) => e.instruction_text) }),
    }).then(async (r) => {
      if (!r.ok) throw new Error()
      const { texts } = (await r.json()) as { texts: (string | null)[] }
      const byId = new Map(need.map((e, i) => [e.id, texts[i]]))
      setPlan((p) => ({ ...p, exercises: p.exercises.map((e) => (byId.get(e.id) ? { ...e, spoken: { ...e.spoken, [lang]: byId.get(e.id)! } } : e)) }))
      setWording(texts.some((t) => !t) ? 'failed' : 'idle')
    }).catch(() => { if (!abort.signal.aborted || abort.signal.reason === 'slow') setWording('failed') }).finally(() => clearTimeout(limit))
    return () => { clearTimeout(limit); abort.abort() }
    // Runs once per language: later edits belong to the user.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, sarvam])

  const changedNumbers = active.filter((e) => e.instruction_text && e.spoken[lang] !== undefined && !sameNumbers(e.instruction_text, e.spoken[lang]!))
  const usesHoldPacing = active.some((e) => e.repetitions && e.hold_seconds && !e.duration_seconds)
  const begin = (mic: boolean) => onStart(plan, mic, active.filter((e) => same[e.id] && moveFor(e)).map((e) => e.id))
  const blocked = wording === 'loading' || changedNumbers.length > 0

  return (
    <main className="ready">
      <h1>Set up your session</h1>
      <div className="langs" role="group" aria-label="Language">
        {LANGS.map((l) => (
          <button key={l.id} aria-pressed={lang === l.id} lang={l.id} onClick={() => setLang(l.id)}>{l.name}{l.note && <small>{l.note}</small>}</button>
        ))}
      </div>

      <section>
        <h2>Your exercises</h2>
        {active.some((e) => moveFor(e)) && (
          <div className="who">
            <p id="who">Who should show you the exercises?</p>
            <div className="yesno" role="group" aria-labelledby="who">
              <button aria-pressed={who === 'man'} onClick={() => setWho('man')}>Man</button>
              <button aria-pressed={who === 'woman'} onClick={() => setWho('woman')}>Woman</button>
            </div>
          </div>
        )}
        {wording === 'loading' && <p className="notice" role="status">Writing this in your language</p>}
        {wording === 'failed' && <p className="notice bad" role="alert">Some instructions could not be put into this language. They stay in the sheet’s own words.</p>}
        <p className="small">Check that each picture and instruction means the same as your sheet.</p>
        {active.map((e) => (
          <div className="hear" key={e.id}>
            <h3>{e.name}</h3>
            {moveFor(e) && (
              <div className="look">
                <Stills move={moveFor(e)!} who={who} label={`${e.name}: start and end position`} />
                <p id={`${e.id}-same`}><b>Is this what your physio showed you?</b></p>
                <div className="yesno" role="group" aria-labelledby={`${e.id}-same`}>
                  <button aria-pressed={same[e.id] === true} onClick={() => setSame((s) => ({ ...s, [e.id]: true }))}>Yes, show it</button>
                  <button aria-pressed={same[e.id] === false} onClick={() => setSame((s) => ({ ...s, [e.id]: false }))}>No, use words</button>
                </div>
              </div>
            )}
            {e.instruction_text && !(editing.includes(e.id) || changedNumbers.includes(e)) && <>
              <p className="spoken" lang={lang}>{e.spoken[lang] ?? e.instruction_text}</p>
              {(e.spoken[lang] ?? e.instruction_text) !== e.instruction_text && <p className="small">Your sheet: {e.instruction_text}</p>}
              <button className="link" aria-label={`Change the wording for ${e.name}`} onClick={() => setEditing((x) => [...x, e.id])}><Icon name="pen" />Change the wording</button>
            </>}
            {e.instruction_text && (editing.includes(e.id) || changedNumbers.includes(e)) && (
              <textarea lang={lang} rows={2} maxLength={600} aria-label={`Spoken wording for ${e.name}`} value={e.spoken[lang] ?? e.instruction_text} onChange={(ev) => { setEditing((x) => (x.includes(e.id) ? x : [...x, e.id])); setSpoken(e.id, ev.target.value) }} />
            )}
            {changedNumbers.includes(e) && <p className="bad">The numbers here differ from your sheet.</p>}
            <p className="small" lang={lang}>{render({ kind: 'instruction' }, { ...e, name: null, instruction_text: null, spoken: {} }, lang)}</p>
            {e.precautions_text && <p className="warn"><span className="hidden">Warning on your sheet: </span>{e.precautions_text}</p>}
          </div>
        ))}
        {usesHoldPacing && <p className="small">The app leaves {MOVE_MS / 1000} seconds to move into and out of each hold. That gap is the app’s, not your sheet’s. Say “slower” to make it longer.</p>}
      </section>

      <section>
        <h2>What you can say</h2>
        <ul className="words" lang={lang}>{WORDS[lang].map(([w, m]) => <li key={w} className={m === 'stop for pain' ? 'hurts' : ''}><b>{w}</b>{m && <span lang="en">{m}</span>}</li>)}</ul>
        <p className="small">Keep the phone close, with the volume up. Large buttons do the same things.</p>
      </section>

      <div className="dock">
        <button className="primary" disabled={blocked} onClick={() => begin(sarvam)}>{sarvam ? 'Turn on microphone and start' : 'Start with buttons'}</button>
        <div className="row">
          {sarvam && <button className="link" disabled={blocked} onClick={() => begin(false)}>Start without microphone</button>}
          <button className="link" onClick={() => onBack(plan)}>Change the plan</button>
        </div>
      </div>
    </main>
  )
}
