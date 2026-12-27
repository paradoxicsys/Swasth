import { useEffect, useRef, useState } from 'react'
import { Icon } from './Icon.tsx'

export interface MirrorWords { ask: string; stays: string; later: string; on: string; off: string; starting: string; failed: string; grow: string; shrink: string }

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
 * The user's own camera, like the small picture in a video call. Nothing reads, keeps or sends it.
 * While `offer` is on it first takes a full place on the screen to ask. After a no it is gone.
 */
export function Mirror({ words, lang, large, offer, onAnswer, onSwap, onChange }: { words: MirrorWords; lang: string; large: boolean; offer: boolean; onAnswer: (on: boolean) => void; onSwap?: () => void; onChange: () => void }) {
  const [state, setState] = useState<'off' | 'starting' | 'on' | 'failed'>('off')
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const gone = useRef(false)

  const stop = () => {
    stream.current?.getTracks().forEach((t) => { t.onended = null; t.stop() })
    stream.current = null
  }
  useEffect(() => { gone.current = false; return () => { gone.current = true; stop() } }, [])
  // A refusal is said once, long enough to read, and then the place is given back to the guide.
  useEffect(() => {
    if (state !== 'failed') return
    const id = setTimeout(() => { setState('off'); onAnswer(false) }, 4000)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  async function open() {
    if (state !== 'off') return
    setState('starting')
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, frameRate: { ideal: 24 } }, audio: false })
      stream.current = s
      if (gone.current) return stop()
      s.getVideoTracks()[0]!.onended = () => { stop(); setState('failed') }
      video.current!.srcObject = s
      // Some phones leave the picture still until asked twice; the button stays usable either way.
      await video.current!.play().catch(() => {})
      setState('on')
      onAnswer(true)
    } catch {
      stop()
      if (!gone.current) setState('failed')
    }
    onChange()
  }

  if (state === 'off' && !offer) return null
  const on = state === 'on'
  return (
    <div className={`mirror ${state} ${on ? '' : 'invite'} ${large && on ? 'large' : ''}`} lang={lang}>
      <video ref={video} muted playsInline />
      {on
        ? <Controls words={words} large={large} onSwap={onSwap} onClose={() => { stop(); setState('off'); onAnswer(false); onChange() }} />
        : (
          <div className="ask">
            <Icon name="camera" />
            <div role="status"><b>{state === 'off' ? words.ask : words[state]}</b>{state === 'off' && <p>{words.stays}</p>}</div>
            {state === 'off' && <div className="answers"><button className="primary" onClick={() => void open()}>{words.on}</button><button onClick={() => onAnswer(false)}>{words.later}</button></div>}
          </div>
        )}
    </div>
  )
}
