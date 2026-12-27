import { useEffect, useRef, useState } from 'react'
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

/** The user's own camera, like the small picture in a video call. Nothing reads, keeps or sends it. */
export function Mirror({ words, lang, large, onSwap, onChange }: { words: MirrorWords; lang: string; large: boolean; onSwap?: () => void; onChange: () => void }) {
  const [state, setState] = useState<'off' | 'starting' | 'on' | 'failed'>('off')
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const gone = useRef(false)

  const stop = () => {
    stream.current?.getTracks().forEach((t) => { t.onended = null; t.stop() })
    stream.current = null
  }
  useEffect(() => { gone.current = false; return () => { gone.current = true; stop() } }, [])

  async function toggle() {
    if (state === 'starting') return
    if (state === 'on') { stop(); return setState('off') }
    setState('starting')
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 480 }, frameRate: { ideal: 24 } }, audio: false })
      stream.current = s
      if (gone.current) return stop()
      s.getVideoTracks()[0]!.onended = () => { stop(); setState('failed') }
      video.current!.srcObject = s
      // Some phones leave the picture still until asked twice; the button stays usable either way.
      await video.current!.play().catch(() => {})
      setState('on')
    } catch {
      stop()
      if (!gone.current) setState('failed')
    }
    onChange()
  }

  return (
    <div className={`mirror ${state} ${large && state === 'on' ? 'large' : ''}`} lang={lang}>
      <video ref={video} muted playsInline />
      {state === 'on' ? <Controls words={words} large={large} onSwap={onSwap} onClose={() => void toggle()} /> : <button className="open" onClick={() => void toggle()}><Icon name="camera" /><span>{state === 'off' ? words.on : words[state]}</span></button>}
    </div>
  )
}
