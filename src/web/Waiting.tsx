import type { Lang } from '../shared/types.ts'
import type { Who } from './person.ts'
import { LANGS, WORDS } from './Ready.tsx'
import { inOwnWords, words } from './words.ts'

/** The sheet is read in the background, so the user can set up meanwhile. Nothing here depends on the reading. */
export function Waiting({ found, image, lang, choice, setLang, who, setWho, onBusy, onCheck, onType }: {
  /** How many exercises were found. Null while the sheet is still being read. */
  found: number | null; image: string | null; lang: Lang; choice: Lang; setLang: (l: Lang) => void; who: Who; setWho: (w: Who) => void
  /** The user has started on something here, so the page must not change by itself. */
  onBusy: () => void; onCheck: () => void; onType: () => void
}) {
  const w = words(lang)
  const ready = found !== null
  return (
    <main className="waiting">
      <div className="top">
        {image && <img className={ready ? '' : 'busy'} src={image} alt={w('The sheet you sent')} />}
        <div>
          <h1>{w(ready ? 'Your sheet is ready' : 'Reading your sheet')}</h1>
          {!ready && <p>{w('This can take up to a minute. You will check every detail before anything is spoken.')}</p>}
        </div>
      </div>

      <h2>{w('Set up while you wait')}</h2>
      <p className="small">{w('You can change these later.')}</p>
      <div onClickCapture={onBusy}>
        <div className="langs" role="group" aria-label={w('Voice language')}>
          {LANGS.map((l) => (
            <button key={l.id} aria-pressed={choice === l.id} lang={l.id} onClick={() => setLang(l.id)}>{l.name}{l.note && <small>{w(l.note)}</small>}</button>
          ))}
        </div>
        <div className="who">
          <p id="who">{w('Who should show you the exercises?')}</p>
          <div className="yesno" role="group" aria-labelledby="who">
            <button aria-pressed={who === 'man'} onClick={() => setWho('man')}>{w('Man')}</button>
            <button aria-pressed={who === 'woman'} onClick={() => setWho('woman')}>{w('Woman')}</button>
          </div>
        </div>
      </div>

      <h2>{w('What you can say')}</h2>
      <ul className="words" lang={lang}>{WORDS[lang].map(([say, m]) => <li key={say} className={m === 'stop for pain' ? 'hurts' : ''}><b>{say}</b>{m && !inOwnWords(lang) && <span lang="en">{m}</span>}</li>)}</ul>

      <div className="dock">
        <p role="status">{ready ? w(found === 1 ? 'Found 1 exercise. Check it against your sheet.' : 'Found {n} exercises. Check them against your sheet.', { n: found }) : w('Still reading your sheet')}</p>
        {ready ? <button className="primary" onClick={onCheck}>{w('Check my sheet')}</button> : <button onClick={onType}>{w('Type it in instead')}</button>}
      </div>
    </main>
  )
}
