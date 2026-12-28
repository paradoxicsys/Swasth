import { current, type Session } from '../shared/engine.ts'
import type { Lang } from '../shared/types.ts'
import { agreedName } from '../shared/library.ts'
import { words } from './words.ts'

/** After a reload, or Back during a session. Nothing is lost, and nothing plays until it is tapped. */
export function Resume({ session, lang, onContinue, onEnd, onLeave }: { session: Session; lang: Lang; onContinue: () => void; onEnd: () => void; onLeave: () => void }) {
  const w = words(lang)
  const e = current(session)
  return (
    <main className="resume">
      <h1>{w('Your session is paused')}</h1>
      <section className="card">
        <h2>{agreedName(e, lang, session.teach) ?? e.name}</h2>
        <p>{w('Exercise {n} of {m}', { n: session.index + 1, m: session.exercises.length })}{e.sets ? `, ${w('set {n} of {m}', { n: session.set, m: e.sets })}` : ''}</p>
      </section>
      <div className="stack">
        <button className="primary" onClick={onContinue}>{w('Continue')}</button>
        <button onClick={onEnd}>{w('End and see the summary')}</button>
        <button className="link" onClick={onLeave}>{w('Leave without a summary')}</button>
      </div>
    </main>
  )
}
