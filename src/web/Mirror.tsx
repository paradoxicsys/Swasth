import { Icon } from './Icon.tsx'

export interface MirrorWords { on: string; off: string; starting: string; failed: string; grow: string; shrink: string }

/** A tap on the small picture makes it the large one. Closing the camera has its own button. */
export function Controls({ words, large, onSwap, onClose }: { words: MirrorWords; large: boolean; onSwap?: () => void; onClose: () => void }) {
  return (
    <>
      {onSwap && !large && <button className="swap" aria-label={words.grow} onClick={onSwap} />}
      <button className="shut" aria-label={words.off} onClick={onClose}><Icon name="close" /></button>
    </>
  )
}

/** Before the camera is on. The tap is what lets the browser open it. */
export function OpenCamera({ words, lang, failed, onOpen }: { words: MirrorWords; lang: string; failed: boolean; onOpen: () => void }) {
  return <div className={`mirror ${failed ? 'failed' : 'off'}`} lang={lang}><button className="open" onClick={onOpen}>{failed ? words.failed : words.on}</button></div>
}
