import type { Seen, View } from '../shared/form.ts'
import { Icon } from './Icon.tsx'
import type { Info } from './stage.ts'

/** Where the phone and the person go, drawn from the side or from above the floor. The phone is always on the left. */
const DRAWING: Record<View, { body: string; head: [number, number]; phone: [number, number]; far: boolean }> = {
  // Seen from the side of the phone's line of sight: the person stands across it.
  side: { body: 'M150 38v30M150 68l-6 34M150 68l7 34M150 46l16 10', head: [150, 26], phone: [22, 58], far: true },
  front: { body: 'M150 38v30M150 68l-9 34M150 68l9 34M150 44l-15 14M150 44l15 14', head: [150, 26], phone: [22, 58], far: true },
  head: { body: 'M122 48v36M122 84h-26v20M122 56l-14 12M140 50v54M140 84h-18', head: [122, 34], phone: [34, 34], far: false },
  floor: { body: 'M98 92h46M144 92l16-20 14 20M98 92l16 6', head: [86, 90], phone: [20, 80], far: true },
}

/** How to place the phone before an exercise that the camera follows. The live picture above it answers at once. */
export function Place({ view, check, info, lang, wordsLang }: { view: View; check: Seen['view'] | null; info: Info; lang: string; wordsLang: string }) {
  const d = DRAWING[view], [x, y] = d.phone
  return (
    <div className="place">
      <svg viewBox="0 0 200 112" aria-hidden="true">
        <path className="ground" d="M6 104h188" />
        <path className="sight" d={`M${x + 14} ${y + 11}L${d.head[0] - 12} ${view === 'floor' ? 70 : 14}M${x + 14} ${y + 11}L${view === 'floor' ? 90 : d.head[0] - 12} ${view === 'head' ? 84 : 102}`} />
        <rect className="phone" x={x} y={y} width="13" height="23" rx="3" />
        <path className="ground" d={`M${x + 6} ${y + 23}V104`} />
        <path className={`person ${view}`} d={d.body} />
        <circle className="person" cx={d.head[0]} cy={d.head[1]} r="9" />
        {d.far && <path className="gap" d={`M${x + 20} 109H${d.head[0] - 14}`} />}
      </svg>
      <h2 lang={wordsLang}>{info.place.title}</h2>
      <p className={`state ${check === 'ok' ? 'good' : ''}`} role="status" lang={lang}>{check === 'ok' ? <><Icon name="check" />{info.place.good}</> : check ? info.check[check] : info.camera.starting}</p>
      <ul lang={wordsLang}><li>{info.watch[view]}</li><li>{info.place.steady}</li><li>{info.place.light}</li></ul>
    </div>
  )
}
