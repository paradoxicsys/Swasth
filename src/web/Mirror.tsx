import { useEffect } from 'react'
import { Icon } from './Icon.tsx'

export interface MirrorWords { ask: string; stays: string; later: string; on: string; off: string; starting: string; failed: string; lost: string; grow: string; shrink: string }

/** A tap on the small picture makes it the large one. Closing the camera has its own button. */
export function Controls({ words, large, onSwap, onClose }: { words: MirrorWords; large: boolean; onSwap?: () => void; onClose: () => void }) {
  return (
    <>
      {onSwap && !large && <button className="swap" aria-label={words.grow} onClick={onSwap} />}
      <button className="shut" aria-label={words.off} onClick={onClose}><Icon name="close" /></button>
    </>
  )
}

/**
 * Asks for the camera before moving, in the place its picture will take. The tap is what lets the browser open it.
 * After a no it is gone. A failure is said once, long enough to read.
 */
export function AskCamera({ words, lang, failed, lost, onOpen, onNo }: { words: MirrorWords; lang: string; failed: boolean; lost: boolean; onOpen: () => void; onNo: () => void }) {
  useEffect(() => {
    if (!failed) return
    const id = setTimeout(onNo, 4000)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [failed])
  return (
    <div className={`mirror invite ${failed ? 'failed' : 'off'}`} lang={lang}>
      <div className="ask">
        <Icon name="camera" />
        <div role="status"><b>{lost ? words.lost : failed ? words.failed : words.ask}</b>{!failed && <p>{words.stays}</p>}</div>
        {!failed && <div className="answers"><button className="primary" onClick={onOpen}>{words.on}</button><button onClick={onNo}>{words.later}</button></div>}
      </div>
    </div>
  )
}
