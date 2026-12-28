/** Puts one picture on one PDF page of the same shape, so the report can be kept as a file without the print window. */
export function pdfOf(jpeg: Uint8Array, width: number, height: number): Blob {
  const text = new TextEncoder(), parts: Uint8Array[] = [], starts: number[] = []
  let at = 0
  const put = (x: string | Uint8Array) => { const b = typeof x === 'string' ? text.encode(x) : x; parts.push(b); at += b.length }
  const object = (n: number, ...body: (string | Uint8Array)[]) => { starts[n] = at; put(`${n} 0 obj\n`); body.forEach(put); put('\nendobj\n') }
  // As wide as A4, in points.
  const w = 595, h = Math.round((w * height) / width), draw = `q ${w} 0 0 ${h} 0 0 cm /P Do Q`
  put('%PDF-1.4\n')
  object(1, '<< /Type /Catalog /Pages 2 0 R >>')
  object(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>')
  object(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /P 4 0 R >> >> /Contents 5 0 R >>`)
  object(4, `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`, jpeg, '\nendstream')
  object(5, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`)
  const table = at
  put(`xref\n0 6\n0000000000 65535 f \n${starts.slice(1).map((s) => `${String(s).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`)
  return new Blob(parts as BlobPart[], { type: 'application/pdf' })
}

/** The picture as a PDF. It is made on this phone, like the picture. */
export async function pictureAsPdf(picture: Blob): Promise<Blob> {
  const image = await createImageBitmap(picture)
  const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height })
  const c = canvas.getContext('2d')!
  c.fillStyle = '#fff'
  c.fillRect(0, 0, canvas.width, canvas.height)
  c.drawImage(image, 0, 0)
  const jpeg = await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('picture'))), 'image/jpeg', 0.92))
  return pdfOf(new Uint8Array(await jpeg.arrayBuffer()), canvas.width, canvas.height)
}
