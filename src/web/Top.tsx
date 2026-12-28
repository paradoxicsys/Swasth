import type { CSSProperties, ReactNode } from 'react'
import { flatKolam, RINGS } from '../landing/kolam.ts'

/** The mat's pattern, drawn as far as `done` says. */
const PATTERN = { __html: flatKolam(RINGS.slice(0, 4)).replaceAll('<path ', '<path pathLength="1" ') }

/** The terracotta top of a page. `plain` leaves the colour and the pattern out, as after a pain report. */
export function Top({ done = 1, plain = false, children }: { done?: number; plain?: boolean; children: ReactNode }) {
  return (
    <header className={plain ? '' : 'finish'} style={{ '--done': done } as CSSProperties}>
      {!plain && <div className="pattern noprint" aria-hidden="true" dangerouslySetInnerHTML={PATTERN} />}
      {children}
    </header>
  )
}
