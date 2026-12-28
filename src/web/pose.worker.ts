import * as library from '@mediapipe/tasks-vision'
import { Finder, guess, stayHome, type By, type Found } from './pose.ts'

// Finds the body points away from the screen, so that the voice and the buttons never wait for it.
// A picture comes in, points go out. The picture is closed at once and never leaves the phone.

/** `was`: the choice remembered from an earlier day, and for which runtime and browser it was made. */
export type Ask = { start: { by: By; key: string } | null } | { picture: ImageBitmap; at: number } | { compare: true } | { hurry: true }
export type Told =
  | { alive: true }
  | { ready: { by: By; key: string } }
  | { found: Found; by: By }
  | { chosen: { by: By; key: string; ms: Record<By, number | null> } | null }
  | { failed: string }

stayHome()
const RUNTIME = '/mediapipe/vision_wasm_internal'
const tell = (m: Told) => (self as unknown as Worker).postMessage(m)
const scope = self as unknown as { ModuleFactory?: { wasmHash?: string } }

/**
 * MediaPipe loads its runtime with importScripts, which a module worker does not have. So the same file is
 * fetched and read as a module here. MediaPipe throws the factory away after each use: it is put back each time.
 */
async function runtime() {
  const answer = await fetch(`${RUNTIME}.js`)
  if (!answer.ok) throw new Error('runtime')
  const url = URL.createObjectURL(new Blob([await answer.text(), '\nexport default ModuleFactory'], { type: 'text/javascript' }))
  try { return (await import(/* @vite-ignore */ url)).default as { wasmHash?: string } } finally { URL.revokeObjectURL(url) }
}

/** Somebody of our own to time the two ways on, so that no picture of the user has to be kept. */
const SOMEBODY = '/moves/man-squat.webp'
let finder: Finder, key = '', chosen = false, hurry = false

async function answer(ask: Exclude<Ask, { hurry: true }>): Promise<Told> {
  if ('start' in ask) {
    const factory = await runtime()
    key = `${factory.wasmHash} ${navigator.userAgent}`
    const was = ask.start?.key === key ? ask.start.by : null
    finder = await Finder.open(library, () => { scope.ModuleFactory = factory; return { wasmLoaderPath: '', wasmBinaryPath: `${RUNTIME}.wasm` } }, was ?? guess())
    chosen = was === finder.by
    return { ready: { by: finder.by, key } }
  }
  if ('compare' in ask) {
    if (chosen || hurry) return { chosen: null }
    const picture = await createImageBitmap(await (await fetch(SOMEBODY)).blob())
    try {
      const ms = await finder.compare(picture, () => hurry)
      if (!ms) return { chosen: null }
      chosen = true
      return { chosen: { by: finder.by, key, ms } }
    } finally { picture.close() }
  }
  try { return { found: await finder.find(ask.picture, ask.at), by: finder.by } } finally { ask.picture.close() }
}

let before: Promise<unknown> = Promise.resolve()
self.onmessage = ({ data }: MessageEvent<Ask>) => {
  if ('hurry' in data) { hurry = true; return }
  if ('compare' in data) hurry = false
  before = before.then(async () => {
    // Downloads and new models take long. This says that the worker has not hung.
    const beat = setInterval(() => tell({ alive: true }), 1000)
    try { tell(await answer(data)) } catch (e) { tell({ failed: String(e) }) } finally { clearInterval(beat) }
  })
}
