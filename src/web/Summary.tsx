import { useEffect, useRef, useState } from 'react'
import { Top } from './Top.tsx'
import { cardPicture } from './card.ts'
import { keepGone, keepSession, loadGone, stopKeeping } from './history.ts'
import { Icon, type IconName } from './Icon.tsx'
import { agreedName } from '../shared/library.ts'
import { MovePicture } from './Library.tsx'
import type { Who } from './person.ts'
import type { FormCue } from '../shared/form.ts'
import type { Lang } from '../shared/types.ts'
import type { EndReason } from '../shared/asks.ts'
import { matchKeyword } from '../shared/safety.ts'
import { SpokenNote } from './SpokenNote.tsx'
import { pictureAsPdf } from './pdf.ts'
import { useReportVoice } from './useReportVoice.ts'
import { dateIn, words, type Words } from './words.ts'
import { highlight, summarise, type Session, type SummaryRow } from '../shared/engine.ts'

export const OUTCOME: Record<SummaryRow['outcome'], string> = {
  completed: 'Completed', skipped: 'Skipped', stopped_pain: 'Stopped because of pain or a problem', stopped_user: 'Ended early', not_started: 'Not started', started: 'Not finished',
}

const MARK: Record<SummaryRow['outcome'], IconName> = { completed: 'check', skipped: 'skip', stopped_pain: 'stop', stopped_user: 'pause', not_started: 'wait', started: 'pause' }

const WHY: Record<EndReason, string> = { tired: 'Tired or worn out', time: 'Short of time', hard: 'Too hard' }

const ASKED = { side: 'which side to use', left: 'how many to do' }

const CUES: Record<FormCue, string> = { heels: 'heels lifting', lean: 'leaning forward', hips_low: 'hips dropping', hips_high: 'hips high', fast: 'going quickly', shallow: 'smaller movement than at the start', high: 'lifting high', upright: 'body leaning', shoulders: 'shoulders turning', level: 'head tilting', elbow: 'elbow bending', knee_bent: 'knee bending', knees_close: 'knee moving forward' }

export function describe(r: SummaryRow, w: Words): string {
  const bits: string[] = []
  if (r.outcome !== 'not_started') {
    bits.push(r.sets_planned ? w('{n} of {m} sets finished', { n: r.sets_done, m: r.sets_planned }) : w(r.sets_done ? 'Finished once' : 'Not finished'))
    if (r.reps_done !== null) bits.push(w('{n} of {m} repetitions', { n: r.reps_done, m: r.reps_planned! }) + (r.self_reported ? ` ${w('(as told by the patient)')}` : ''))
    else if (r.self_reported) bits.push(w('As told by the patient'))
  }
  if (r.camera) {
    const h = r.camera.holds
    // A shorter hold used up one of the sheet's repetitions, so it is told apart here.
    if (h) bits.push([w('Camera saw {n} full holds', { n: h.full }), h.short && w('{n} shorter', { n: h.short }), h.unseen && w('{n} out of sight for a while', { n: h.unseen })].filter(Boolean).join(', '))
    else bits.push(w('Camera counted {n}', { n: r.camera.reps }))
    if (r.camera.cues.length) bits.push(w('Camera cues given: {list}', { list: r.camera.cues.map(([c, n]) => `${w(CUES[c])} (${n})`).join(', ') }))
  }
  if (r.pain_at) {
    // When they went on after it, the outcome does not say that something hurt.
    const at = { n: r.pain_at.set, m: r.pain_at.rep }
    bits.push(r.outcome === 'stopped_pain' ? w('Reported during set {n}, repetition {m}', at) : w('Reported pain or a problem in set {n}, repetition {m}', at))
    if (r.pain_at.severe) bits.push(w('Patient reported a serious symptom'))
  }
  if (r.ended_for) bits.push(w('Reason given: {r}', { r: w(WHY[r.ended_for]) }))
  for (const q of r.unanswered) bits.push(q ? w('Asked {q}, which the confirmed plan does not say', { q: w(ASKED[q]) }) : w('Asked a question the app could not answer'))
  return bits.join(w('. '))
}

export function Summary({ onAccount, draft, onDraft, session, sample, saved, kept, setKept, lang, who, sarvam, onReset }: { onAccount: (() => void) | null; draft: string; onDraft: (notes: string) => void; session: Session; sample: boolean; saved: boolean; kept: boolean; setKept: (on: boolean) => void; lang: Lang; who: Who; sarvam: boolean; onReset: () => void }) {
  const w = words(lang)
  const [notes, setNotes] = useState(draft)
  useEffect(() => { onDraft(notes) }, [notes, onDraft])
  const addNote = (t: string) => setNotes((n) => [n.trim(), t].filter(Boolean).join(' ').slice(0, 1000))
  const [sendFailed, setSendFailed] = useState(false)
  // The physio knows an exercise by the name on the sheet, so a Hindi name never replaces it.
  const inWords = (i: number) => agreedName(session.exercises[i]!, lang, session.teach)
  const plain = summarise(session)
  const rows = plain.map((r, i) => ({ ...r, name: inWords(i) ? `${inWords(i)} (${r.name})` : r.name }))
  const [sure, setSure] = useState(false)
  const began = new Date(session.log[0]?.at ?? Date.now())
  const minutes = Math.max(1, Math.round(((session.log.at(-1)?.at ?? began.getTime()) - began.getTime()) / 60_000))
  const when = dateIn(began, lang, 'moment')
  const length = w('{when}, about {n} min', { when, n: minutes })
  const pain = rows.some((r) => r.pain_at)
  const best = highlight(rows)

  const asText = () => [w('Swasth: home session'), length, '', ...rows.map((r, i) => [`${i + 1}. ${r.name}: ${w(OUTCOME[r.outcome])}`, describe(r, w)].filter(Boolean).join('\n   ')), '', `${w('Patient’s notes')}: ${notes.trim() || w('none')}`, '', w('A record of what the app guided and what the patient reported. Not a medical assessment.')].join('\n')

  async function send() {
    try {
      await navigator.share({ title: 'Home exercise session', text: asText() })
      setSendFailed(false)
    } catch (e) {
      // Closing the share menu is not a failure.
      setSendFailed((e as Error).name !== 'AbortError')
    }
  }

  const [notKept, setNotKept] = useState(false)
  const keep = (on: boolean) => {
    if (!on) keepGone([...loadGone(), +began])
    else keepGone(loadGone().filter((x) => x !== +began))
    const ok = on ? keepSession(+began, plain.map((r, i) => ({ ...r, times: session.exercises[i]!.times_per_day })), sample) : stopKeeping(+began)
    setNotKept(!ok)
    setKept(ok ? on : !on)
  }
  // Already turned on: this session joins the others without asking again.
  useEffect(() => { if (kept && !loadGone().includes(+began)) keep(true) }, [])

  const [picture, setPicture] = useState<{ file: File; url: string } | null>(null)
  const [withNotes, setWithNotes] = useState(false)
  const [noPicture, setNoPicture] = useState(false)
  const making = useRef(0)
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => () => { if (picture) URL.revokeObjectURL(picture.url) }, [picture])

  const draw = (include: boolean) => cardPicture({
    title: w('Home exercise session'), when: length, tally: String(rows.filter((r) => r.outcome === 'completed').length), of: w('of {n} exercises completed', { n: rows.length }),
    pain: pain ? w('The patient reported pain or a problem.') : null,
    rows: rows.map((r) => ({ name: r.name, outcome: r.outcome, result: w(OUTCOME[r.outcome]), detail: describe(r, w) })),
    notes: include && notes.trim() ? `${w('Patient’s notes')}: ${notes.trim()}` : null,
    foot: w('A record of what the app guided and what you reported. It is not a medical assessment.'),
  })

  /** The user sees the exact picture before it can leave the phone. Notes stay off it unless they are asked for. */
  async function preview(include: boolean) {
    const turn = ++making.current
    setWithNotes(include)
    setNoPicture(false)
    try {
      const blob = await draw(include)
      if (turn !== making.current) return false
      const file = new File([blob], `swasth-session-${began.toISOString().slice(0, 10)}.png`, { type: 'image/png' })
      setPicture({ file, url: URL.createObjectURL(blob) })
      if (!box.current?.open) box.current?.showModal()
      return true
    } catch { setNoPicture(true); return false }
  }
  const canShare = !!picture && 'canShare' in navigator && navigator.canShare({ files: [picture.file] })
  async function sendPicture() {
    try { await navigator.share({ files: [picture!.file] }); setSendFailed(false) } catch (e) {
      if ((e as Error).name !== 'AbortError') { box.current?.close(); setSendFailed(true) }
    }
  }

  const save = (file: Blob, ending: string) => {
    const url = URL.createObjectURL(file)
    Object.assign(document.createElement('a'), { href: url, download: `physio-session-${began.toISOString().slice(0, 10)}.${ending}` }).click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }
  const download = () => save(new Blob(['\ufeff', asText()], { type: 'text/plain;charset=utf-8' }), 'txt')
  /** Like the printed page, it has the notes on it. */
  const savePdf = async () => { setNoPicture(false); save(await pictureAsPdf(await draw(true)), 'pdf') }

  // Somebody who told the app a note expects it on the picture. They still see it, and can untick it, before it leaves the phone.
  const dictated = useRef(false)
  const voice = useReportVoice(lang, session.exercises[session.index]!, {
    lines: () => [length, ...rows.map((r) => `${r.name}. ${w(OUTCOME[r.outcome])}. ${describe(r, w)}`), ...(notes.trim() ? [`${w('Patient’s notes')}. ${notes.trim().slice(0, 600)}`] : [])],
    pdf: savePdf, print: () => window.print(), send: async () => { if (!(await preview(dictated.current && !!notes.trim()))) throw new Error('picture') },
    note: (text) => { dictated.current = true; addNote(text) },
  })

  return (
    <main className="summary">
      <p className="printonly">{w('Swasth: home exercise session')}</p>
      <Top plain={!!pain} done={rows.filter((r) => r.outcome === 'completed').length / Math.max(1, rows.length)}>
      <h1>{w('Show this to your physio')}</h1>
      <p className="lead">{length}</p>
      {/* The switch stays as long as the microphone may be open. */}
      {voice.status !== 'off' && voice.status !== 'denied' && <div className="notice noprint" role="status">{voice.status === 'listening' && <p><Icon name="mic" /> {w('Listening. Ask me to read the report, save it as a PDF, write a note or send it.')}</p>}<button className="link" onClick={voice.stop}>{w('Turn off the microphone')}</button></div>}
      {pain && <p className="notice bad">{w('You reported pain or a problem. Speak to your physio before you exercise again.')}</p>}
      <p className="tally"><b>{rows.filter((r) => r.outcome === 'completed').length}</b> {w('of {n} exercises completed', { n: rows.length })}</p>
      {best && <p className="lead">{best.kind === 'all' ? w('You finished every exercise in your plan.') : best.kind === 'sets' ? w('You finished all {n} sets of {name}.', { n: best.n, name: best.name }) : w('You finished {name}.', { name: best.name })}</p>}
      </Top>
      <ol>
        {rows.map((r, i) => (
          <li key={i} className={r.outcome}>
            <span className="doer"><MovePicture e={session.exercises[i]!} who={who} shown={session.teach.includes(session.exercises[i]!.id)} /><span className="mark"><Icon name={MARK[r.outcome]} /></span></span>
            <div>
              <h2>{r.name}</h2>
              <p className="outcome">{w(OUTCOME[r.outcome])}</p>
              {r.reps_done !== null && !!r.reps_planned && r.outcome !== 'not_started' && <div className="track" aria-hidden="true"><i style={{ width: `${Math.min(100, (100 * r.reps_done) / r.reps_planned)}%` }} /></div>}
              <p className="small">{describe(r, w)}</p>
            </div>
          </li>
        ))}
      </ol>
      <label className="notes noprint">{w('Your notes for the physio')}<textarea rows={3} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
      {sarvam && <SpokenNote key={lang} lang={lang} w={w} onText={addNote} onOpen={voice.stop} />}
      {sarvam && notes && <p className="small noprint">{w('Check these words before you show or send them.')}</p>}
      {matchKeyword(notes)?.intent === 'severe_symptom' && <p className="notice bad" role="alert">{w('If you feel this now, get medical help at once.')} <a href="tel:112">{w('Call 112')}</a></p>}
      {/* A text box prints only the lines that fit in it. */}
      <div className="printonly"><b>{w('Patient’s notes')}</b><p className="written">{notes.trim() || w('none')}</p></div>
      <p className="small">{w('A record of what the app guided and what you reported. It is not a medical assessment.')}{!kept && <span className="noprint"> {w('It disappears when you close this page.')}</span>}{saved && <span className="noprint"> {w('Your exercises stay on this phone for next time.')}</span>}</p>
      <div className="keep noprint">
        <label className="tick"><input type="checkbox" checked={kept} onChange={(e) => keep(e.target.checked)} />{w('Keep my sessions on this phone')}</label>
        <p className="small">{w('Only the date, the exercises and how each one ended. Not your sheet, notes or voice. Anyone who uses this phone can see it.')}</p>
        {notKept && <p className="notice bad" role="alert">{w('This phone would not save it.')}</p>}
      </div>
      <div className="stack noprint">
        {'share' in navigator && <button className="primary" onClick={() => void send()}>{w('Send to your physio')}</button>}
        {sendFailed && <p className="notice bad" role="alert">{w('Your phone could not open the share menu. Print it or download it instead.')}</p>}
        <button className={'share' in navigator ? '' : 'primary'} onClick={() => void savePdf().catch(() => setNoPicture(true))}>{w('Save as PDF')}</button>
        {noPicture && <p className="notice bad" role="alert">{w('The picture could not be made. Print it or download it instead.')}</p>}
        <details className="others" open={noPicture || sendFailed || undefined}>
          <summary>{w('More ways to save or share')}</summary>
          <button onClick={() => void preview(false)}><Icon name="camera" />{w('Make a picture to share')}</button>
          <button onClick={() => window.print()}>{w('Print')}</button>
          <button onClick={download}>{w('Download as text')}</button>
        </details>
        {kept ? <button className="link" onClick={onReset}>{w('Back to home')}</button> : sure ? (
          <div className="sure">
            <p role="alert">{w('Delete this record?')}</p>
            <div className="yesno"><button onClick={() => setSure(false)}>{w('Go back')}</button><button className="danger" onClick={onReset}>{w('Yes, delete')}</button></div>
          </div>
        ) : <button className="remove" onClick={() => setSure(true)}>{w('Delete this record')}</button>}
      </div>
      {onAccount && (
        <section className="card noprint">
          <h2>{w('Use these exercises on another phone?')}</h2>
          <p className="small">{w('Make a free account with your phone number and a password.')}</p>
          <button onClick={onAccount}>{w('Make an account')}</button>
        </section>
      )}
      <dialog ref={box} className="show shot noprint" aria-label={w('Your picture')}>
        {picture && (
          <div>
            <h2>{w('Your picture')}</h2>
            <p className="small">{w('It is made on this phone. Nothing is sent until you share it.')}</p>
            <img src={picture.url} alt={[length, ...rows.map((r) => `${r.name}: ${w(OUTCOME[r.outcome])}`)].join('. ')} />
            {notes.trim() && <label className="tick"><input type="checkbox" checked={withNotes} onChange={(e) => void preview(e.target.checked)} />{w('Include my notes')}</label>}
            <div className="yesno">
              <button onClick={() => box.current?.close()}>{w('Close')}</button>
              {canShare ? <button className="primary" onClick={() => void sendPicture()}>{w('Share')}</button> : <a className="button primary" href={picture.url} download={picture.file.name}>{w('Save picture')}</a>}
            </div>
          </div>
        )}
      </dialog>
    </main>
  )
}
