import { useEffect, useRef, useState } from 'react'
import { MOVE_MS } from '../shared/engine.ts'
import { cameraMove } from '../shared/form.ts'
import { byTouch, render } from '../shared/lines.ts'
import { moveFor } from '../shared/moves.ts'
import { sameNumbers } from '../shared/plan.ts'
import { isTrial, TRIAL, TRIAL_WORDS, type Trial } from '../shared/trial.ts'
import type { Exercise, Lang, Plan } from '../shared/types.ts'
import type { Profile } from '../shared/context.ts'
import { TALKS } from '../shared/reply.ts'
import { About, alarming } from './About.tsx'
import { sidesFor } from './Amounts.tsx'
import { loadPose } from './camera.ts'
import { Stills } from './Figure.tsx'
import { ownName } from '../shared/library.ts'
import { Icon } from './Icon.tsx'
import type { Who } from './person.ts'
import { DEBUG } from './useSession.ts'
import { inOwnWords, words } from './words.ts'

// A language stays marked as a trial until docs/EVALUATION.md records a full spoken test.
export const LANGS: { id: Lang; name: string; note?: string }[] = [
  { id: 'hi-IN', name: 'हिन्दी' }, { id: 'en-IN', name: 'English' }, { id: 'kn-IN', name: 'ಕನ್ನಡ', note: 'trial' },
  { id: 'ta-IN', name: 'தமிழ்', note: 'trial' }, { id: 'te-IN', name: 'తెలుగు', note: 'trial' }, { id: 'bn-IN', name: 'বাংলা', note: 'trial' }, { id: 'mr-IN', name: 'मराठी', note: 'trial' },
  { id: 'gu-IN', name: 'ગુજરાતી', note: 'trial' }, { id: 'ml-IN', name: 'മലയാളം', note: 'trial' }, { id: 'pa-IN', name: 'ਪੰਜਾਬੀ', note: 'trial' }, { id: 'od-IN', name: 'ଓଡ଼ିଆ', note: 'trial' },
]
export const WORDS: Record<Lang, [string, string][]> = {
  'hi-IN': [['शुरू', 'start'], ['रुको', 'pause'], ['फिर से', 'repeat'], ['हो गया', 'done'], ['अगला', 'next'], ['कौन सा पैर?', 'which side'], ['कितने बचे?', 'how many left'], ['दर्द हो रहा है', 'stop for pain'], ['बंद करो', 'end']],
  'en-IN': [['start', ''], ['stop', 'pause'], ['repeat', ''], ['done', ''], ['next', ''], ['which side?', ''], ['how many left?', ''], ['it hurts', 'stop for pain'], ['end session', '']],
  'kn-IN': [['ಶುರು', 'start'], ['ನಿಲ್ಲಿಸಿ', 'pause'], ['ಮತ್ತೆ ಹೇಳಿ', 'repeat'], ['ಆಯ್ತು', 'done'], ['ಮುಂದೆ', 'next'], ['ನೋವು', 'stop for pain'], ['ಮುಗಿಸಿ', 'end']],
  ...(Object.fromEntries(TRIAL.map((l) => [l, TRIAL_WORDS[l].hints])) as Record<Trial, [string, string][]>),
}

/** After this the sheet's own words are used, so a stuck service cannot block the session. */
const WORDING_LIMIT_MS = 25_000

export function Ready({ about, setAbout, plan: confirmed, shown, onDraft, withCamera, lang, choice, setLang, who, setWho, sarvam, onBack, onSave, onStart }: {
  /** Left out for our own samples. */
  onSave?: (p: Plan, figures: string[], camera: boolean) => void;
  /** Exercises whose picture was already approved, and which have not changed since. */
  /** null: the voice cannot hold a conversation, so there is nothing to ask. */
  about: Profile | null; setAbout: (p: Profile) => void; shown: string[]; onDraft: (p: Plan, figures: string[]) => void; plan: Plan; withCamera: boolean; lang: Lang; choice: Lang; setLang: (l: Lang) => void; who: Who; setWho: (w: Who) => void; sarvam: boolean; onBack: (p: Plan) => void; onStart: (p: Plan, mic: boolean, figures: string[], camera: boolean) => void
}) {
  const [plan, setPlan] = useState(confirmed)
  const [wording, setWording] = useState<'idle' | 'loading' | 'failed'>('idle')
  // We drew the figures for our own sample. On anyone else's sheet, only they know what they were shown.
  const [same, setSame] = useState<Record<string, boolean>>(() => Object.fromEntries((confirmed.source === 'sample' ? confirmed.exercises.map((e) => e.id) : shown).map((id) => [id, true])))
  useEffect(() => { onDraft(plan, Object.keys(same).filter((id) => same[id])) }, [plan, same, onDraft])
  const [editing, setEditing] = useState<string[]>([])
  const [camera, setCamera] = useState<'off' | 'loading' | 'on' | 'failed'>('off')
  const chosen = useRef(false)
  const changed = useRef(new Set<string>())
  const w = words(lang)
  const active = plan.exercises.filter((e) => !e.excluded)
  // A change here is not in the other language yet, so that falls back to the sheet's own words.
  const setSpoken = (id: string, text: string) => setPlan((p) => ({ ...p, exercises: p.exercises.map((e) => (e.id === id ? { ...e, spoken: { [lang]: text } } : e)) }))
  // They may answer in the other language, so its wording has to be checked here too.
  const other = lang === 'hi-IN' ? 'en-IN' : lang === 'en-IN' ? 'hi-IN' : null

  useEffect(() => {
    const abort = new AbortController()
    const limit = setTimeout(() => abort.abort('slow'), WORDING_LIMIT_MS)
    /** Adds the wording for one language. False if any of it is missing. */
    const write = async (l: Lang): Promise<boolean> => {
      const need = plan.exercises.filter((e) => !e.excluded && e.instruction_text && e.spoken[l] === undefined)
      if (!need.length || !sarvam) return true
      const r = await fetch('/api/wording', {
        method: 'POST', headers: { 'content-type': 'application/json' }, signal: abort.signal,
        body: JSON.stringify({ lang: l, texts: need.map((e) => e.instruction_text) }),
      })
      if (!r.ok) throw new Error()
      const { texts } = (await r.json()) as { texts: (string | null)[] }
      const byId = new Map(need.map((e, i) => [e.id, texts[i]]))
      // If the user has changed the wording meanwhile, theirs stands.
      setPlan((p) => ({ ...p, exercises: p.exercises.map((e) => (byId.get(e.id) && !changed.current.has(e.id) ? { ...e, spoken: { ...e.spoken, [l]: byId.get(e.id)! } } : e)) }))
      return texts.every(Boolean)
    }
    setWording('loading')
    // Without the second one, the sheet's own words are spoken.
    if (other) write(other).catch(() => {})
    write(lang).then((all) => setWording(all ? 'idle' : 'failed')).catch(() => { if (!abort.signal.aborted || abort.signal.reason === 'slow') setWording('failed') }).finally(() => clearTimeout(limit))
    return () => { clearTimeout(limit); abort.abort() }
    // Runs once per language: later edits belong to the user.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, sarvam])

  const changedNumbers = active.filter((e) => e.instruction_text && e.spoken[lang] !== undefined && !sameNumbers(e.instruction_text, e.spoken[lang]!))
  const usesHoldPacing = active.some((e) => e.repetitions && e.hold_seconds && !e.duration_seconds)
  /** Our name for the movement, unless the user has said that this is not what they were shown. */
  const named = (e: Exercise) => (same[e.id] === false ? null : ownName(e, lang))
  const agreed = () => active.filter((e) => same[e.id] && moveFor(e)).map((e) => e.id)
  const begin = (mic: boolean) => onStart(plan, mic, agreed(), camera === 'on')
  const watched = 'mediaDevices' in navigator ? active.filter((e) => cameraMove(e, DEBUG, same[e.id] === true)) : []
  const useCamera = (on: boolean) => {
    chosen.current = on
    setCamera(on ? 'loading' : 'off')
    if (on) loadPose().then(() => chosen.current && setCamera('on'), () => chosen.current && setCamera('failed'))
  }
  // They asked for the camera on the first page.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (withCamera) useCamera(true) }, [])
  const unanswered = active.filter((e) => moveFor(e) && same[e.id] === undefined)
  /** A picture left unanswered would quietly turn into words, so Start leads to the question first. */
  const go = (then: () => void) => {
    if (!unanswered.length) return then()
    const ask = document.getElementById(`${unanswered[0]!.id}-same`)
    ask?.scrollIntoView({ block: innerHeight < 620 ? 'start' : 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    ask?.parentElement?.querySelector('button')?.focus({ preventScroll: true })
  }
  const asks = about && sarvam && TALKS.includes(lang) ? about : null
  /** With no microphone there is nobody to say "start" to. */
  const tapped = (line: string) => (sarvam ? line : byTouch(line))
  const blocked = choice !== lang || (!!asks && alarming(asks)) || camera === 'loading' || wording === 'loading' || changedNumbers.length > 0

  return (
    <main className="ready">
      <h1>{w('Your plan for today')}</h1>
      <label className="voice"><b>{w('Voice language')}</b>
        <select value={choice} onChange={(e) => setLang(e.target.value as Lang)}>
          {LANGS.map((l) => <option key={l.id} value={l.id} lang={l.id}>{l.name}{l.note && ` (${w(l.note)})`}</option>)}
        </select>
      </label>
      {sarvam && <p className="small">{w(isTrial(lang) ? 'This language is new here and has not been checked by a native speaker.' : 'Speak Hindi, English or Kannada. It answers in the language you use.')}</p>}

      <section>
        {active.some((e) => moveFor(e)) && (
          <div className="who">
            <p id="who">{w('Who should show you the exercises?')}</p>
            <div className="yesno" role="group" aria-labelledby="who">
              <button aria-pressed={who === 'man'} onClick={() => setWho('man')}>{w('Man')}</button>
              <button aria-pressed={who === 'woman'} onClick={() => setWho('woman')}>{w('Woman')}</button>
            </div>
          </div>
        )}
        {wording === 'loading' && <p className="notice" role="status">{w('Writing this in your language')}</p>}
        {wording === 'failed' && <p className="notice bad" role="alert">{w('Some instructions could not be put into this language. They stay in the sheet’s own words.')}</p>}
        <p className="small">{w('Check that each picture and instruction means the same as your sheet.')}</p>
        <ol className="plan">
          {active.map((e) => {
            const move = moveFor(e)
            const wrong = changedNumbers.includes(e)
            const open = editing.includes(e.id) || wrong
            const spoken = e.spoken[lang] ?? e.instruction_text
            const question = move && (
              <div className={`look ${same[e.id] === undefined ? 'needed' : ''}`}>
                <p id={`${e.id}-same`}><b>{w('Is this what your physio showed you?')}</b></p>
                <div className="yesno" role="group" aria-labelledby={`${e.id}-same`}>
                  <button aria-pressed={same[e.id] === true} onClick={() => setSame((s) => ({ ...s, [e.id]: true }))}>{w('Yes, show it')}</button>
                  <button aria-pressed={same[e.id] === false} onClick={() => setSame((s) => ({ ...s, [e.id]: false }))}>{w('No, use words')}</button>
                </div>
              </div>
            )
            return (
              <li key={e.id}>
                <h2>{named(e) ?? e.name}{named(e) && <small lang="und">{e.name}</small>}</h2>
                <p className="amount" lang={lang}>{tapped(render({ kind: 'instruction' }, { ...e, name: null, instruction_text: null, spoken: {} }, lang))}</p>
                {move && <Stills move={move} who={who} label={w('{name}: start and end position', { name: e.name! })} />}
                {!move && !e.side && sidesFor(e).length > 1 && <p className="small">{w('To see a figure, tap “Change the plan” and choose the side.')}</p>}
                {/* On a real sheet only the user knows what they were shown, so the question is never tucked away. */}
                {(plan.source !== 'sample' || open) && question}
                {spoken && !open && <p className="spoken" lang={lang}>{spoken}</p>}
                {spoken && open && (
                  <textarea lang={lang} rows={2} maxLength={600} aria-label={w('Spoken wording for {name}', { name: e.name! })} value={spoken} onChange={(ev) => { setEditing((x) => (x.includes(e.id) ? x : [...x, e.id])); changed.current.add(e.id); setSpoken(e.id, ev.target.value) }} />
                )}
                {sarvam && other && e.spoken[other] && e.spoken[other] !== e.instruction_text && <p className="small">{other === 'hi-IN' ? w('If you speak Hindi:') : w('If you speak English:')} <span lang={other}>{e.spoken[other]}</span></p>}
                {wrong && <p className="bad">{w('The numbers here differ from your sheet.')}</p>}
                {spoken !== e.instruction_text && <p className="small">{w('Your sheet:')} {e.instruction_text}</p>}
                {e.precautions_text && <p className="warn"><span className="hidden">{w('Warning on your sheet:')} </span>{e.precautions_text}</p>}
                {!open && (spoken || move) && <button className="link" aria-label={`${w('Change this')}: ${e.name}`} onClick={() => setEditing((x) => [...x, e.id])}><Icon name="pen" />{w('Change this')}</button>}
              </li>
            )
          })}
        </ol>
        {usesHoldPacing && <p className="small">{w('The app leaves {n} seconds to move into and out of each hold. That gap is the app’s, not your sheet’s. Say “slower” to make it longer.', { n: MOVE_MS / 1000 })}</p>}
      </section>

      {watched.length > 0 && (
        <section className="who">
          <h2 id="count">{w('Should the camera follow your form?')}</h2>
          <p className="small">{w('For: {list}', { list: watched.map((e) => named(e) ?? e.name).join(', ') })}</p>
          <div className="yesno" role="group" aria-labelledby="count">
            <button aria-pressed={camera === 'on' || camera === 'loading'} onClick={() => useCamera(true)}>{w('Yes, use camera')}</button>
            <button aria-pressed={camera === 'off' || camera === 'failed'} onClick={() => useCamera(false)}>{w('No camera')}</button>
          </div>
          {camera === 'loading' && <p className="notice" role="status">{w('Getting the camera ready')}</p>}
          {camera === 'failed' && <p className="notice bad" role="alert">{w('Camera counting could not load. You can start without it.')}</p>}
          <p className="small">{w('It counts and gives simple cues. It can be wrong, it cannot tell if an exercise is safe for you, and it does not replace your physio.')} {w('The picture stays on your phone. The first time, this downloads about 10 MB.')}</p>
        </section>
      )}

      {asks && <About profile={asks} setProfile={setAbout} w={w} />}

      <details className="words-of-sheet">
        <summary>{w('What you can say')}</summary>
        <ul className="words" lang={lang}>{WORDS[lang].map(([w, m]) => <li key={w} className={m === 'stop for pain' ? 'hurts' : ''}><b>{w}</b>{m && !inOwnWords(lang) && <span lang="en">{m}</span>}</li>)}</ul>
        {asks && <p className="small">{w('You can also just ask, for example “Why am I doing this one?”')}</p>}
        <p className="small">{w('Keep the phone close, with the volume up. Large buttons do the same things.')}</p>
      </details>

      <div className="dock">
        {unanswered.length > 0 && <p role="status">{w('Is each picture what your physio showed you? Left to answer: {n}.', { n: unanswered.length })}</p>}
        <button className="primary" disabled={blocked} onClick={() => go(() => begin(sarvam))}>{w(sarvam ? 'Turn on microphone and start' : 'Start with buttons')}</button>
        <div className="row">
          {sarvam && <button className="link" disabled={blocked} onClick={() => go(() => begin(false))}>{w('Start without microphone')}</button>}
          {onSave && <button className="link" disabled={blocked} onClick={() => go(() => onSave(plan, agreed(), camera === 'on'))}>{w('Save for later')}</button>}
          <button className="link" onClick={() => onBack(plan)}>{w('Change the plan')}</button>
        </div>
      </div>
    </main>
  )
}
