import { useEffect, useRef, useState } from 'react'
import type { Camera } from './camera.ts'
import type { MirrorWords } from './Mirror.tsx'

/** The mirror while the camera is also counting. Shows the whole picture, so the user can see if they fit in it. */
export function Watch({ view, ready, tag, words, lang, onClose }: { view: Camera; ready: boolean; tag: string | null; words: MirrorWords; lang: string; onClose: () => void }) {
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
  return (
    <button className={`mirror watch ${ready ? 'on' : ''}`} style={{ aspectRatio: shape }} lang={lang} aria-label={words.off} onClick={onClose}>
      <span className="view" ref={box} />
      {(!ready || tag) && <span className="tag">{ready ? tag : words.starting}</span>}
    </button>
  )
}
