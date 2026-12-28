import type { Lang } from '../shared/types.ts'
import { Icon } from './Icon.tsx'
import { words } from './words.ts'

/** The three ways to put exercises in. One page, one question. */
export function Add({ lang, sarvam, checked, replaces, error, onPhoto, onPick, onType, onSample }: { lang: Lang; sarvam: boolean; checked: boolean; /** There are exercises already. */ replaces: boolean; error: string | null; onPhoto: (f: File) => void; onPick: () => void; onType: () => void; onSample: () => void }) {
  const w = words(lang)
  return (
    <main className="adding">
      <h1>{w('Add exercises')}</h1>
      <p className="lead">{w('Only the ones your physio gave you.')}</p>
      {error && <p className="notice bad" role="alert">{w(error)}{!/not set up/.test(error) && ` ${w('Try again with a clear, well-lit photo, or type the exercises in.')}`}</p>}
      <div className="ways">
        <label className={`button ${sarvam ? '' : 'off'}`}>
          <i className="art"><img src="/samples/sheet-1-knee.png" className="sheet" alt="" /><Icon name="camera" /></i><span><b>{w('Photo of my sheet')}</b><small>{w(checked && !sarvam ? 'Photo reading is not connected on this server yet.' : 'The app reads it, and you check every line.')}</small></span>
          <input type="file" accept="image/jpeg,image/png,application/pdf" disabled={!sarvam} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onPhoto(f) }} />
        </label>
        <button onClick={onPick}><i className="art"><img src="/moves/woman-bridge.webp" alt="" width="480" height="400" /></i><span><b>{w('Pick from pictures')}</b><small>{w('Tap the ones on your sheet, then copy the amounts.')}</small></span></button>
        <button onClick={onType}><i className="art"><em>3 × 10</em><Icon name="pen" /></i><span><b>{w('Type it in')}</b><small>{w('For any exercise, also one without a picture.')}</small></span></button>
      </div>
      {replaces && <p className="small">{w('Picked exercises are added to yours. A photo or typing replaces yours when you start.')}</p>}
      <p className="small">{w('Your sheet is sent to Sarvam for reading. Sarvam may retain uploaded documents and results under its data policy, so use the sample or manual entry if you do not want to upload a real sheet.')}</p>
      <div className="row"><button className="link" disabled={!checked} onClick={onSample}>{w('See it read a sample sheet')}</button></div>
    </main>
  )
}
