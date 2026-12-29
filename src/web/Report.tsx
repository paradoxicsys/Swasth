import { useEffect, useRef, useState } from 'react'
import type { Lang } from '../shared/types.ts'
import { pictureAsPdf } from './pdf.ts'
import { planPicture, type PlanCard } from './plancard.ts'
import { words } from './words.ts'

/** The report as a picture to look at first. It leaves the phone only when the user shares it. */
export function Report({ card, name, alt, lang, onClose }: { card: PlanCard; name: string; alt: string; lang: Lang; onClose: () => void }) {
  const [files, setFiles] = useState<{ png: File; pdf: File; url: string } | null>(null)
  const [bad, setBad] = useState<string | null>(null)
  const box = useRef<HTMLDialogElement>(null), first = useRef(card), w = words(lang)
  useEffect(() => {
    let gone = false, url = ''
    box.current?.showModal()
    void (async () => {
      // Both are ready before the tap, because a phone opens its share menu only straight after one.
      const png = await planPicture(first.current), pdf = await pictureAsPdf(png)
      if (gone) return
      url = URL.createObjectURL(png)
      setFiles({ png: new File([png], `${name}.png`, { type: 'image/png' }), pdf: new File([pdf], `${name}.pdf`, { type: 'application/pdf' }), url })
    })().catch(() => { if (!gone) setBad('The picture could not be made. Print it or download it instead.') })
    return () => { gone = true; if (url) URL.revokeObjectURL(url) }
  }, [name])
  // On a computer people look for a file. A phone has its share menu, with WhatsApp and the printer in it.
  const menu = !!files && matchMedia('(pointer: coarse)').matches && 'canShare' in navigator && navigator.canShare({ files: [files.pdf] })
  const send = async (file: File) => {
    setBad(null)
    if (menu) {
      // Closing the share menu is not a failure.
      try { return await navigator.share({ files: [file] }) } catch (e) { if ((e as Error).name === 'AbortError') return; return setBad('That did not work. Please try again.') }
    }
    const url = URL.createObjectURL(file)
    Object.assign(document.createElement('a'), { href: url, download: file.name }).click()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
  return (
    <dialog ref={box} className="show shot noprint" aria-label={w('Summary for your physio')} onClose={onClose}>
      <div>
        <h2>{w('Summary for your physio')}</h2>
        <p className="small">{w('It is made on this phone. Nothing is sent until you share it.')}</p>
        {files && <img src={files.url} alt={alt} />}
        {bad && <p className="notice bad" role="alert">{w(bad)}</p>}
        <div className="yesno">
          <button className="primary" disabled={!files} onClick={() => void send(files!.pdf)}>{w(menu ? 'Share as PDF' : 'Save as PDF')}</button>
          <button disabled={!files} onClick={() => void send(files!.png)}>{w(menu ? 'Share as a picture' : 'Save picture')}</button>
        </div>
        <button className="link" onClick={() => box.current?.close()}>{w('Close')}</button>
      </div>
    </dialog>
  )
}
