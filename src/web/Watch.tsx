import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Camera } from './camera.ts'
import { Controls, type MirrorWords } from './Mirror.tsx'

/** The mirror while the camera is also counting. Shows the whole picture, so the user can see if they fit in it. */
export function Watch({ view, ready, tag, words, lang, large, whole, onSwap, onClose }: { whole: boolean; view: Camera; ready: boolean; tag: string | null; words: MirrorWords; lang: string; large: boolean; onSwap?: () => void; onClose: () => void }) {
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
  // Large, it runs from edge to edge and slides under the glass. At most a fifth is trimmed, and nothing of somebody lying
  // down. Where it cannot reach, its edge melts into a few soft pixels of itself, so there is never a line around it.
  const room = useRef({ x: 0, y: 0, w: 1, h: 1 })
  useLayoutEffect(() => {
    const el = box.current!, all = el.parentElement!
    if (!large) return
    const place = () => {
      const W = el.clientWidth, H = el.clientHeight
      if (!W || !H) return
      // From side to side, even if a little is lost above and below, most of it above, so the feet stay in view. With too little height for that, whole, with clean edges.
      const wide = W / shape, h = H < wide * .7 ? H : Math.max(wide, Math.min(H, wide * (whole ? 1 : 1.25))), w = h * shape
      const x = (W - w) / 2, y = h > H ? (H - h) * .7 : shape >= 1 ? (H - h) / 2 : 0
      // The lower edge always fades, because it ends under the glass.
      const set = { '--x': `${x}px`, '--y': `${y}px`, '--w': `${w}px`, '--h': `${h}px`, '--down': `linear-gradient(${y > 1 ? '#0000, #000 14%' : '#000'}, #000 ${H - y - h > 1 ? 80 : 92}%, #0000)` }
      for (const [k, v] of Object.entries(set)) el.style.setProperty(k, v)
      room.current = { x: x / all.clientWidth, y: y / all.clientHeight, w: w / all.clientWidth, h: h / all.clientHeight }
    }
    const seen = new ResizeObserver(place)
    seen.observe(el)
    place()
    return () => seen.disconnect()
  }, [large, shape, whole])
  const fill = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!large) return
    const paint = () => {
      const c = fill.current, v = view.video
      if (!c || v.readyState < 2) return
      const g = c.getContext('2d')!, r = room.current, W = c.width, H = c.height, end = (r.y + r.h) * H
      g.drawImage(v, 0, 0, W, H)
      // What lies below the picture carries on from its lowest rows.
      if (end < H) g.drawImage(v, 0, v.videoHeight * .9, v.videoWidth, v.videoHeight * .1, r.x * W, end - 1, r.w * W, H - end + 1)
      g.drawImage(v, r.x * W, r.y * H, r.w * W, r.h * H)
    }
    paint()
    const id = setInterval(paint, 200)
    return () => clearInterval(id)
  }, [large, view])
  return (
    <div className={`mirror watch ${ready ? 'on' : ''} ${large ? 'large' : ''} ${shape < 1 ? 'tall' : ''}`} style={large ? undefined : { aspectRatio: shape }} lang={lang}>
      {large && <canvas className="fill" ref={fill} width={18} height={32} aria-hidden="true" />}
      <span className="view" ref={box} />
      {(!ready || tag) && <span className="tag">{ready ? tag : words.starting}</span>}
      <Controls words={words} large={large} onSwap={onSwap} onClose={onClose} />
    </div>
  )
}
