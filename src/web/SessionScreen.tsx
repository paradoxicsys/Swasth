import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { correctionLeads, isSecondTap } from '../shared/screen.ts'
import { current, MOVE_MS, type Phase, type Session } from '../shared/engine.ts'
import { cameraMove, spineFor, viewOf, type FormCue, type Seen } from '../shared/form.ts'
import { byTouch, PRACTICE_WORD, render as line } from '../shared/lines.ts'
import { ease, MOVE_WORDS, moveFor } from '../shared/moves.ts'
import { normalise } from '../shared/plan.ts'
import { sheetParts } from '../shared/sheet.ts'
import { POINTS, teaching } from '../shared/teach.ts'
import type { Lang, Plan } from '../shared/types.ts'
import type { MicStatus } from './audio.ts'
import { Figure } from './Figure.tsx'
import { Icon } from './Icon.tsx'
import { hindiName, MovePicture } from './Library.tsx'
import { AskCamera, type MirrorWords } from './Mirror.tsx'
import { Orb } from './Orb.tsx'
import type { Who } from './person.ts'
import { isTrial, type Trial } from '../shared/trial.ts'
import { Watch } from './Watch.tsx'
import { DEBUG, useSession, type Talk } from './useSession.ts'

type Label = 'instructing' | 'ready' | 'exercising' | 'holding' | 'resting' | 'paused' | 'stopped' | 'start' | 'startNow' | 'pause' | 'pain' | 'done' | 'repeat' | 'skip' | 'end' | 'yes' | 'no' | 'summary' | 'rep' | 'set'
const T: Record<Exclude<Lang, Trial>, Record<Label, string>> = {
  'en-IN': { instructing: 'Listen', ready: 'Get ready', exercising: 'Move', holding: 'Hold', resting: 'Rest', paused: 'Paused', stopped: 'Stopped', start: 'Start', startNow: 'Start now', pause: 'Pause', pain: 'I have pain', done: 'Done', repeat: 'Repeat', skip: 'Skip', end: 'End', yes: 'Yes, pain', no: 'No pain', summary: 'See summary', rep: 'Rep', set: 'Set' },
  'hi-IN': { instructing: 'सुनिए', ready: 'तैयार हो जाइए', exercising: 'कीजिए', holding: 'होल्ड', resting: 'आराम', paused: 'रुका हुआ है', stopped: 'रोक दिया', start: 'शुरू', startNow: 'अभी शुरू', pause: 'रुको', pain: 'दर्द है', done: 'हो गया', repeat: 'फिर से', skip: 'छोड़ो', end: 'बंद करो', yes: 'हाँ, दर्द है', no: 'दर्द नहीं है', summary: 'सारांश देखें', rep: 'बार', set: 'सेट' },
  'kn-IN': { instructing: 'ಕೇಳಿ', ready: 'ಸಿದ್ಧರಾಗಿ', exercising: 'ಮಾಡಿ', holding: 'ಹಿಡಿದಿಡಿ', resting: 'ವಿಶ್ರಾಂತಿ', paused: 'ನಿಂತಿದೆ', stopped: 'ನಿಲ್ಲಿಸಲಾಗಿದೆ', start: 'ಶುರು', startNow: 'ಈಗ ಶುರು', pause: 'ನಿಲ್ಲಿಸಿ', pain: 'ನೋವಿದೆ', done: 'ಆಯ್ತು', repeat: 'ಮತ್ತೆ', skip: 'ಬಿಡಿ', end: 'ಮುಗಿಸಿ', yes: 'ಹೌದು, ನೋವಿದೆ', no: 'ನೋವಿಲ್ಲ', summary: 'ಸಾರಾಂಶ ನೋಡಿ', rep: 'ಬಾರಿ', set: 'ಸೆಟ್' },
}
type Info = { cam: string; more: string; endAsk: string; keep: string; endYes: string; noPicture: string; of: (n: number, all: number) => string; sheet: string; warning: string; phoneVoice: string; mayDim: string; sample: string; ask: (q: string) => string; watch: Record<ReturnType<typeof viewOf>, string>; learn: string; following: string; onlyMirror: string; live: Record<FormCue, string>; counted: string; noCamera: string; camera: MirrorWords; trying: string; anyTime: string; gotIt: string; skipTry: string; next: string; last: string; check: Record<Seen['view'], string>; settle: string; danger: string; call: string; mic: Record<MicStatus, string> }
const EN: Info = {
  cam: 'Camera', more: 'More', endAsk: 'End this session?', keep: 'No, keep going', endYes: 'Yes, end it', noPicture: 'We have no picture for this one. Do it the way your physio showed you.',
  of: (n, all) => `Exercise ${n} of ${all}`, sheet: 'On your sheet', warning: 'Warning on your sheet', 
  phoneVoice: 'Using this phone’s own voice', mayDim: 'Your screen may turn off',
  
  watch: {
    side: 'Go 2 to 3 metres away, with one side towards the camera. The picture stays on your phone.', front: 'Go 2 to 3 metres away, facing the camera. The picture stays on your phone.',
    head: 'Sit facing the camera, with your head and shoulders in the picture. The picture stays on your phone.', floor: 'Put the phone low down beside you, so it sees your whole body. The picture stays on your phone.',
  },
  learn: 'How to do it', following: 'Following you', onlyMirror: 'Mirror only. The camera cannot check this one.',
  live: { fast: 'Slower', high: 'A little lower', upright: 'Stay tall', lean: 'Chest up', shoulders: 'Shoulders still', level: 'Chin level', elbow: 'Straighten elbow', knee_bent: 'Straighten knee', knees_close: 'Knees together', heels: 'Heels down', hips_low: 'Hips up', hips_high: 'Hips lower', shallow: 'Rest if tired' },
  counted: 'counted by the camera', noCamera: 'The camera is not counting',
  camera: { ask: 'Follow along with your camera', stays: 'The picture stays on your device. The first time, this downloads about 10 MB.', later: 'Not now', on: 'Turn on camera', off: 'Turn off your camera', starting: 'Opening', failed: 'The camera is blocked or missing', lost: 'The camera stopped', grow: 'Make the camera picture large', shrink: 'Make the guide large' },
  sample: 'Sample', ask: (q) => `Try asking “${q}”`,
  trying: 'Say', anyTime: 'You can say this at any time to pause.', gotIt: 'Heard you', skipTry: 'Start without trying',
  next: 'After this', last: 'This is the last set', check: { ok: 'Ready', not_seen: 'Move back', head_not_seen: 'Show head and shoulders', sideways: 'Turn to the side', face_me: 'Face the camera', other_side: 'Turn around' },
  settle: 'Sit or lie down somewhere comfortable.', danger: 'Chest pain, trouble breathing, numbness or feeling faint? Get medical help now.', call: 'Call 112',
  mic: { off: 'Buttons only', starting: 'Connecting microphone', listening: 'Listening', denied: 'No microphone. Use the buttons.', lost: 'Voice control lost. Use the buttons.' },
}
// Kannada and the languages on trial use the English text here until a native speaker has checked it.
const INFO: Record<Exclude<Lang, Trial>, Info> = {
  'en-IN': EN, 'kn-IN': EN,
  'hi-IN': {
    cam: 'कैमरा', more: 'और विकल्प', endAsk: 'यह सेशन ख़त्म करें?', keep: 'नहीं, जारी रखें', endYes: 'हाँ, ख़त्म करें', noPicture: 'इसका चित्र हमारे पास नहीं है। वैसे ही कीजिए जैसे आपके फ़िज़ियो ने बताया था।',
    of: (n, all) => `एक्सरसाइज़ ${n} / ${all}`, sheet: 'आपकी शीट पर', warning: 'शीट पर चेतावनी', 
    phoneVoice: 'फ़ोन की अपनी आवाज़ चल रही है', mayDim: 'स्क्रीन बंद हो सकती है',
    
    watch: {
      side: 'कैमरे से 2 से 3 मीटर दूर, उसकी तरफ़ साइड करके रहिए। वीडियो फ़ोन में ही रहता है।', front: 'कैमरे से 2 से 3 मीटर दूर, उसकी ओर मुँह करके खड़े होइए। वीडियो फ़ोन में ही रहता है।',
      head: 'कैमरे की ओर मुँह करके बैठिए, सिर और कंधे दिखने चाहिए। वीडियो फ़ोन में ही रहता है।', floor: 'फ़ोन को अपने बगल में नीचे रखिए, ताकि पूरा शरीर दिखे। वीडियो फ़ोन में ही रहता है।',
    },
    learn: 'कैसे करें', following: 'देख रहा हूँ', onlyMirror: 'सिर्फ़ आईना। कैमरा इसे जाँच नहीं सकता।',
    live: { fast: 'धीरे', high: 'थोड़ा नीचे', upright: 'सीधे रहिए', lean: 'छाती ऊपर', shoulders: 'कंधे स्थिर', level: 'ठोड़ी सीधी', elbow: 'कोहनी सीधी', knee_bent: 'घुटना सीधा', knees_close: 'घुटने साथ', heels: 'एड़ियाँ नीचे', hips_low: 'कमर ऊपर', hips_high: 'कमर नीचे', shallow: 'थकान हो तो आराम' },
    counted: 'कैमरे ने गिने', noCamera: 'कैमरा नहीं गिन रहा',
    camera: { ask: 'कैमरे के साथ एक्सरसाइज़ कीजिए', stays: 'वीडियो फ़ोन में ही रहता है। पहली बार लगभग 10 MB डाउनलोड होगा।', later: 'अभी नहीं', on: 'कैमरा चालू करें', off: 'कैमरा बंद करें', starting: 'खुल रहा है', failed: 'कैमरा नहीं मिला', lost: 'कैमरा बंद हो गया', grow: 'कैमरा बड़ा करें', shrink: 'गाइड बड़ा करें' },
    sample: 'नमूना', ask: (q) => `पूछिए “${q}”`,
    trying: 'बोलिए', anyTime: 'आप कभी भी यह बोलकर रोक सकते हैं।', gotIt: 'सुन लिया', skipTry: 'बिना आज़माए शुरू करें',
    next: 'इसके बाद', last: 'यह आख़िरी सेट है', check: { ok: 'तैयार', not_seen: 'पीछे जाइए', head_not_seen: 'सिर और कंधे दिखाइए', sideways: 'साइड में घूमिए', face_me: 'कैमरे की ओर देखिए', other_side: 'घूम जाइए' },
    settle: 'आराम से बैठ जाइए या लेट जाइए।', danger: 'सीने में दर्द, साँस लेने में तकलीफ़, सुन्नपन या चक्कर? अभी डॉक्टरी मदद लीजिए।', call: '112 पर कॉल करें',
    mic: { off: 'सिर्फ़ बटन', starting: 'माइक जुड़ रहा है', listening: 'सुन रहा हूँ', denied: 'माइक नहीं मिला। बटन दबाइए।', lost: 'आवाज़ सुनना बंद हो गया। बटन दबाइए।' },
  },
}
const PHASE: Partial<Record<Phase, Label>> = {
  instructing: 'instructing', ready: 'ready', exercising: 'exercising', holding: 'holding', resting: 'resting', paused: 'paused', pain_stopped: 'stopped', completed: 'summary',
}

/** Questions the app answers from the sheet and its own count. Kannada waits for a native speaker. */
const QUESTIONS: Partial<Record<Lang, string[]>> = { 'en-IN': ['how many left?', 'which side?'], 'hi-IN': ['कितने बचे?', 'कौन सा पैर?'] }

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
const SHOWN = new Set(['instruction', 'count', 'hold', 'release', 'timed_start'])

export function SessionScreen({ plan, talk, lang, setLang, sarvam, withMic, withCamera, figures, who, earlier, onChange, onDone }: { talk: Talk; earlier?: Session; onChange: (s: Session) => void; plan: Plan; lang: Lang; setLang: (l: Lang) => void; sarvam: boolean; withMic: boolean; withCamera: boolean; figures: string[]; who: Who; onDone: (s: Session) => void }) {
  const { camera, session: s, mic, backupVoice, awake, debug, start, command, dispatch, hear, heard, pulse, practice, begin, thinking } = useSession(plan, lang, setLang, sarvam, figures, earlier, talk)
  // The tap that opened this screen is still under way, and that is what lets the phone play sound and open the microphone.
  useLayoutEffect(() => { start(withMic, withCamera) }, [])
  const [noFigure, setNoFigure] = useState(false)
  const [swapped, setSwapped] = useState(false)
  // Asked for once, before moving. Those who came for camera counting have answered already.
  const [answered, setAnswered] = useState(withCamera)
  // Closing the camera is not a no to it: a button stays where the picture was.
  const [closed, setClosed] = useState(false)
  // Each time the camera fails it is said once.
  const [told, setTold] = useState(false)
  const broken = camera.status === 'denied' || camera.status === 'lost'
  useEffect(() => { if (!broken) setTold(false) }, [broken])
  const duo = useWide()
  // A laptop has room for both side by side, so there is nothing to swap.
  const large = swapped && !duo
  const shown = isTrial(lang) ? 'en-IN' : lang
  const t = T[shown]
  const info = INFO[shown]
  const infoLang = info === EN ? 'en' : lang
  const e = current(s)
  const move = !noFigure && figures.includes(e.id) ? moveFor(e) : null
  const done = useRef(false)
  // These two moments replace every button, so move the reader to the new message instead of losing its place.
  const stage = useRef<HTMLElement>(null)
  const phaseRef = useRef<HTMLParagraphElement>(null)
  const urgent = s.phase === 'pain_stopped' ? 'stopped' : s.asking_pain ? 'asking' : null
  useEffect(() => { if (urgent) phaseRef.current?.focus({ preventScroll: true }) }, [urgent])
  useEffect(() => { if (s.phase === 'summary' && !done.current) { done.current = true; onDone(s) } }, [s, onDone])

  // Kept as it goes, so a reload can carry on from here.
  useEffect(() => { onChange(s) }, [s.seq, s.phase, s.seen, onChange])
  const waiting = s.seq === 0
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
  // What the large button does. When that changes, a quick second tap was meant for the old one.
  const main = practice !== 'off' ? 'try' : own ? 'done' : working ? 'pause' : 'start'
  const button = useRef<{ does: string; at: number | null }>({ does: main, at: null })
  useLayoutEffect(() => { if (button.current.does !== main) button.current = { does: main, at: performance.now() } }, [main])
  const press = (intent: 'completed' | 'resume') => { if (!isSecondTap(button.current.at, performance.now())) command(intent) }
  const status = [!(broken && mic === 'off') && info.mic[mic], broken && info.noCamera, !broken && backupVoice && info.phoneVoice, !broken && !awake && info.mayDim].filter(Boolean).join(' · ')
  const questions = QUESTIONS[lang]
  const hint = mic === 'listening' && !waiting && awake && !backupVoice && questions ? info.ask(questions[(s.index + s.set) % questions.length]!) : null
  const parts = sheetParts(e, s.line)
  // The card's heading is the name, so the sheet's own copy of it would only repeat.
  const hindi = hindiName(e, lang)
  const plain = parts.filter((p) => !p.warning && normalise(p.text) !== normalise(e.name ?? ''))
  const warning = parts.filter((p) => p.warning).map((p) => p.text.trim()).join(' ') || e.precautions_text
  const caption = s.line && !SHOWN.has(s.line.kind)
  const pacing = counted && s.phase === 'exercising'
  const [out, back] = (move && MOVE_WORDS[move.id][lang]) ?? []
  const word = (pacing && (s.cue === 'move' ? out : back)) || t[PHASE[s.phase] ?? 'ready']

  // Where the figure should be. It follows the session clock, so it can never run ahead of the voice.
  const through = pacing && s.remaining_ms !== null ? ease(1 - s.remaining_ms / (MOVE_MS * s.pace)) : 0
  const at = s.phase === 'paused' ? 'freeze' : s.phase === 'holding' ? 1 : pacing ? (s.cue === 'move' ? through : 1 - through) : s.phase === 'resting' || s.phase === 'completed' ? 0 : 'demo'
  const left = s.phase === 'holding' && s.remaining_ms !== null && e.hold_seconds ? s.remaining_ms / (e.hold_seconds * 1000) : 0

  // The next exercise is shown when there is a moment to look. The very last set is always marked.
  const after = s.exercises[s.index + 1]
  const calm = s.phase === 'resting'
  const lastSet = !after && s.set >= (e.sets ?? 1) && calm

  // Only what the exercise needs is on the screen. The rest comes with a tap and leaves again. A laptop has room for it.
  const [extras, setExtras] = useState(false)
  const [taps, setTaps] = useState(0)
  // Ending cannot be undone, so it is asked once.
  const [ending, setEnding] = useState(false)
  const opened = useRef<number | null>(null)
  const fixed = duo || practice !== 'off' || !!s.asking_pain
  useEffect(() => { setExtras(false) }, [working, s.phase, s.index])
  useEffect(() => { if (s.phase !== 'paused') setEnding(false) }, [s.phase])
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

  const asking = s.phase !== 'completed' && 'mediaDevices' in navigator && (broken ? !told : !answered && !working && (duo || practice === 'off'))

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
      el.style.setProperty('--panel', `${Math.round(base + (joined ? ask.height + 16 : 0))}px`)
      el.style.setProperty('--base', `${Math.round(base)}px`)
    }
    const watch = new ResizeObserver(fit)
    for (const x of [el, part('top'), part('strip'), part('foot'), part('pad'), el.querySelector('.ask')]) if (x) watch.observe(x)
    fit()
    return () => watch.disconnect()
  }, [stopped, s.phase, practice === 'off', duo, asking, broken])

  const swap = !duo ? () => setSwapped((l) => !l) : undefined
  const drawn = cameraMove(e, DEBUG, figures.includes(e.id)), spot = camera.spineLost && spineFor(drawn) ? null : drawn
  const seen = camera.noticing
  /** One short word over the picture, always up to date. The voice says the rest. */
  const chip = camera.check ? { tone: camera.check, text: info.check[camera.check] }
    : !working || camera.status !== 'on' ? null
    : !spot ? { tone: 'mirror', text: info.onlyMirror }
    : !seen ? null
    : seen.view !== 'ok' ? { tone: seen.view, text: info.check[seen.view] }
    : seen.live ? { tone: 'fix', text: info.live[seen.live] } : { tone: 'ok calm', text: info.following }
  const reopen = (closed || broken) && !camera.view && !asking && practice === 'off'
  // A correction takes the place of the main word, so there is one thing to read and one place to look.
  const wrong = chip && !chip.tone.startsWith('ok') && chip.tone !== 'mirror' ? chip.text : null
  const fix = correctionLeads(s.phase, !!s.asking_pain) ? wrong : null
  // Before moving it is only a note under the word. While paused the words there matter more.
  const note = working || s.phase === 'paused' ? null : wrong
  const lesson = s.line?.kind === 'form' ? s.line.n : null
  const tip = move && working && !caption ? teaching(move.id, shown)[POINTS - 1] : null

  const upNext = !waiting && practice === 'off' && ((after && calm) || lastSet) && (
  <div className="upnext" lang={infoLang}>
    {lastSet ? <b>{info.last}</b> : <><MovePicture e={after!} who={who} /><p><small>{info.next}</small><b lang={hindiName(after!, lang) ? lang : 'und'}>{hindiName(after!, lang) ?? after!.name}</b></p></>}
  </div>
)

  const strip = useRef<HTMLDivElement>(null)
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
          <p className="caption">{render(s.line!, e, lang)}</p>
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

  return (
    <main ref={stage} className={`stage ${s.phase} call ${duo ? 'duo' : ''} ${quiet ? 'quiet' : ''} ${lesson !== null ? 'lesson' : ''} ${fix ? 'fixing' : ''}`} onClick={touch} onKeyDown={(ev) => { if (ev.key === 'Tab') show() }}>
      <div className="top">
        <p className={`mic ${mic} ${camera.status === 'denied' || camera.status === 'lost' ? 'trouble' : ''}`} role="status" lang={infoLang}>{heard ? <b className="heard" aria-hidden="true">“{heard}”</b> : <>{status}{hint && <span className="hint" aria-hidden="true"> · {hint}</span>}</>}</p>
        <p className="count" lang={infoLang} aria-label={info.of(s.index + 1, s.exercises.length)}>{s.index + 1} / {s.exercises.length}</p>
      </div>

      <div className="strip">
        {plan.source === 'sample' && <span className="pill" lang={infoLang}>{info.sample}</span>}
        <h1>{hindi ?? e.name}{hindi && <small lang="und">{e.name}</small>}{s.exercises.length > 1 && <span className="nth" aria-hidden="true">{s.index + 1}/{s.exercises.length}</span>}</h1>
        {!waiting && plain.length > 0 && (
          <div className="words-on-sheet" ref={strip} tabIndex={0} role="group" aria-label={info.sheet}>
            <p lang="und">{plain.map((p, i) => <Fragment key={i}>{p.lit ? <mark>{p.text.trimEnd()}</mark> : p.text.trimEnd()}{' '}</Fragment>)}</p>
          </div>
        )}
        {big !== null && practice === 'off' && (
          <div className={`counter ${timed ? 'clock' : ''}`}>
            <p className="big"><b key={big}>{big}</b>{timed ? <small>{lang === 'hi-IN' ? 'से' : 's'}</small> : (pacing || watched || kept) && e.repetitions && <small>/{e.repetitions}</small>}</p>
            {e.sets && <p className="where">{t.set} {s.set}/{e.sets}</p>}
          </div>
        )}
        {warning && <p className="warn"><span className="hidden" lang={infoLang}>{info.warning}: </span>{warning}</p>}
      </div>

      <div className="scene">
        <div className="glow" style={{ transform: `scale(${left})` }} />
        {camera.view
        ? <div className="side"><Watch view={camera.view} ready={camera.status === 'on'} tag={null} words={info.camera} lang={infoLang} large={large} onSwap={swap} onClose={() => { setAnswered(true); setClosed(true); camera.close() }} />{upNext}</div>
        : asking && <AskCamera words={info.camera} lang={infoLang} failed={broken} lost={camera.status === 'lost'} onOpen={() => { setAnswered(true); camera.open() }} onNo={() => { setAnswered(true); setTold(true) }} />}
        {reopen && <button className="reopen" lang={infoLang} onClick={camera.open}><Icon name="camera" />{info.camera.on}</button>}
        {move
        ? <Figure key={move.id + move.side} move={move} who={who} at={at} label={`${e.name}, ${word}`} onFail={() => setNoFigure(true)} />
        : <div className="figure words"><p className="say" lang={lang}>{e.spoken[lang] ?? e.instruction_text ?? <span lang={infoLang}>{info.noPicture}</span>}</p></div>}
        {!camera.view && upNext}
        {large && swap && <button className="swap guide" aria-label={info.camera.shrink} lang={infoLang} onClick={swap} />}
      </div>

      <div className="foot" lang={lang}>
        <div className="now">
          {practice !== 'off' ? (
            <div className="try" aria-live="polite" lang={infoLang}>
              <p className="where">{practice === 'heard' ? info.gotIt : mic === 'listening' ? info.trying : info.mic[mic]}</p>
              <p className={`word ${practice === 'heard' ? 'got' : ''}`} lang={lang}>{practice === 'heard' ? <Icon name="check" /> : null}{PRACTICE_WORD[lang]}</p>
              <p className="caption">{withCamera && spot ? info.watch[viewOf(spot)] : info.anyTime}</p>
            </div>
          ) : (
            <>
              <div>
              <p className="phase" aria-live="polite" ref={phaseRef} tabIndex={-1}>{fix ?? (lesson === null ? word : `${info.learn} · ${lesson + 1}/${POINTS}`)}</p>
              {chip?.tone === 'mirror' && <p className="caption only" lang={infoLang}>{chip.text}</p>}
              {note && <p className="caption note" lang={infoLang}>{note}</p>}
              {tip && <p className="caption" lang={infoLang}>{tip}</p>}
              {camera.check && camera.check !== 'ok' && s.phase === 'ready' && spot && <p className="caption" lang={infoLang}>{info.watch[viewOf(spot)]}</p>}
              {caption && !(ending && s.phase === 'paused') && <p className="caption">{render(s.line!, e, lang)}</p>}
              <p className="where">
                {counted && !pacing && !kept && <span>{t.rep} {s.rep}/{e.repetitions}</span>}
                {!counted && !watched && !kept && e.repetitions && <span>{e.repetitions} {t.rep === 'Rep' ? (e.repetitions === 1 ? 'time' : 'times') : t.rep}</span>}
                {e.sets && big === null && <span>{t.set} {s.set}/{e.sets}</span>}
              </p>
              </div>
            </>
          )}
        </div>
        {mic === 'listening' && (!waiting || practice !== 'off') && <Orb listening={mic === 'listening'} thinking={thinking} pulse={pulse} />}
      </div>

      {practice !== 'off' ? (
        <div className="pad"><button className="wide" lang={infoLang} onClick={begin}>{info.skipTry}</button></div>
      ) : s.asking_pain ? (
        <div className="pad" lang={lang}>
          <button className="danger wide" onClick={() => dispatch({ type: 'PAIN_ANSWER', pain: true, via: 'touch' })}>{t.yes}</button>
          <button className="wide" onClick={() => dispatch({ type: 'PAIN_ANSWER', pain: false, via: 'touch' })}>{t.no}</button>
        </div>
      ) : ending && s.phase === 'paused' ? (
        <div className="pad" lang={lang}>
          <p className="asked wide" role="status" lang={infoLang}>{info.endAsk}</p>
          <button className="primary" lang={infoLang} onClick={() => setEnding(false)}>{info.keep}</button>
          <button lang={infoLang} onClick={() => command('stop')}>{info.endYes}</button>
          <button className="danger wide" onClick={() => command('pain_or_problem')}>{t.pain}</button>
        </div>
      ) : (
        <div className="pad" lang={lang}>
          <div className="more wide" onClickCapture={(ev) => { if (isSecondTap(opened.current, performance.now())) ev.stopPropagation() }}>
            {quiet && s.phase !== 'paused' ? <>
            {own && mic !== 'listening' && <button key="pause" onClick={() => command('pause')}>{t.pause}</button>}
            <button key="more" lang={infoLang} aria-expanded={false} onClick={() => { opened.current = performance.now(); show() }}>{info.more}</button>
            </> : <>
            {working && !own ? <button onClick={() => command('completed')}>{t.done}</button> : s.phase !== 'paused' && <button onClick={() => command('pause')}>{t.pause}</button>}
            <button onClick={() => command('repeat')}>{t.repeat}</button>
            <button onClick={() => command('skip')}>{t.skip}</button>
            <button onClick={() => { if (s.phase !== 'paused') command('pause'); setEnding(true) }}>{t.end}</button>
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
