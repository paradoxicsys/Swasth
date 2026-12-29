import { useState } from 'react'
import type { Lang } from '../shared/types.ts'
import { deleteHistory, keepGone, loadGone, loadHistory, stopKeeping } from './history.ts'
import { words } from './words.ts'

/** Takes every kept session off this phone, and out of the account. It stands with the privacy words, away from the calendar. */
export function Forget({ lang, onDelete }: { lang: Lang; onDelete: () => void }) {
  const [sure, setSure] = useState(false)
  const w = words(lang)
  const remove = () => { const all = loadHistory().past.map((p) => p.at); // Stays off afterwards: whoever deletes them does not want new ones to appear by themselves.
    if (deleteHistory()) { stopKeeping(0); keepGone([...loadGone(), ...all]); onDelete() } }
  if (!sure) return <button className="link remove" onClick={() => setSure(true)}>{w('Delete my past sessions')}</button>
  return (
    <div className="sure">
      <p role="alert">{w('Delete all recent sessions?')}</p>
      <div className="yesno"><button onClick={() => setSure(false)}>{w('Keep them')}</button><button className="danger" onClick={remove}>{w('Yes, delete')}</button></div>
    </div>
  )
}
