import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { Session } from '../shared/engine.ts'
import { cameraMove } from '../shared/form.ts'
import { confirmPlan, emptyExercise } from '../shared/plan.ts'
import { samplePlan, workoutPlan } from '../shared/sample.ts'
import { moveFor, type Move } from '../shared/moves.ts'
import { isTrial } from '../shared/trial.ts'
import type { ExtractStatus, Lang, Plan } from '../shared/types.ts'
import { Amounts, pickedPlan } from './Amounts.tsx'
import { Confirm } from './Confirm.tsx'
import { Figure } from './Figure.tsx'
import { loadHistory } from './history.ts'
import { Recent } from './Recent.tsx'
import { Icon } from './Icon.tsx'
import { Library } from './Library.tsx'
import type { Who } from './person.ts'
import { LANGS, Ready } from './Ready.tsx'
import { SessionScreen } from './SessionScreen.tsx'
import { Summary } from './Summary.tsx'
import { inHindi, words } from './words.ts'

type Step =
  | { at: 'setup'; error?: string }
  | { at: 'reading' }
  | { at: 'confirm'; plan: Plan }
  | { at: 'amounts'; plan: Plan }
  | { at: 'ready'; plan: Plan; camera?: boolean }
  | { at: 'session'; plan: Plan; mic: boolean; camera: boolean; figures: string[] }
  | { at: 'summary'; session: Session; sample: boolean }

const SAMPLE_IMAGE = '/samples/sheet-1-knee.png'
const HERO: Move = { id: 'knee_extension', side: 'right' }
/** Check the sheet, set up, exercise. */
const STEPS: Partial<Record<Step['at'], number>> = { reading: 1, confirm: 1, amounts: 2, ready: 2 }
const HEALTH_WAIT_MS = 5000 // then the buttons work anyway, without voice
const READ_LIMIT_MS = 120_000
const MISSED_CHECKS = 5 // in a row, before a reading is given up

export function App() {
  const [step, setStep] = useState<Step>({ at: 'setup' })
  const [lang, setLang] = useState<Lang>('en-IN')
  const [sarvam, setSarvam] = useState(false)
  /** Until the server has answered, a one-tap start would run without voice. */
  const [checked, setChecked] = useState(false)
  const [image, setImage] = useState<string | null>(null)
  const [who, setWho] = useState<Who>('man')
  const [noFigure, setNoFigure] = useState(false)
  const [kept, setKept] = useState(() => loadHistory().on)
  const w = words(lang)
  const ui = inHindi(lang) ? 'hi' : 'en'
  const stays = step.at === 'summary' && kept
  const reading = useRef<AbortController | null>(null)

  useEffect(() => {
    const limit = setTimeout(() => setChecked(true), HEALTH_WAIT_MS)
    fetch('/api/health').then((r) => r.json()).then((h: { sarvam: boolean }) => setSarvam(h.sarvam), () => setSarvam(false)).finally(() => { clearTimeout(limit); setChecked(true) })
    return () => clearTimeout(limit)
  }, [])
  useEffect(() => { document.documentElement.lang = ui }, [ui])
  useEffect(() => {
    window.scrollTo(0, 0)
    // Tells a screen reader that the screen has changed.
    const h = document.querySelector<HTMLElement>('main h1')
    if (h && step.at !== 'setup') { h.tabIndex = -1; h.focus({ preventScroll: true }) }
  }, [step.at])

  const showImage = (url: string | null) => setImage((old) => {
    if (old?.startsWith('blob:')) URL.revokeObjectURL(old)
    return url
  })
  const reset = () => {
    reading.current?.abort()
    showImage(null)
    setStep({ at: 'setup' })
  }

  async function read(file: File) {
    showImage(file.type.startsWith('image/') ? URL.createObjectURL(file) : null)
    setStep({ at: 'reading' })
    const abort = (reading.current = new AbortController())
    const limit = setTimeout(() => abort.abort('timeout'), READ_LIMIT_MS)
    let token: string | null = null
    try {
      const body = new FormData()
      body.set('file', file)
      const res = await fetch('/api/extract', { method: 'POST', body, signal: abort.signal })
      // A host that is down answers with a web page, not JSON.
      const out = (await res.json().catch(() => ({}))) as { token?: string; message?: string }
      if (!res.ok || !out.token) throw new Error(out.message ?? 'The sheet could not be sent.')
      token = out.token
      for (let missed = 0; ;) {
        await new Promise((r) => setTimeout(r, 1200))
        let s: ExtractStatus | { state?: undefined; message: string }
        try {
          s = await (await fetch(`/api/extract/${token}`, { signal: abort.signal })).json()
          missed = 0
        } catch (e) {
          // The server is still reading, so one lost check is no reason to start again.
          if (abort.signal.aborted) throw e
          if (++missed >= MISSED_CHECKS) throw new TypeError()
          continue
        }
        if (s.state === 'done') { setStep({ at: 'confirm', plan: s.plan }); break }
        if (s.state !== 'processing') throw new Error(s.message)
      }
    } catch (e) {
      if (abort.signal.aborted && abort.signal.reason !== 'timeout') return
      const why = abort.signal.aborted ? 'Reading took too long.' : e instanceof TypeError ? 'The connection dropped.' : (e as Error).message
      setStep({ at: 'setup', error: why })
    } finally {
      clearTimeout(limit)
      if (token) void fetch(`/api/extract/${token}`, { method: 'DELETE' }).catch(() => {})
    }
  }

  const readSample = async () => {
    const blob = await (await fetch(SAMPLE_IMAGE)).blob()
    await read(new File([blob], 'sample.png', { type: 'image/png' }))
  }

  const drawn = (plan: Plan) => plan.exercises.filter(moveFor).map((e) => e.id)
  /** The session opens inside this same tap, because a phone lets sound, microphone and camera start only then. */
  const launch = (plan: Plan, mic: boolean, figures = drawn(plan), camera = false) => flushSync(() => setStep({ at: 'session', plan, mic, camera, figures }))
  // Only our own samples may skip the checks: they are already typed in, and they are nobody's treatment.
  // A language on trial has no reviewed wording for them, so its plan page writes it and says it is new.
  const tryPlan = (plan: Plan, camera = false) => (isTrial(lang) ? setStep({ at: 'ready', plan, camera }) : launch(plan, sarvam, undefined, camera))
  const tryNow = () => { showImage(SAMPLE_IMAGE); tryPlan(confirmPlan(samplePlan(), Date.now())) }
  const tryCamera = () => {
    const all = workoutPlan()
    showImage(null)
    tryPlan(confirmPlan({ ...all, exercises: all.exercises.filter((e) => cameraMove(e)) }, Date.now()), true)
  }

  return (
    <>
      <header className="bar">
        <span className="brand">Swasth</span>
        {step.at !== 'session' && (
          <select className="tongue" aria-label={w('Language')} value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
            {LANGS.map((l) => <option key={l.id} value={l.id} lang={l.id}>{l.name}{l.note && ` (${w(l.note)})`}</option>)}
          </select>
        )}
        {step.at !== 'setup' && step.at !== 'session' && <button className="link" onClick={reset}>{w(stays ? 'Start over' : 'Delete and start over')}</button>}
        {STEPS[step.at] && <span className="steps" role="img" aria-label={w('Step {n} of 3', { n: STEPS[step.at]! })}>{[1, 2, 3].map((n) => <i key={n} className={n <= STEPS[step.at]! ? 'done' : ''} />)}</span>}
      </header>

      {step.at === 'setup' && (
        <main className="setup">
          <div className="hero">
            {!noFigure && <Figure key={who} move={HERO} who={who} at="demo" label={w('A figure sitting on a chair, slowly straightening the right knee')} onFail={() => setNoFigure(true)} />}
            <img className={noFigure ? 'alone' : ''} src={SAMPLE_IMAGE} alt={w('Sample home exercise sheet for a knee, with three exercises')} />
          </div>
          <h1>{w('Your physio’s sheet, shown and spoken.')}</h1>
          <p className="lead">{w('Prop up your phone and follow along. It counts with you and stops when you say so.')}</p>
          {step.error && <p className="notice bad" role="alert">{w(step.error)} {w('Try again with a clear, well-lit photo, or type the exercises in.')}</p>}

          <div className="stack">
            <button className="primary" disabled={!checked} onClick={tryNow}>{w('Try the demo')}</button>
            <label className={`button ${sarvam ? '' : 'off'}`}>
              <Icon name="camera" />{w('Photo of my sheet')}
              <input type="file" accept="image/jpeg,image/png,application/pdf" disabled={!sarvam}
                onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void read(f) }} />
            </label>
            {checked && !sarvam && <p className="small">{w('Photo reading is not connected on this server yet.')}</p>}
            <div className="two">
              <button onClick={() => document.getElementById('library')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}>{w('Pick my exercises')}</button>
              {'mediaDevices' in navigator && <button disabled={!checked} onClick={tryCamera}>{w('Squats, counted by camera')}</button>}
            </div>
          </div>
          <div className="row">
            <button className="link" onClick={() => { showImage(null); setStep({ at: 'confirm', plan: { source: 'manual', confirmed_at: null, exercises: [emptyExercise('ex1')] } }) }}>{w('Type it in')}</button>
            <button className="link" onClick={() => { if (sarvam) return void readSample(); showImage(SAMPLE_IMAGE); setStep({ at: 'confirm', plan: samplePlan() }) }}>{w('See it read a sample sheet')}</button>
          </div>
          <p className="small">{w('The demo and the squats are made-up samples, not a treatment plan.')} {sarvam && w('Your phone may ask for the microphone. If you say no, use the buttons.')} {w('Camera counting downloads about 10 MB the first time, and it can be wrong.')}</p>

          <Library who={who} setWho={setWho} w={w} onUse={(names) => {
            showImage(null)
            setStep({ at: 'amounts', plan: pickedPlan(names) })
          }} />

          <Recent lang={lang} />

          <section className="terms">
            <p><Icon name="shield" /><span>{w('This app repeats a sheet you already have. It does not give medical advice.')}</span></p>
            <p><Icon name="sheet" /><span>{w('Your sheet is sent to Sarvam for reading. Sarvam may retain uploaded documents and results under its data policy, so use the sample or manual entry if you do not want to upload a real sheet.')}</span></p>
            <p><Icon name="mic" /><span>{w('If you turn on the microphone, your voice is sent to Sarvam to recognise commands and write your note. This app keeps no copy of your sheet or voice. It keeps no session after you close it, unless you turn on a short history on this phone. Cover names and phone numbers before you take a photo.')}</span></p>
            <p><Icon name="camera" /><span>{w('The camera is optional. It is a mirror, and if you ask, it also counts and gives simple cues for most exercises we have drawn. It can be wrong. The picture stays on your phone and is never recorded or sent.')}</span></p>
          </section>
        </main>
      )}

      {step.at === 'reading' && (
        <main className="reading" aria-live="polite">
          {image && <img src={image} alt={w('The sheet you sent')} />}
          <h1>{w('Reading your sheet')}</h1>
          <p>{w('This can take up to a minute. You will check every detail before anything is spoken.')}</p>
          <button onClick={() => { showImage(null); reading.current?.abort(); setStep({ at: 'confirm', plan: { source: 'manual', confirmed_at: null, exercises: [emptyExercise('ex1')] } }) }}>{w('Type it in instead')}</button>
        </main>
      )}

      {step.at === 'confirm' && <Confirm lang={lang} who={who} initial={step.plan} image={image} onConfirm={(plan) => setStep({ at: 'ready', plan })} />}
      {step.at === 'amounts' && <Amounts initial={step.plan} lang={lang} who={who} sarvam={sarvam} onStart={(plan, mic, camera) => launch(plan, mic, undefined, camera)} onMore={(plan) => setStep({ at: 'confirm', plan })} />}
      {step.at === 'ready' && (
        <Ready plan={step.plan} withCamera={!!step.camera} lang={lang} setLang={setLang} who={who} setWho={setWho} sarvam={sarvam}
          onBack={(plan) => setStep({ at: 'confirm', plan: { ...plan, confirmed_at: null } })}
          onStart={launch} />
      )}
      {step.at === 'session' && (
        <SessionScreen plan={step.plan} lang={lang} setLang={setLang} sarvam={sarvam} withMic={step.mic} withCamera={step.camera} figures={step.figures} who={who} onDone={(session) => setStep({ at: 'summary', session, sample: step.plan.source === 'sample' })} />
      )}
      {step.at === 'summary' && <Summary session={step.session} sample={step.sample} kept={kept} setKept={setKept} lang={lang} who={who} sarvam={sarvam} onReset={reset} />}
    </>
  )
}
