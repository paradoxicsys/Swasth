import { useEffect, useRef } from 'react'

export interface Pulse { loud: number; speaking: boolean }
const ROOM = 250 // 16-bit level below which it is only room noise
const FULL = 3000

/** Shows that the app is listening, thinking or speaking, and swells with the user's own voice. */
export function Orb({ listening, thinking = false, pulse }: { listening: boolean; thinking?: boolean; pulse: () => Pulse }) {
  const el = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let k = 0
    const id = setInterval(() => {
      const { loud, speaking } = pulse()
      const goal = listening && !speaking ? Math.min(1, Math.max(0, (loud - ROOM) / FULL)) : 0
      k += (goal - k) * (goal > k ? 0.7 : 0.3)
      el.current?.style.setProperty('--loud', k.toFixed(2))
      if (el.current) el.current.dataset.speaking = String(speaking)
    }, 80)
    return () => clearInterval(id)
  }, [listening, pulse])
  return <span ref={el} className={`orb ${listening ? 'listening' : ''} ${thinking ? 'thinking' : ''}`} aria-hidden="true"><i /></span>
}
