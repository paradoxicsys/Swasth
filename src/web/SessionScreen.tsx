import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { AskAnswer } from '../shared/asks.ts'
import { correctionLeads, isSecondTap, tooSoon } from '../shared/screen.ts'
import { current, nextUp, MOVE_MS, type Phase, type Session } from '../shared/engine.ts'
import { cameraMove, viewOf } from '../shared/form.ts'
import { byTouch, isPlainCount, PRACTICE_WORD, render as line } from '../shared/lines.ts'
import { ease, demoFor, moveWords } from '../shared/moves.ts'
import { normalise } from '../shared/plan.ts'
import { isFar } from '../shared/tongues.ts'
import { sheetParts } from '../shared/sheet.ts'
import { POINTS, teaching } from '../shared/teach.ts'
import type { Lang, Plan } from '../shared/types.ts'
import { Figure } from './Figure.tsx'
import { OTHER_ANGLE } from '../shared/angles.ts'
import { Icon } from './Icon.tsx'
import { agreedName } from '../shared/library.ts'
import { MovePicture } from './Library.tsx'
import { AskCamera } from './Mirror.tsx'
import { Place } from './Place.tsx'
import { Orb } from './Orb.tsx'
import type { Who } from './person.ts'
import { EN, stageIn, T, type Label } from './stage.ts'
import { pageLang, words } from './words.ts'
import { Watch } from './Watch.tsx'
import { DEBUG, useSession, type Talk } from './useSession.ts'

const PHASE: Partial<Record<Phase, Label>> = {
  placing: 'ready', instructing: 'instructing', ready: 'ready', exercising: 'exercising', holding: 'holding', resting: 'resting', paused: 'paused', pain_stopped: 'stopped', completed: 'summary',
}

/** Questions the app answers from the sheet and its own count. */
const QUESTIONS: Partial<Record<Lang, string[]>> = { 'en-IN': ['how many left?', 'which side?'], 'hi-IN': ['कितने बचे?', 'कौन सा पैर?'], 'kn-IN': ['ಎಷ್ಟು ಉಳಿದಿದೆ?', 'ಯಾವ ಕಾಲು?'] }

/** How long the extras stay once nothing new is being said. */
const EXTRAS_MS = 5000

/** A laptop or tablet on its side has room for the guide and the camera next to each other. */
const WIDE = '(min-aspect-ratio: 1/1) and (min-width: 40em) and (min-height: 501px)'
function useWide() {
  const [wide, setWide] = useState(() => matchMedia(WIDE).matches)
  useEffect(() => {
    const m = matchMedia(WIDE), change = () => setWide(m.matches)
    m.addEventListener('change', change)
    return () => m.removeEventListener('change', change)
  }, [])
  return wide
}

/** Lines the figure, the number or the big word already shows. */
const SHOWN = new Set(['instruction', 'count', 'hold', 'release', 'timed_start', 'place'])

export function SessionScreen({ onNoCamera, plan, talk, lang, sarvam, withMic, withCamera, asked, figures, who, earlier, onChange, onDone }: { /** "Not now", so a reload does not ask again. */ onNoCamera?: () => void; talk: Talk; earlier?: Session; onChange: (s: Session) => void; plan: Plan; lang: Lang; sarvam: boolean; withMic: boolean; withCamera: boolean; asked: boolean; figures: string[]; who: Who; onDone: (s: Session) => void }) {
  const { turned, seeFrom, camera, session: s, mic, backupVoice, awake, debug, start, command, dispatch, hear, heard, pulse, begin, thinking } = useSession(plan, lang, sarvam, figures, earlier, talk, who === 'woman' ? 'woman' : 'man')
  // The tap that opened this screen is still under way, and that is what lets the phone play sound and open the microphone.
  useLayoutEffect(() => { start(withMic, withCamera) }, [])
  const [noFigure, setNoFigure] = useState(false)
  const [swapped, setSwapped] = useState(false)
  // Asked for once, before moving. Those who came for camera counting have answered already.
  const [answered, setAnswered] = useState(withCamera || asked)
  // Closing the camera is not a no to it: a button stays where the picture was.
  const [closed, setClosed] = useState(false)
  // Each time the camera fails it is said once.
  const [told, setTold] = useState(false)
  const broken = camera.status === 'denied' || camera.status === 'lost'
  useEffect(() => { if (!broken) setTold(false) }, [broken])
  const duo = useWide()
  // A laptop has room for both side by side, so there is nothing to swap.
  const { t, info, own: ownWords } = stageIn(lang)
  const infoLang = ownWords ? pageLang(lang) : 'en'
  const e = current(s)
  const move = !noFigure && figures.includes(e.id) ? demoFor(e) : null
  const done = useRef(false)
  // These two moments replace every button, so move the reader to the new message instead of losing its place.
  const stage = useRef<HTMLElement>(null)
  const phaseRef = useRef<HTMLParagraphElement>(null)
  const urgent = s.phase === 'pain_stopped' ? 'stopped' : s.asking_pain ? 'asking' : s.ask ?? null
  useEffect(() => { if (urgent) phaseRef.current?.focus({ preventScroll: true }) }, [urgent])
  useEffect(() => { if (s.phase === 'summary' && !done.current) { done.current = true; onDone(s) } }, [s, onDone])

  // Kept as it goes, so a reload can carry on from here.
  useEffect(() => { onChange(s) }, [s.seq, s.phase, s.seen, onChange])
  /** Until the microphone has been answered. */
  const waiting = s.seq === 0
  const placing = s.phase === 'placing' && !!camera.view
  // While the phone is being placed the user has to see themselves, so that starts with the camera large. A tap still swaps them.
  const before = useRef(false)
  useLayoutEffect(() => {
    if (!placing) return
    setSwapped((l) => { before.current = l; return true })
    return () => setSwapped(before.current)
  }, [placing])
  const large = swapped && !duo
  // Without a microphone the words name a button, never something to say.
  const render = (...a: Parameters<typeof line>) => (mic === 'listening' || mic === 'starting' ? line(...a) : byTouch(line(...a)))
  const secs = s.remaining_ms === null ? null : Math.ceil(s.remaining_ms / 1000)
  const counted = !!e.repetitions && !!e.hold_seconds && !e.duration_seconds
  const timed = secs !== null && (s.phase === 'holding' || s.phase === 'resting' || (s.phase === 'exercising' && !!e.duration_seconds))
  const watched = camera.counting && s.phase === 'exercising'
  // The count stays in view through a pause.
  const kept = s.phase === 'paused' ? (counted ? s.rep : camera.counting ? s.seen : 0) || null : null
  const big = timed ? secs : counted && s.phase === 'exercising' ? s.rep : watched ? s.seen : kept
  const working = s.phase === 'exercising' || s.phase === 'holding'
  // At the user's own speed only they know when the set is over, so Done takes the place of Pause.
  const own = working && !counted && !timed
  const stopped = s.phase === 'pain_stopped'
  /** The pain question matters most, so in these languages it is shown in English too. */
  const english = (s.asking_pain || s.ask === 'feel') && isFar(lang)
  // What the large button does. When that changes, a quick second tap was meant for the old one.
  const main = waiting ? 'open' : placing ? 'place' : own ? 'done' : working ? 'pause' : 'start'
  const button = useRef<{ does: string; at: number | null }>({ does: main, at: null })
  useLayoutEffect(() => { if (button.current.does !== main) button.current = { does: main, at: performance.now() } }, [main])
  const askedAt = useRef<number | null>(null)
  useLayoutEffect(() => { askedAt.current = s.ask ? performance.now() : null }, [s.ask])
  /** A quick second tap was meant for the button that was here before. */
  const reply = (answer: AskAnswer) => { if (s.ask && !tooSoon(answer, askedAt.current, performance.now())) dispatch({ type: 'ANSWER', to: s.ask, answer, via: 'touch' }) }
  const press = (intent: 'completed' | 'resume') => { if (!isSecondTap(button.current.at, performance.now())) command(intent) }
  const status = [!(broken && mic === 'off') && info.mic[mic], broken && info.noCamera, !broken && backupVoice && info.phoneVoice, !broken && !awake && info.mayDim].filter(Boolean).join(' · ')
  const questions = QUESTIONS[lang]
  // The pattern on the mat is drawn as this set, or this rest, goes on. In a set it follows the count on the screen.
  const total = (s.phase === 'resting' ? e.rest_seconds : e.duration_seconds) ?? 0
  const byTime = s.phase === 'resting' || (s.phase === 'exercising' && !!e.duration_seconds)
  const matDone = byTime ? (s.remaining_ms !== null && total ? Math.min(1, Math.max(0, 1 - s.remaining_ms / (total * 1000))) : 0)
    : (working || s.phase === 'paused') && e.repetitions ? Math.min(1, (counted ? s.rep : s.seen) / e.repetitions) : 0
  const hint = mic === 'listening' && !waiting && awake && !backupVoice && questions ? info.ask(questions[(s.index + s.set) % questions.length]!) : null
  const parts = sheetParts(e, s.line)
  // The card's heading is the name, so the sheet's own copy of it would only repeat.
  const hindi = agreedName(e, lang, figures)
  const plain = parts.filter((p) => !p.warning && normalise(p.text) !== normalise(e.name ?? ''))
  const warning = parts.filter((p) => p.warning).map((p) => p.text.trim()).join(' ') || e.precautions_text
  // A bare number is on the screen already. Encouragement along with it is not.
  const counting = s.line?.kind === 'count' || s.line?.kind === 'tally'
  const caption = s.line && (counting ? !isPlainCount(render(s.line, e, lang)) : !SHOWN.has(s.line.kind))
  // The warning itself stands in red above, all the time, so only what to do next is left to write.
  const spokenLine = caption ? render(s.line!, e, lang, figures) : '', warned = caption && s.line?.kind === 'warning' ? render({ kind: 'warning', go: true }, e, lang, figures) : ''
  const written = warned && spokenLine.startsWith(warned) ? spokenLine.slice(warned.length).trim() : spokenLine
  const pacing = counted && s.phase === 'exercising'
  // In a hold the big number is the seconds. On a phone the repetition then stands at the top, where it takes no height from the figure.
  const holdRep = counted && s.phase === 'holding' ? `${t.rep} ${s.rep}/${e.repetitions}` : null
  const [out, back] = (move && moveWords(move.id, lang)) ?? []
  // Out of a hold too soon: its time stands still until they are back.
  const word = (s.phase === 'holding' && s.hold === 'left' && t.paused) || (pacing && (s.cue === 'move' ? out : back)) || t[PHASE[s.phase] ?? 'ready']

  // Where the figure should be. It follows the session clock, so it can never run ahead of the voice.
  // While the camera waits for the user there is no clock, so the figure shows the movement over and over.
  const through = pacing && s.remaining_ms !== null ? ease(1 - s.remaining_ms / (MOVE_MS * s.pace)) : null
  const at = s.phase === 'paused' ? 'freeze' : s.phase === 'holding' ? 1 : through !== null ? (s.cue === 'move' ? through : 1 - through) : pacing && s.cue === 'return' ? 0 : s.phase === 'resting' || s.phase === 'completed' ? 0 : 'demo'
  const left = s.phase === 'holding' && s.remaining_ms !== null && e.hold_seconds ? s.remaining_ms / (e.hold_seconds * 1000) : 0

  // The next exercise is shown when there is a moment to look. The very last set is always marked.
  const after = s.exercises[s.offer ?? nextUp(s) ?? -1], afterName = after && agreedName(after, lang, figures)
  const calm = s.phase === 'resting'
  const lastSet = !after && s.set >= (e.sets ?? 1) && calm

  // Only what the exercise needs is on the screen. The rest comes with a tap and leaves again. A laptop has room for it.
  const [extras, setExtras] = useState(false)
  const [taps, setTaps] = useState(0)
  const opened = useRef<number | null>(null)
  const fixed = duo || waiting || placing || s.asking_pain || !!s.ask
  useEffect(() => { setExtras(false) }, [working, s.phase, s.index])
  useEffect(() => {
    if (!extras || fixed) return
    const id = setInterval(() => { if (!stage.current?.querySelector('.more :focus-visible')) setExtras(false) }, EXTRAS_MS)
    return () => clearInterval(id)
  }, [extras, taps, fixed])
  const quiet = !extras && !fixed
  const touch = (ev: { target: EventTarget }) => {
    if (fixed || (ev.target as Element).closest('button, a, input, textarea')) return
    setExtras(!extras)
    setTaps(taps + 1)
  }
  const show = () => { if (!fixed) { setExtras(true); setTaps((n) => n + 1) } }

  // Nothing about the camera may stand next to the question about pain.
  const asking = !s.asking_pain && !s.ask && s.phase !== 'completed' && 'mediaDevices' in navigator && (broken ? !told : !answered && !working && !waiting && s.phase !== 'paused' && s.phase !== 'resting')

  // The panels change height with their words, so the picture is told how much room they leave.
  useLayoutEffect(() => {
    const el = stage.current
    if (!el) return
    const part = (name: string) => el.querySelector<HTMLElement>(`:scope > .${name}`)!
    const fit = () => {
      const all = el.getBoundingClientRect(), strip = part('strip'), foot = part('foot'), pad = part('pad')
      const head = strip.getBoundingClientRect().bottom - all.top
      const base = all.bottom - Math.min(...[foot, pad, ...(duo ? [strip] : [])].map((x) => x.getBoundingClientRect().top))
      el.style.setProperty('--head', `${Math.round(head)}px`)
      const ask = el.querySelector('.ask')?.getBoundingClientRect()
      const joined = ask && !duo && ask.width > all.width * .7
      // The figure makes room for the camera question. A failure can come in the middle of a set, so its short message lies over the mat.
      const makesRoom = ask && !el.querySelector('.invite.failed')
      el.style.setProperty('--panel', `${Math.round(base + (joined ? ask.height + 16 : 0))}px`)
      el.style.setProperty('--base', `${Math.round(base)}px`)
      // A few more words must not make the figure smaller, so they lie over the foot of its mat. A question, a break and setting up the camera do take room from it.
      const grown = duo || makesRoom || s.phase === 'paused' || placing || el.classList.contains('asks') ? 0 : Math.max(0, foot.getBoundingClientRect().height - (parseFloat(getComputedStyle(foot).minHeight) || Infinity))
      el.style.setProperty('--seat', `${Math.round(base + (joined && makesRoom ? ask.height + 16 : 0) - Math.min(grown, all.height * .08))}px`)
    }
    const watch = new ResizeObserver(fit)
    for (const x of [el, part('top'), part('strip'), part('foot'), part('pad'), el.querySelector('.ask')]) if (x) watch.observe(x)
    fit()
    return () => watch.disconnect()
  }, [stopped, s.phase, waiting, placing, duo, asking, broken])

  const spot = cameraMove(e, DEBUG, figures.includes(e.id))
  // Only where the camera counts is there a reason to see oneself large. Anywhere else a tap would hide the figure they are meant to follow.
  const swap = !duo && spot ? () => setSwapped((l) => !l) : undefined
  // Every such exercise begins with the figure large.
  useEffect(() => { if (!spot) setSwapped(false) }, [spot, s.index])
  const seen = camera.noticing
  /** One short word over the picture, always up to date. The voice says the rest. */
  const chip = camera.check ? { tone: camera.check, text: info.check[camera.check] }
    : camera.status !== 'on' ? null
    // Where the camera cannot count, the figure and the voice lead, and the picture is only there to look at.
    : !spot || !working ? null
    : !seen ? null
    : seen.view !== 'ok' ? { tone: seen.view, text: info.check[seen.view] }
    : seen.live ? { tone: 'fix', text: info.live[seen.live] }
    : camera.near && s.phase === 'exercising' ? { tone: 'near', text: info.near } : { tone: 'ok calm', text: info.following }
  const reopen = (closed || broken) && !camera.view && !asking && !s.asking_pain && !s.ask && !waiting
  // A correction takes the place of the main word, so there is one thing to read and one place to look.
  const wrong = chip && !chip.tone.startsWith('ok') ? chip.text : null
  const fix = correctionLeads(s.phase, s.asking_pain || !!s.ask) ? wrong : null
  // Before moving it is only a note under the word. While paused the words there matter more.
  const note = working || s.phase === 'paused' ? null : wrong
  const lesson = s.line?.kind === 'form' ? s.line.n : null
  const brief = s.line?.kind === 'brief'
  const tip = move && working && !caption ? teaching(move.id, lang)[POINTS - 1] : null

  const upNext = !waiting && ((after && calm) || lastSet) && (
  <div className="upnext" lang={infoLang}>
    {lastSet ? <b>{info.last}</b> : <><MovePicture e={after!} who={who} shown={figures.includes(after!.id)} /><p><small>{info.next}</small><b lang={afterName ? lang : 'und'}>{afterName ?? after!.name}</b></p></>}
  </div>
)

  const strip = useRef<HTMLDivElement>(null)
  // The scroll bar is hidden, so the last line fades while there is more of the sheet to read.
  const more = () => { const b = strip.current; b?.toggleAttribute('data-more', b.scrollHeight - b.scrollTop - b.clientHeight > 6) }
  useEffect(more)
  const kind = s.line?.kind
  useEffect(() => {
    const box = strip.current
    const lit = box?.querySelector('mark')
    if (box) box.scrollTop = lit ? lit.offsetTop - box.offsetTop - 4 : 0
  }, [kind, s.index])

  if (stopped) {
    // Full red is kept for an emergency. Pain gets a calm screen that is still impossible to mistake for the exercise.
    const severe = s.line?.kind === 'severe'
    return (
      <main className={`stage pain_stopped ${severe ? 'severe' : ''}`} lang={lang}>
        {mic === 'listening' && <p className={`mic ${mic}`} role="status" lang={infoLang}>{status}</p>}
        <div className="halt">
          <div className="head">
            <span className="sign" aria-hidden="true"><Icon name="stop" /></span>
            <p className="phase" ref={phaseRef} tabIndex={-1} aria-live="polite">{t.stopped}</p>
          </div>
          <p className="caption">{render(s.line!, e, lang, figures)}</p>
          {isFar(lang) && <p className="small" lang="en">{render(s.line!, e, 'en-IN')}</p>}
          {!severe && (
            <ul className="next" lang={infoLang}>
              <li className="help"><Icon name="stop" /><p>{info.danger}</p><a className="button" href="tel:112">{info.call}</a></li>
              <li><Icon name="pause" /><p>{info.settle}</p></li>
            </ul>
          )}
        </div>
        <div className="pad">
          {severe && <a className="button danger wide" href="tel:112" lang={infoLang}>{info.call}</a>}
          <button className="wide" onClick={() => dispatch({ type: 'FINISH' })}>{t.summary}</button>
        </div>
        {DEBUG && <Debug rows={debug} hear={hear} state={s.phase} />}
      </main>
    )
  }

  // On a phone the question about the camera lies where the button would be.
  const angle = move && !waiting && !placing && !large && (duo || !asking) && !s.asking_pain && !s.ask && <button className="angle" aria-label={info.angle[turned ? 'usual' : OTHER_ANGLE[move.id]]} lang={infoLang} onClick={() => seeFrom('other')}><Icon name="around" /><span>{info.angle[turned ? 'usual' : OTHER_ANGLE[move.id]]}</span></button>

  return (
    <main ref={stage} className={`stage ${s.phase} call ${duo ? 'duo' : ''} ${quiet ? 'quiet' : ''} ${lesson !== null ? 'lesson' : ''} ${fix && chip?.tone !== 'near' ? 'fixing' : ''} ${s.asking_pain || s.ask ? 'asks' : ''}`} onClick={touch} onKeyDown={(ev) => { if (ev.key === 'Tab') show() }}>
      <div className="top">
        <p className={`mic ${mic} ${camera.status === 'denied' || camera.status === 'lost' ? 'trouble' : ''}`} role="status" lang={infoLang}>{heard ? <b className="heard" aria-hidden="true">“{heard}”</b> : <>{status}{hint && <span className="hint" aria-hidden="true"> · {hint}</span>}</>}</p>
        <p className="count" lang={infoLang} aria-label={info.of(s.index + 1, s.exercises.length)}>{s.index + 1} / {s.exercises.length}</p>
      </div>

      <div className="strip">
        {plan.source === 'sample' && <span className="pill" lang={infoLang}>{info.sample}</span>}
        <h1>{hindi ?? e.name}{hindi && <small lang="und">{e.name}</small>}{s.exercises.length > 1 && <span className="nth" aria-hidden="true">{s.index + 1}/{s.exercises.length}</span>}</h1>
        {move?.example && <p className="example" lang={infoLang}>{words(lang)('This is an example. Follow the side on your sheet.')}</p>}
        {!waiting && plain.length > 0 && (
          <div className="words-on-sheet" ref={strip} onScroll={more} tabIndex={0} role="group" aria-label={info.sheet}>
            <p lang="und">{plain.map((p, i) => <Fragment key={i}>{p.lit ? <mark>{p.text.trimEnd()}</mark> : p.text.trimEnd()}{' '}</Fragment>)}</p>
          </div>
        )}
        {big !== null && (
          <div className={`counter ${timed ? 'clock' : ''}`}>
            <p className="big"><b key={big}>{big}</b>{timed ? <small>{lang === 'hi-IN' ? 'से' : 's'}</small> : (pacing || watched || kept) && e.repetitions && <small>/{e.repetitions}</small>}</p>
            {(e.sets || holdRep) && <p className="where">{e.sets && <span>{t.set} {s.set}/{e.sets}</span>}{holdRep && <span className="rep">{holdRep}</span>}</p>}
          </div>
        )}
        {warning && <p className="warn"><span className="hidden" lang={infoLang}>{info.warning}: </span>{warning}</p>}
      </div>

      <div className="scene">
        <div className="glow" style={{ transform: `scale(${left})` }} />
        {camera.view
        ? <div className="side"><Watch view={camera.view} ready={camera.status === 'on'} tag={null} words={info.camera} lang={infoLang} large={large} whole={!!spot && viewOf(spot) === 'floor'} onSwap={swap} onClose={() => { setAnswered(true); setClosed(true); camera.close() }} />{upNext}</div>
        : asking && <AskCamera words={info.camera} lang={infoLang} failed={broken} lost={camera.status === 'lost'} onOpen={() => { setAnswered(true); camera.open() }} onNo={() => { setAnswered(true); setTold(true); if (!broken) onNoCamera?.() }} />}
        {reopen && <button className="reopen" lang={infoLang} onClick={camera.open}><Icon name="camera" />{info.camera.on}</button>}
        {move
        ? <Figure key={move.id + move.side} move={move} who={who} at={at} pace={s.pace} filled={matDone} turned={turned} label={`${hindi ?? e.name}, ${word}`} onFail={() => setNoFigure(true)} />
        : <div className="figure words"><p className="say" lang={lang}>{e.spoken[lang] ?? e.instruction_text ?? <span lang={infoLang}>{info.noPicture}</span>}</p></div>}
        {duo && angle}
        {!camera.view && upNext}
        {large && swap && <button className="swap guide" aria-label={info.camera.shrink} lang={infoLang} onClick={swap} />}
      </div>

      <div className="foot" lang={lang}>
        {!duo && angle}
        <div className="now">
          {waiting ? <p className="phase" role="status" lang={infoLang}>{info.mic[mic]}</p> : placing && spot ? <Place view={viewOf(spot)} check={camera.check} info={info} lang={lang} wordsLang={infoLang} /> : (
            <>
              <div>
              {s.asking_pain || s.ask ? <>
              <p className="phase" aria-live="polite" ref={phaseRef} tabIndex={-1}>{render({ kind: s.ask ?? 'ask_pain' }, e, lang)}</p>
              {english && <p className="small" lang="en">{render({ kind: s.ask ?? 'ask_pain' }, e, 'en-IN')}</p>}
              </> : <>
              <p className="phase" aria-live="polite" ref={phaseRef} tabIndex={-1}>{fix ?? (brief ? info.learn : lesson === null ? word : `${info.learn} · ${lesson + 1}/${POINTS}`)}</p>
              {note && <p className="caption note" lang={lang}>{note}</p>}
              {brief && move && <p className="caption" lang={lang}>{teaching(move.id, lang)[0]}</p>}
              {tip && !brief && <p className="caption" lang={lang}>{tip}</p>}
              {camera.check && camera.check !== 'ok' && s.phase === 'ready' && spot && <p className="caption" lang={infoLang}>{info.watch[viewOf(spot)]}</p>}
              {s.phase === 'paused' && s.break_until && !s.reminded && <p className="caption only" lang={infoLang}>{info.breakUntil.replace('{t}', new Date(s.break_until).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }))}</p>}
              {written && <p className="caption" key={written}>{written}</p>}
              {caption && s.line?.kind === 'reply' && <p className="small bycomputer" lang={infoLang}>{info.byComputer}</p>}
              {mic === 'listening' && s.phase === 'instructing' && s.index === 0 && s.set === 1 && <p className="caption hintword" lang={infoLang}><b lang={lang}>“{PRACTICE_WORD[lang]}”</b> {info.anyTime}</p>}
              <p className="where">
                {counted && !pacing && !kept && s.phase !== 'resting' && <span>{t.rep} {s.rep}/{e.repetitions}</span>}
                {!counted && !watched && !kept && e.repetitions && <span>{e.repetitions} {t.rep === 'Rep' ? (e.repetitions === 1 ? 'time' : 'times') : t.rep}</span>}
                {e.sets && big === null && <span>{t.set} {s.set}/{e.sets}</span>}
              </p>
              </>}
              </div>
            </>
          )}
        </div>
        {mic === 'listening' && !waiting && <Orb listening={mic === 'listening'} thinking={thinking} pulse={pulse} />}
      </div>

      {waiting ? (
        <div className="pad" lang={lang}><button className="primary wide" onClick={begin}>{t.startNow}</button></div>
      ) : placing && !s.asking_pain ? (
        <div className="pad" lang={lang}>
          <button className="wide" lang={infoLang} onClick={() => command('resume')}>{info.place.skip}</button>
          <button className="danger wide" onClick={() => command('pain_or_problem')}>{t.pain}</button>
        </div>
      ) : s.asking_pain ? (
        <div className="pad" lang={lang}>
          <button className="danger wide" onClick={() => dispatch({ type: 'PAIN_ANSWER', pain: true, via: 'touch' })}>{t.yes}{english && <small lang="en">{T['en-IN'].yes}</small>}</button>
          <button className="wide" onClick={() => dispatch({ type: 'PAIN_ANSWER', pain: false, via: 'touch' })}>{t.no}{english && <small lang="en">{T['en-IN'].no}</small>}</button>
        </div>
      ) : s.ask === 'feel' ? (
        <div className="pad" lang={infoLang}>
          <button className="danger wide" onClick={() => reply('no')}>{info.notToday}{english && <small lang="en">{EN.notToday}</small>}</button>
          <button className="wide" onClick={() => reply('go_on')}>{info.gently}{english && <small lang="en">{EN.gently}</small>}</button>
          <button className="wide" onClick={() => reply('skip')}>{info.leaveOut}{english && <small lang="en">{EN.leaveOut}</small>}</button>
          <button className="wide" onClick={() => reply('stay')}>{info.longer}{english && <small lang="en">{EN.longer}</small>}</button>
        </div>
      ) : s.ask === 'later' ? (
        <div className="pad" lang={infoLang}>
          {[5, 15, 30, 60].map((n) => <button key={n} onClick={() => { if (!tooSoon('break', askedAt.current, performance.now())) dispatch({ type: 'BREAK', minutes: n, via: 'touch' }) }}>{info.minutes.replace('{n}', `${n}`)}</button>)}
          <button className="primary wide" onClick={() => reply('go_on')}>{info.keep}</button>
        </div>
      ) : s.ask === 'end' ? (
        <div className="pad" lang={infoLang}>
          <button className="primary" onClick={() => reply('go_on')}>{info.keep}</button>
          <button onClick={() => reply('end')}>{info.endYes}</button>
          <button className="danger wide" lang={lang} onClick={() => reply('pain')}>{t.pain}</button>
        </div>
      ) : s.ask === 'reason' ? (
        <div className="pad" lang={infoLang}>
          <button onClick={() => reply('tired')}>{info.tired}</button>
          <button onClick={() => reply('time')}>{info.noTime}</button>
          <button onClick={() => reply('hard')}>{info.tooHard}</button>
          <button onClick={() => reply('end')}>{info.noReason}</button>
          <button className="danger wide" lang={lang} onClick={() => reply('pain')}>{t.pain}</button>
        </div>
      ) : (
        <div className="pad" lang={lang}>
          <div className={`more wide ${s.phase === 'paused' ? 'all' : ''}`} onClickCapture={(ev) => { if (isSecondTap(opened.current, performance.now())) ev.stopPropagation() }}>
            {quiet && s.phase !== 'paused' ? <>
            {own && mic !== 'listening' && <button key="pause" onClick={() => command('pause')}>{t.pause}</button>}
            <button key="more" lang={infoLang} aria-expanded={false} onClick={() => { opened.current = performance.now(); show() }}>{info.more}</button>
            </> : <>
            {working && !own ? <button onClick={() => command('completed')}>{t.done}</button> : s.phase !== 'paused' && <button onClick={() => command('pause')}>{t.pause}</button>}
            <button onClick={() => command('repeat')}>{t.repeat}</button>
            <button onClick={() => command('skip')}>{t.skip}</button>
            {s.phase === 'paused' && s.offer == null && <button lang={infoLang} onClick={() => command('later')}>{info.longer}</button>}
            {s.phase === 'paused' && s.offer == null && (e.sets ?? 1) > s.set && <button lang={infoLang} onClick={() => command('skip_set')}>{info.skipSet}</button>}
            <button onClick={() => command('stop')}>{t.end}</button>
            {s.phase === 'paused' && camera.view && spot && <button lang={infoLang} onClick={camera.place}>{info.place.again}</button>}
            {s.phase === 'paused' && 'mediaDevices' in navigator && !camera.view && !asking && !reopen && <button lang={infoLang} onClick={camera.open}>{info.cam}</button>}
            </>}
          </div>
          {own ? <button className="primary" onClick={() => press('completed')}>{t.done}</button> : working ? <button className="primary" onClick={() => command('pause')}>{t.pause}</button> : <button className="primary" onClick={() => press('resume')}>{s.phase === 'instructing' ? t.startNow : t.start}</button>}
          <button className="danger" onClick={() => command('pain_or_problem')}>{t.pain}</button>
        </div>
      )}
      {DEBUG && <Debug rows={debug} hear={hear} state={`${s.phase} set ${s.set} rep ${s.rep}`} camera={camera} />}
    </main>
  )
}

/** ?debug=1: type what the microphone would hear, and see how it was understood. */
function Debug({ rows, hear, state, camera }: { rows: ReturnType<typeof useSession>['debug']; hear: ReturnType<typeof useSession>['hear']; state: string; camera?: ReturnType<typeof useSession>['camera'] }) {
  const [text, setText] = useState('')
  const n = useRef(1_000_000)
  const save = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(camera?.points.current)], { type: 'application/json' }))
    Object.assign(document.createElement('a'), { href: url, download: 'body-points.json' }).click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }
  return (
    <form className="debug" onSubmit={(ev) => { ev.preventDefault(); const utterance = n.current++; hear({ type: 'speech_start', utterance }); hear({ type: 'final', text, utterance }, true); setText('') }}>
      <input value={text} onChange={(ev) => setText(ev.target.value)} placeholder="Type a voice command" aria-label="Type a voice command" />
      <p>{state}</p>
      {camera?.reading && <p className="reading-now">{camera.reading} <button type="button" className="link" onClick={save}>Save body points (no video)</button></p>}
      <ol>{rows.map((r, i) => <li key={i}>{r.heard} → {r.result}{r.ms !== null && ` (${r.ms} ms from speech start)`}</li>)}</ol>
    </form>
  )
}
