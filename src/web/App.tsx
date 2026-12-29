import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { reduce, suspend, type Session } from '../shared/engine.ts'
import { NO_PROFILE } from '../shared/context.ts'
import { cameraMove } from '../shared/form.ts'
import { confirmPlan, emptyExercise } from '../shared/plan.ts'
import { samplePlan, workoutPlan } from '../shared/sample.ts'
import { stillShown } from '../shared/saved.ts'
import { demoFor, moveFor, type Move } from '../shared/moves.ts'
import { isTrial } from '../shared/trial.ts'
import type { ExtractStatus, Lang, Plan } from '../shared/types.ts'
import { Amounts, pickedPlan } from './Amounts.tsx'
import { Confirm } from './Confirm.tsx'
import { Figure } from './Figure.tsx'
import { Calendar, Today } from './Calendar.tsx'
import { loadHistory, startKeeping, undecided } from './history.ts'
import { Add } from './Add.tsx'
import { AccountPage } from './Account.tsx'
import { changedHands, finishLeaving, hasAccount, noteRemoved, startTab, sync, type Synced } from './account.ts'
import { MineCard } from './Mine.tsx'
import type { Mine } from '../shared/saved.ts'
import { keepMine, keepPrefs, loadMine, loadPrefs, removeMine } from './saved.ts'
import { spanOf } from './days.ts'
import { Forget } from './Forget.tsx'
import { Length } from './Length.tsx'
import { Icon } from './Icon.tsx'
import { keepDone, leftToday, loadDone } from './done.ts'
import { cameraOffered, ended, keepNow, keepPicks, loadNow, loadPicks, underWay, usePages, type At, type Now } from './pages.ts'
import { Resume } from './Resume.tsx'
import { LIBRARY } from '../shared/library.ts'
import { Library, Peek } from './Library.tsx'
import type { Who } from './person.ts'
import { LANGS, Ready } from './Ready.tsx'
import { SessionScreen } from './SessionScreen.tsx'
import { Typed } from './Typed.tsx'
import { Summary } from './Summary.tsx'
import { loadTongue } from './tongues.ts'
import { Waiting } from './Waiting.tsx'
import { pageLang, words } from './words.ts'

const SAMPLE_IMAGE = '/samples/sheet-1-knee.png'
const HERO: Move = { id: 'knee_extension', side: 'right' }
/** Check the sheet, set up, exercise. */
const STEPS: Partial<Record<At, number>> = { reading: 1, confirm: 1, amounts: 2, ready: 2 }
const HEALTH_WAIT_MS = 5000 // then the buttons work anyway, without voice
const READ_LIMIT_MS = 120_000
const MISSED_CHECKS = 5 // in a row, before a reading is given up

/** The first whole letter, so a vowel sign stays with its consonant. */
const initial = (name: string) => [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(name.trim())][0]?.segment.toUpperCase() ?? ''

export function App() {
  const [before] = useState(() => { startTab(); return loadNow() })
  const now = useRef<Now>(before)
  const keep = useCallback((change: Partial<Now> | null) => { now.current = change ? { ...now.current, unopened: false, ...change } : {}; keepNow(change ? now.current : null) }, [])
  const reading = useRef<AbortController | null>(null)
  const { page, live, go, swap, home, back } = usePages(now, (from, playing) => {
    reading.current?.abort()
    // Back in the middle of an exercise pauses and asks. It never throws the session away.
    return playing && from.at === 'session' && underWay(now.current.session)
  })
  /** Exercises found on a sheet that was read while the user was still setting up. */
  const [found, setFound] = useState<number | null>(null)
  const settingUp = useRef(false)
  const [error, setError] = useState<string | null>(null)
  const [accounts, setAccounts] = useState(false)
  /** The account page opens on "Make an account" only from the button that says so. */
  const fresh = useRef(false)
  const [name, setName] = useState(hasAccount)
  /** 'ok' only after the account has really answered. */
  const [synced, setSynced] = useState<Synced>('waiting')
  /** Goes up when what the phone holds was changed from outside. A sync that changed nothing must not close what is open. */
  const [readings, setRead] = useState(0)
  const [picked, choosePicked] = useState(loadPicks)
  const setPicked = (p: string[]) => { choosePicked(p); keepPicks(p) }
  const [lang, showLang] = useState<Lang>(() => LANGS.find((l) => l.id === loadPrefs().lang)?.id ?? 'en-IN')
  /** What the menu shows. The page follows once the words are here, so it never goes through English on the way. No session starts in between. */
  const [choice, setChoice] = useState(lang)
  const wanted = useRef(lang)
  const hearLang = useCallback((l: Lang) => { wanted.current = l; setChoice(l); void loadTongue(l).then(() => { if (wanted.current === l) showLang(l) }) }, [])
  /** Only the user changes the language, and the choice is remembered. */
  const setLang = (l: Lang) => { hearLang(l); keepPrefs({ lang: l }) }
  const [sarvam, setSarvam] = useState(false)
  /** The server lets the voice hold a conversation. */
  const [chat, setChat] = useState(false)
  /** Only in memory: not kept with the plan, the account or the tab. */
  const [about, setAbout] = useState(NO_PROFILE)
  /** Until the server has answered, a one-tap start would run without voice. */
  const [checked, setChecked] = useState(false)
  const canStart = checked && choice === lang
  const [image, setImage] = useState<string | null>(null)
  const [who, chooseWho] = useState<Who>(() => (loadPrefs().who === 'man' ? 'man' : 'woman'))
  const setWho = (x: Who) => { chooseWho(x); keepPrefs({ who: x }) }
  const [mine, setMine] = useState(loadMine)
  const [wiped, setWiped] = useState(0)
  const [unsaved, setUnsaved] = useState(false)
  const [done, setDone] = useState(loadDone)
  /** What was just taken out in the picture list, so that it can be put back with its amounts. */
  const [out, setOut] = useState<{ name: string; from: NonNullable<ReturnType<typeof loadMine>> } | null>(null)
  const [noFigure, setNoFigure] = useState(false)
  const [kept, setKept] = useState(() => loadHistory().on)
  const w = words(lang)
  const ui = pageLang(lang).slice(0, 2)
  const stays = page.at === 'summary' && kept
  // The exercises kept on the phone are not touched here, so the words must not suggest it.
  const over = page.at === 'summary'
  const leave = stays ? w('Home') : over ? w('Delete record') : w('Cancel')

  useEffect(() => {
    const limit = setTimeout(() => setChecked(true), HEALTH_WAIT_MS)
    fetch('/api/health').then((r) => r.json()).then((h: { sarvam: boolean; chat?: boolean; accounts?: boolean }) => { setSarvam(h.sarvam); setChat(!!h.chat); setAccounts(!!h.accounts) }, () => setSarvam(false)).finally(() => { clearTimeout(limit); setChecked(true) })
    return () => clearTimeout(limit)
  }, [])
  /** What the phone holds may have come from the account, so every choice is read again. */
  const readPhone = useCallback(() => {
    setRead((n) => n + 1)
    const p = loadPrefs()
    setMine(loadMine()); setOut(null); setDone(loadDone()); setUnsaved(false); setKept(loadHistory().on)
    const l = LANGS.find((x) => x.id === p.lang)?.id; if (l) hearLang(l); chooseWho((x) => (p.who === 'woman' || p.who === 'man' ? p.who : x))
  }, [])
  const awake = useRef(() => {})
  useEffect(() => {
    // Another phone may have changed the exercises while this one was asleep.
    const look = (ev: Event) => {
      // Another tab may log someone in or out. This one then starts afresh, so nobody sees or saves what is not theirs.
      if (changedHands()) location.reload()
      else if (ev.type === 'focus') awake.current()
    }
    const on = [[window, 'storage'], [window, 'focus'], [window, 'pageshow'], [document, 'visibilitychange']] as const
    for (const [at, what] of on) at.addEventListener(what, look)
    void finishLeaving()
    return () => { for (const [at, what] of on) at.removeEventListener(what, look) }
  }, [])
  const saveUp = useCallback(() => {
    if (!hasAccount()) return
    setSynced('waiting')
    void sync().then((r) => { setSynced(r.state); if (r.changed) readPhone() })
  }, [readPhone])
  awake.current = () => { if (accounts && page.at === 'setup') saveUp() }
  // At the start, and each time the user returns to a page where nothing is being timed.
  useEffect(() => { if (accounts && ['setup', 'summary', 'account'].includes(page.at)) saveUp() }, [accounts, page.at, saveUp])
  useEffect(() => { document.documentElement.lang = ui }, [ui])
  useLayoutEffect(() => {
    window.scrollTo(0, page.y)
    // Tells a screen reader that the screen has changed.
    const h = document.querySelector<HTMLElement>('main h1')
    if (h && page.at !== 'setup' && page.at !== 'session') { h.tabIndex = -1; h.focus({ preventScroll: true }) }
  }, [page.key, page.at, page.y])
  useEffect(() => {
    // A reload stops the reading, and a session that had already ended goes to its summary.
    if (page.at === 'reading' && !reading.current) { setError('The page was reloaded before the sheet was read.'); back() }
    // Back from a paused session goes past the pages that led to it. The first page offers to continue.
    if ((page.at === 'amounts' || page.at === 'ready' || page.at === 'confirm') && underWay(now.current.session)) return home()
    // After the summary, Back leads home, where what was finished today is ticked.
    if ((page.at === 'amounts' || page.at === 'ready' || page.at === 'confirm') && ended(now.current.session)) return home()
    if (page.at === 'session' && !live && !underWay(now.current.session)) { if (ended(now.current.session)) swap('summary'); else back() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page.key])

  // Another day may have begun since this page was opened.
  useEffect(() => { if (page.at === 'summary' && ended(now.current.session) && now.current.plan?.source !== 'sample') setDone(keepDone(now.current.session!)); else setDone(loadDone()) }, [page.key, page.at])

  const showImage = (url: string | null) => setImage((old) => {
    if (old?.startsWith('blob:')) URL.revokeObjectURL(old)
    return url
  })
  const ending = () => losing?.what === 'session'
  /** Asks before anything the user typed, or a session in the middle, is thrown away. */
  const [losing, setLosing] = useState<{ what: 'plan' | 'session'; then: () => void } | null>(null)
  const careful = (then: () => void) => {
    const { plan, session } = now.current
    if (underWay(session)) return setLosing({ what: 'session', then })
    if (['confirm', 'amounts', 'ready'].includes(page.at) && plan && plan.source !== 'sample' && plan.exercises.some((e) => e.name) && JSON.stringify(plan.exercises) !== JSON.stringify(mine?.plan.exercises)) return setLosing({ what: 'plan', then })
    then()
  }
  const reset = () => {
    reading.current?.abort()
    showImage(null)
    keep(null)
    setAbout(NO_PROFILE)
    setPicked([])
    home()
  }

  async function read(file: File) {
    showImage(file.type.startsWith('image/') ? URL.createObjectURL(file) : null)
    setError(null)
    setFound(null)
    settingUp.current = false
    keep({})
    const abort = (reading.current = new AbortController())
    go('reading')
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
        if (s.state === 'done') { keep({ plan: s.plan, span: undefined, approved: undefined, session: undefined, notes: '', unopened: true }); if (settingUp.current) setFound(s.plan.exercises.length); else swap('confirm'); break }
        if (s.state !== 'processing') throw new Error(s.message)
      }
    } catch (e) {
      if (abort.signal.aborted && abort.signal.reason !== 'timeout') return
      const why = abort.signal.aborted ? 'Reading took too long.' : e instanceof TypeError ? 'The connection dropped.' : (e as Error).message
      setError(why)
      back()
    } finally {
      clearTimeout(limit)
      if (token) void fetch(`/api/extract/${token}`, { method: 'DELETE' }).catch(() => {})
    }
  }

  const readSample = async () => {
    const blob = await (await fetch(SAMPLE_IMAGE)).blob()
    await read(new File([blob], 'sample.png', { type: 'image/png' }))
  }

  /** The user planned the days, so the calendar needs the sessions. The page with the days says so, and a "no" given before stands. Days that only the sheet gives are not a choice. */
  const follows = (m: Mine) => { if (m.span?.days && undecided() && startKeeping()) setKept(true) }
  const spanNow = () => (now.current.span ? { span: now.current.span } : {})
  const drawn = (plan: Plan) => plan.exercises.filter(demoFor).map((e) => e.id)
  /** The session opens inside this same tap, because a phone lets sound, microphone and camera start only then. */
  const launch = (plan: Plan, mic: boolean, figures = drawn(plan), camera = false, asked = true) => {
    if (changedHands()) return location.reload()
    // Only what the user has checked and started is remembered, and never our samples.
    if (plan.source !== 'sample') {
      const now = { plan, figures, mic, camera, at: Date.now(), demos: true as const, asked, ...spanNow() }
      setUnsaved(!keepMine(now))
      setMine(now)
      follows(now)
    }
    // What was finished today is not done twice, unless everything is.
    const todo = plan.source === 'sample' ? plan : { ...plan, exercises: leftToday(plan.exercises, loadDone()) }
    keep({ plan: todo, start: { mic, camera, figures, asked }, session: undefined, notes: '' })
    setPicked([])
    setError(null)
    flushSync(() => go('session', 0, true))
  }
  /** Opens a plan on one of the pages before a session. */
  const open = (at: At, plan: Plan, camera = false, span?: Mine['span']) => { setError(null); keep({ plan, camera, asked: undefined, span, approved: undefined, session: undefined, notes: '' }); go(at) }
  const takeUp = () => flushSync(() => swap('session', 0, true))
  const endEarly = () => {
    const s = suspend(now.current.session!)
    keep({ session: { ...reduce(s, { type: 'END' }, Date.now()), phase: 'summary', line: null } })
    swap('summary')
  }
  const startMine = () => {
    if (!mine) return
    // In another language the wording must be written and looked at first.
    const unwritten = sarvam && mine.plan.exercises.some((e) => !e.excluded && e.instruction_text && e.spoken[lang] === undefined)
    showImage(null)
    if (unwritten) return open('ready', mine.plan, mine.camera, mine.span)
    keep({ span: mine.span })
    // Kept before the figure was shown without a side. Only then nobody was asked about those, so it is not a no.
    const unasked = mine.demos ? [] : mine.plan.exercises.filter((e) => !moveFor(e) && demoFor(e)).map((e) => e.id)
    launch(mine.plan, mine.mic && sarvam, [...new Set([...mine.figures, ...unasked])], mine.camera, mine.asked ?? cameraOffered(mine.plan.exercises, true))
  }
  /** All picked by their picture, so the amounts fit on one page. */
  const picks = (plan: Plan) => plan.source === 'manual' && plan.exercises.every((e) => !e.excluded && !e.instruction_text && LIBRARY.some((m) => m.name === e.name))
  const change = (plan: Plan) => { showImage(null); open(picks(plan) ? 'amounts' : 'confirm', { ...plan, confirmed_at: null }, mine?.camera, mine ? { from: spanOf(mine).from, days: mine.span?.days ?? null } : undefined) }
  /** Keeps the exercises without starting them. */
  const store = (plan: Plan, figures = drawn(plan), camera = false) => {
    if (changedHands()) return location.reload()
    const now = { plan, figures, mic: mine?.mic ?? sarvam, camera, at: Date.now(), demos: true as const, ...spanNow() }
    setUnsaved(!keepMine(now)); setMine(now)
    follows(now)
    reset()
  }
  const setDays = (days: number, from: number) => {
    if (!mine) return
    const next = { ...mine, span: { from, days }, at: Date.now() }
    setUnsaved(!keepMine(next)); setMine(next)
    follows(next)
    saveUp()
  }
  /** Asked once, before the exercises are kept. Not for a sample, which is nobody's treatment. */
  const askDays = () => {
    const plan = now.current.plan!, span = spanOf({ plan, span: now.current.span })
    return plan.source === 'sample' ? null : <Length span={span} lang={lang} onDays={(days, from) => keep({ span: { from, days } })} />
  }
  /** Takes an exercise out of the ones kept on this phone. */
  const takeOut = (name: string) => {
    if (!mine) return
    const left = mine.plan.exercises.filter((e) => e.name !== name)
    if (left.some((e) => !e.excluded)) { const next = { ...mine, plan: { ...mine.plan, exercises: left }, at: Date.now() }; setUnsaved(!keepMine(next)); setMine(next) } else { removeMine(); noteRemoved(); setMine(null) }
    setOut({ name, from: mine })
    saveUp()
  }
  const putBack = () => {
    if (!out) return
    const next = { ...out.from, at: Date.now() }
    setUnsaved(!keepMine(next)); setMine(next); setOut(null)
    saveUp()
  }
  /** Picking more adds to the exercises already kept. It never replaces them. */
  const pick = (names: string[]) => {
    // Coming back to pick one more must not lose the amounts already copied.
    const before = [...(now.current.plan?.source === 'manual' ? now.current.plan.exercises : []), ...(out?.from.plan.exercises ?? [])]
    setOut(null)
    const picked = pickedPlan(names)
    const fresh = { ...picked, exercises: picked.exercises.map((e) => { const old = before.find((x) => x.name === e.name); return old ? { ...old, id: e.id } : e }) }
    if (!mine) return change(fresh)
    const have = new Set(mine.plan.exercises.filter((e) => !e.excluded).map((e) => e.name))
    change({ ...mine.plan, exercises: [...mine.plan.exercises, ...fresh.exercises.filter((e) => !have.has(e.name)).map((e, i) => ({ ...e, id: `ex${Date.now() + i}` }))] })
  }
  // Only our own samples may skip the checks: they are already typed in, and they are nobody's treatment.
  // An added language has no ready wording for them, so its plan page writes it.
  const tryPlan = (plan: Plan, camera = false) => (isTrial(lang) ? open('ready', plan, camera) : launch(plan, sarvam, undefined, camera, false))
  const tryNow = () => { showImage(SAMPLE_IMAGE); tryPlan(confirmPlan(samplePlan(), Date.now())) }
  const tryCamera = () => {
    const all = workoutPlan()
    showImage(null)
    tryPlan(confirmPlan({ ...all, exercises: all.exercises.filter((e) => cameraMove(e)) }, Date.now()), true)
  }

  const sample = now.current.plan?.source === 'sample'
  const draft = useCallback((plan: Plan) => keep({ plan }), [keep])
  const approve = useCallback((plan: Plan, figures: string[]) => keep({ plan, approved: { plan, figures } }), [keep])
  const follow = useCallback((session: Session) => keep({ session }), [keep])
  const note = useCallback((notes: string) => keep({ notes }), [keep])

  return (
    <>
      <header className="bar">
        {page.at === 'setup' || page.at === 'session' ? <span className="brand" lang={lang === 'hi-IN' ? 'hi' : 'en'}><img src="/mark.svg" alt="" width="34" height="34" />{lang === 'hi-IN' ? 'स्वस्थ' : 'Swasth'}</span> : <button className="link back" onClick={back}><Icon name="back" />{w('Back')}</button>}
        {page.at !== 'session' && (
          <span className="lang"><Icon name="globe" /><span lang={lang}>{LANGS.find((l) => l.id === lang)?.name}</span><Icon name="down" />
          <select className="tongue" aria-label={w('Language')} value={choice} onChange={(e) => setLang(e.target.value as Lang)}>
            {LANGS.map((l) => <option key={l.id} value={l.id} lang={l.id}>{l.name}</option>)}
          </select></span>
        )}
        {page.at === 'setup' && <Today mine={mine} done={done} lang={lang} />}
        {accounts && page.at === 'setup' && <button className={`me ${name ? 'in' : ''}`} {...(name && { 'aria-label': name, title: name })} onClick={() => { fresh.current = false; go('account') }}>{name ? <b aria-hidden="true">{initial(name)}</b> : <><Icon name="person" /><span>{w('Log in')}</span></>}</button>}
        {!['setup', 'session', 'account', 'add', 'pick'].includes(page.at) && !(over && !stays) && <button className="link" onClick={() => (over ? reset() : careful(reset))}>{leave}</button>}
        {STEPS[page.at] && <span className="steps" role="img" aria-label={w('Step {n} of 3', { n: STEPS[page.at]! })}>{[1, 2, 3].map((n) => <i key={n} className={n <= STEPS[page.at]! ? 'done' : ''} />)}</span>}
      </header>

      {page.at === 'setup' && (
        <main className="setup">
          <div className="hero">
            {!noFigure && <Figure key={who} move={HERO} who={who} at="demo" label={w('A figure sitting on a chair, slowly straightening the right knee')} onFail={() => setNoFigure(true)} />}
            <img className={noFigure ? 'alone' : ''} src={SAMPLE_IMAGE} alt={w('Sample home exercise sheet for a knee, with three exercises')} />
          </div>
          {name && synced === 'expired' && <p className="notice">{w('You are logged out, so changes are saved only on this phone.')} <button className="link" onClick={() => { fresh.current = false; go('account') }}>{w('Log in')}</button></p>}
          {underWay(now.current.session) && (
            <section className="notice paused">
              <p>{w('You have a paused session.')}</p>
              <button onClick={() => go('session')}>{w('Continue')}</button>
            </section>
          )}
          {mine ? <MineCard done={done} mine={mine} unsaved={unsaved} ready={canStart} sarvam={sarvam} lang={lang} who={who} onStart={() => careful(startMine)} onChange={() => careful(() => change(mine.plan))} onRemove={() => { if (removeMine()) { noteRemoved(); setMine(null); setUnsaved(false); saveUp() } }} /> : <>
          <h1>{w('Your physio’s sheet, shown and spoken.')}</h1>
          <p className="lead">{w('Prop up your phone and follow along. It counts with you and stops when you say so.')}</p>
          </>}
          {error && <p className="notice bad" role="alert">{w(error)}</p>}

          <div className="stack">
            {mine ? <button onClick={() => go('add')}><Icon name="plus" />{w('Add exercises')}</button> : <button className="primary" disabled={!canStart} onClick={() => careful(tryNow)}>{w('Try the demo')}</button>}
            {mine ? <button disabled={!canStart} onClick={() => careful(tryNow)}>{w('Try the demo')}</button> : <button onClick={() => go('add')}><Icon name="plus" />{w('Add my exercises')}</button>}
            {'mediaDevices' in navigator && <button disabled={!canStart} onClick={() => careful(tryCamera)}><Icon name="camera" />{w('Squats, counted by camera')}</button>}
          </div>
          <p className="small">{w('The demo and the squats are made-up samples, not a treatment plan.')} {sarvam && w('Your phone may ask for the microphone. If you say no, use the buttons.')} {w('Camera counting is a help, and it can be wrong.')}</p>

          <Peek who={who} setWho={setWho} w={w} onAll={() => go('pick')} />

          <Calendar key={`${readings}|${name}|${wiped}`} onDays={setDays} mine={mine} lang={lang} who={who} onKeep={() => setKept(true)} />

          <section className="terms">
            <p><Icon name="shield" /><span>{chat ? w('This app guides you through a sheet you already have. In English and Hindi you can also ask it general questions. An AI model answers. It can be wrong, and it does not replace your physio or doctor.') : w('This app repeats a sheet you already have. It does not give medical advice.')}</span></p>
            <details>
            <summary>{w('Terms and privacy')}</summary>
            <p><Icon name="sheet" /><span>{w('Your sheet is sent to Sarvam for reading. Sarvam may retain uploaded documents and results under its data policy, so use the sample or manual entry if you do not want to upload a real sheet.')}</span></p>
            <p><Icon name="mic" /><span>{w('If you turn on the microphone, your voice is sent to Sarvam to recognise commands and write your note. This app keeps no copy of your photo or voice. The exercises you start are remembered on this phone until you remove them. Past sessions are kept only if you turn that on, or choose for how many days to exercise. Cover names and phone numbers before you take a photo.')}{accounts && ` ${w('If you make an account, your exercises and the past sessions you keep are stored in it too.')}`} {chat && w('When you talk to it, your words, the exercises on your sheet, your progress and anything you wrote about yourself are sent to Sarvam too. This app does not save the conversation.')}</span></p>
            <p><Icon name="camera" /><span>{w('The camera is optional. It is a mirror, and if you ask, it also counts and gives simple cues for some of the exercises we have drawn. It can be wrong. The picture stays on your phone and is never recorded or sent.')}</span></p>
            {loadHistory().past.length > 0 && <Forget lang={lang} onDelete={() => { setKept(false); setWiped((n) => n + 1); saveUp() }} />}
            </details>
          </section>
        </main>
      )}

      {page.at === 'add' && <Add lang={lang} sarvam={sarvam} checked={checked} replaces={!!mine} error={error} onPhoto={(f) => void read(f)} onPick={() => go('pick')}
        onType={() => careful(() => {
          showImage(null)
          // What was already typed is still there.
          const typed = now.current.plan
          if (typed?.source === 'manual' && !typed.confirmed_at && typed.exercises.some((e) => e.name)) return go('confirm')
          open('confirm', { source: 'manual', confirmed_at: null, exercises: [emptyExercise('ex1')] })
        })}
        onSample={() => { if (sarvam) return void readSample(); showImage(SAMPLE_IMAGE); open('confirm', samplePlan()) }} />}
      {page.at === 'pick' && <main className="picking"><Library done={done.map((x) => x.split('|')[0]!)} removed={out?.name ?? null} onRemove={takeOut} onUndo={putBack} who={who} setWho={setWho} w={w} have={mine ? mine.plan.exercises.filter((e) => !e.excluded).map((e) => e.name!) : []} picked={picked} setPicked={setPicked} onUse={(names) => careful(() => pick(names))} /></main>}

      {page.at === 'reading' && (
        <Waiting found={found} image={image} lang={lang} choice={choice} setLang={setLang} who={who} setWho={setWho}
          onBusy={() => { settingUp.current = true }} onCheck={() => swap('confirm')}
          onType={() => { showImage(null); reading.current?.abort(); keep({ plan: { source: 'manual', confirmed_at: null, exercises: [emptyExercise('ex1')] }, span: undefined, approved: undefined, session: undefined, notes: '' }); swap('confirm') }} />
      )}

      {page.at === 'confirm' && now.current.plan!.source === 'manual' && <Typed key={page.key} initial={now.current.plan!} onDraft={draft} lang={lang} who={who} onConfirm={(plan) => { keep({ plan }); go('ready') }} />}
      {page.at === 'confirm' && now.current.plan!.source !== 'manual' && <Confirm key={page.key} index={page.index} onAt={(n) => go('confirm', n)} onDraft={draft} lang={lang} who={who} initial={now.current.plan!} image={now.current.plan!.source === 'sample' ? SAMPLE_IMAGE : image} onConfirm={(plan) => { keep({ plan }); go('ready') }} />}
      {page.at === 'amounts' && <Amounts days={askDays()} done={done} key={page.key} loading={choice !== lang} initial={now.current.plan!} onDraft={draft} lang={lang} who={who} sarvam={sarvam} withCamera={!!now.current.camera} asked={!!now.current.asked} onCamera={(camera) => keep({ camera, asked: true })} onSave={(plan, camera) => store(plan, undefined, camera)} onStart={(plan, mic, camera, asked) => launch(plan, mic, undefined, camera, asked)} onMore={(plan) => { keep({ plan }); go('confirm') }} />}
      {page.at === 'ready' && (
        <Ready days={askDays()} key={page.key} about={chat ? about : null} setAbout={setAbout} plan={now.current.plan!} shown={[...stillShown(mine, now.current.plan!.exercises), ...stillShown(now.current.approved ?? null, now.current.plan!.exercises)]} onDraft={approve} withCamera={!!now.current.camera} asked={!!now.current.asked} onCamera={(camera) => keep({ camera, asked: true })} lang={lang} choice={choice} setLang={setLang} who={who} setWho={setWho} sarvam={sarvam}
          onBack={(plan) => { keep({ plan: { ...plan, confirmed_at: null } }); go('confirm') }}
          {...(now.current.plan!.source !== 'sample' && { onSave: store })} onStart={launch} />
      )}
      {page.at === 'session' && now.current.start && (live ? (
        <SessionScreen key={page.key} onNoCamera={() => keep({ start: { ...now.current.start!, asked: true } })} talk={{ on: chat, profile: about }} plan={now.current.plan!} lang={lang} sarvam={sarvam} withMic={now.current.start.mic && sarvam} withCamera={now.current.start.camera} asked={!!now.current.start.asked} figures={now.current.start.figures} who={who}
          {...(underWay(now.current.session) && { earlier: now.current.session! })} onChange={follow} onDone={(session) => { keep({ session }); swap('summary') }} />
      ) : underWay(now.current.session) && <Resume session={now.current.session!} lang={lang} onContinue={takeUp} onEnd={endEarly} onLeave={reset} />)}
      {page.at === 'account' && <AccountPage fresh={fresh.current} lang={lang} name={synced === 'expired' ? null : name} synced={synced} onRetry={saveUp} onChange={(n, cleared) => { setAbout(NO_PROFILE); setName(n); setSynced(n ? 'ok' : 'waiting'); readPhone(); if (cleared) reset(); else if (n && ended(now.current.session)) back(); else home() }} />}
      {page.at === 'summary' && <Summary onAccount={accounts && !name && !sample ? () => { fresh.current = true; go('account') } : null} key={page.key} draft={now.current.notes ?? ''} onDraft={note} session={now.current.session!} sample={sample} kept={kept} setKept={setKept} saved={!sample && !!mine && !unsaved} lang={lang} who={who} sarvam={sarvam} onReset={reset} />}
      <dialog className="show ask" ref={(d) => { if (d && losing && !d.open) d.showModal(); if (d?.open && !losing) d.close() }} aria-labelledby="losing" onClose={() => setLosing(null)}>
        {losing && (
          <div>
            <h2 id="losing">{w(ending() ? 'End the paused session?' : 'Leave without saving?')}</h2>
            <p>{w(ending() ? 'You have not finished it. It will not be kept.' : 'What you entered here will be lost.')}</p>
            <div className="yesno">
              <button autoFocus onClick={() => setLosing(null)}>{w('Go back')}</button>
              <button className="danger" onClick={() => { const { then } = losing; setLosing(null); keep({ session: undefined }); then() }}>{w(ending() ? 'Yes, end it' : 'Yes, leave')}</button>
            </div>
          </div>
        )}
      </dialog>
    </>
  )
}
