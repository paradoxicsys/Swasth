import { useEffect, useRef, useState } from 'react'
import type { Camera } from './camera.ts'
import { Controls, type MirrorWords } from './Mirror.tsx'

/** The mirror while the camera is also counting. Shows the whole picture, so the user can see if they fit in it. */
export function Watch({ view, ready, tag, words, lang, large, onSwap, onClose }: { view: Camera; ready: boolean; tag: string | null; words: MirrorWords; lang: string; large: boolean; onSwap?: () => void; onClose: () => void }) {
  const box = useRef<HTMLSpanElement>(null)
  const [shape, setShape] = useState(4 / 3)
  useEffect(() => {
    const { video, canvas } = view
    box.current?.replaceChildren(video, canvas)
    void video.play().catch(() => {})
    const measure = () => { if (video.videoWidth) setShape(video.videoWidth / video.videoHeight) }
    measure()
    video.addEventListener('resize', measure)
    return () => video.removeEventListener('resize', measure)
  }, [view])
  // Large, it fills the screen. The picture itself is never cut, so a few soft pixels of it fill what is left over.
  const fill = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!large) return
    const paint = () => { const c = fill.current; if (c && view.video.readyState >= 2) c.getContext('2d')!.drawImage(view.video, 0, 0, c.width, c.height) }
    paint()
    const id = setInterval(paint, 200)
    return () => clearInterval(id)
  }, [large, view])
  return (
    <div className={`mirror watch ${ready ? 'on' : ''} ${large ? 'large' : ''} ${shape < 1 ? 'tall' : ''}`} style={large ? undefined : { aspectRatio: shape }} lang={lang}>
      {large && <canvas className="fill" ref={fill} width={12} height={16} aria-hidden="true" />}
      <span className="view" ref={box} />
      {(!ready || tag) && <span className="tag">{ready ? tag : words.starting}</span>}
      <Controls words={words} large={large} onSwap={onSwap} onClose={onClose} />
    </div>
  )
}
