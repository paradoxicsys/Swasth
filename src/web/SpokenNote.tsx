import { useCallback, useEffect, useRef, useState } from 'react'
import type { Lang, SttMessage } from '../shared/types.ts'
import { Mic, type MicStatus } from './audio.ts'
import { Icon } from './Icon.tsx'
import { Orb } from './Orb.tsx'
import type { Words } from './words.ts'

const LONGEST_MS = 60_000

/** Turns what the user says into text they can read and correct. It is never sent on without them. */
export function SpokenNote({ lang, w, onText, onOpen }: { lang: Lang; w: Words; onText: (text: string) => void; onOpen?: () => void }) {
  const [status, setStatus] = useState<MicStatus>('off')
  const [partial, setPartial] = useState('')
  const mic = useRef<Mic | null>(null)
  const pending = useRef('')
  const loud = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const pulse = useCallback(() => ({ loud: loud.current, speaking: false }), [])

  const show = (text: string) => { pending.current = text; setPartial(text) }
  const keep = (text: string) => { show(''); if (text.trim()) onText(text.trim()) }
  const finish = () => {
    clearTimeout(timer.current)
    mic.current?.stop()
    mic.current = null
    // The last words may not have been settled yet, and losing them would be worse than a small slip.
    keep(pending.current)
    setStatus('off')
  }
  useEffect(() => () => { clearTimeout(timer.current); mic.current?.stop() }, [])

  const begin = () => {
    onOpen?.()
    const m = (mic.current = new Mic(lang, (s: SttMessage) => {
      if (mic.current !== m) return
      if (s.type === 'partial') show(s.text)
      if (s.type === 'final') keep(s.text)
    }, (s) => {
      if (mic.current !== m) return
      if (s !== 'denied' && s !== 'lost') return setStatus(s)
      finish()
      setStatus(s)
    }, (n) => { loud.current = n }))
    timer.current = setTimeout(finish, LONGEST_MS)
    void m.start()
  }

  const on = status === 'starting' || status === 'listening'
  return (
    <div className="spokennote noprint">
      {on && (
        <div className="hearing">
          <Orb listening={status === 'listening'} pulse={pulse} />
          <p role="status">{partial || w(status === 'listening' ? 'Listening. Tell your physio how it went.' : 'Connecting microphone')}</p>
        </div>
      )}
      <button type="button" className={on ? 'primary' : ''} onClick={on ? finish : begin}>{on ? w('I have finished') : <><Icon name="mic" />&nbsp;{w('Say your note')}</>}</button>
      {(status === 'denied' || status === 'lost') && <p className="notice bad" role="alert">{w('The microphone is not working. Type your note instead.')}</p>}
    </div>
  )
}
