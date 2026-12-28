import { useState } from 'react'
import type { Lang } from '../shared/types.ts'
import { deleteHistory, keepGone, loadGone, loadHistory } from './history.ts'
import { hasAccount } from './account.ts'
import { OUTCOME } from './Summary.tsx'
import { inHindi, words } from './words.ts'

/** Past sessions on this phone. Only there if the user chose to keep them. */
export function Recent({ lang, onDelete }: { lang: Lang; onDelete: () => void }) {
  const [past, setPast] = useState(() => loadHistory().past)
  const w = words(lang)
  const [sure, setSure] = useState(false)
  if (!past.length) return null
  return (
    <section className="recent" aria-labelledby="recent">
      <h2 id="recent">{w('Recent sessions')}</h2>
      <p className="small">{w(hasAccount() ? 'On this phone and in your account.' : 'Only on this phone. Nobody else can see them unless they use this phone.')}</p>
      <ul>
        {past.map((p) => (
          <li key={p.at}>
            <details>
              <summary>
                <span><b>{new Date(p.at).toLocaleString(inHindi(lang) ? 'hi-IN' : 'en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</b>{p.sample && <span className="pill">{w('Sample')}</span>}</span>
                <span className={p.rows.some((r) => r.outcome === 'stopped_pain') ? 'hurt' : ''}>{p.rows.some((r) => r.outcome === 'stopped_pain') ? w('Stopped because of pain or a problem') : w('{n} of {m} completed', { n: p.rows.filter((r) => r.outcome === 'completed').length, m: p.rows.length })}</span>
              </summary>
              <ol>{p.rows.map((r, i) => <li key={i}>{r.name}: {w(OUTCOME[r.outcome])}</li>)}</ol>
            </details>
          </li>
        ))}
      </ul>
      {sure ? (
        <div className="sure">
          <p role="alert">{w('Delete all recent sessions?')}</p>
          <div className="yesno"><button onClick={() => setSure(false)}>{w('Keep them')}</button><button className="danger" onClick={() => { const all = past.map((p) => p.at); if (deleteHistory()) { keepGone([...loadGone(), ...all]); setPast([]); onDelete() } }}>{w('Yes, delete')}</button></div>
        </div>
      ) : <button className="remove" onClick={() => setSure(true)}>{w('Delete all')}</button>}
    </section>
  )
}
