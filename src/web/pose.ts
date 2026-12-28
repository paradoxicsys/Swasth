import type { NormalizedLandmark, PoseLandmarker } from '@mediapipe/tasks-vision'
import type { World } from '../shared/turn.ts'

// What finds the body points, the same in the worker and on the main thread.

/** The graphics chip or the processor. */
export type By = 'GPU' | 'CPU'
export const other = (by: By): By => (by === 'GPU' ? 'CPU' : 'GPU')
export interface Found { points: NormalizedLandmark[] | null; world: World[] | null }
export type Picture = ImageBitmap | HTMLVideoElement
type Library = typeof import('@mediapipe/tasks-vision')
type Files = Parameters<Library['PoseLandmarker']['createFromOptions']>[0]

/**
 * MediaPipe reports how often and how fast it runs to Google. Never the picture or the points, but nobody here was
 * asked, so nothing may leave: from now on this page only talks to the server it came from.
 */
export function stayHome() {
  const real = globalThis.fetch
  globalThis.fetch = (to, how) => {
    const { origin } = new URL(to instanceof Request ? to.url : to, location.origin)
    return origin === location.origin || origin === 'null' ? real(to, how) : Promise.reject(new TypeError('Not our server'))
  }
}

/** What to try first on a phone that was never timed. Some only imitate a graphics chip, and that is very slow. */
export function guess(): By {
  try {
    const canvas = typeof OffscreenCanvas === 'undefined' ? document.createElement('canvas') : new OffscreenCanvas(1, 1)
    const gl = canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: true }) as WebGL2RenderingContext | null
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return gl ? 'GPU' : 'CPU'
  } catch { return 'CPU' }
}

/** So many failures in a row, and the graphics chip is given up for the processor. */
const GPU_FAILURES = 3

export class Finder {
  private failures = 0
  private lost = false
  private stamp = 0
  private constructor(private make: (by: By, lost: () => void) => Promise<PoseLandmarker>, private pose: PoseLandmarker | null, public by: By) {}

  /** Tries `first`, and the other one if that does not work here. */
  static async open(library: Library, files: () => Promise<Files> | Files, first: By): Promise<Finder> {
    const make = async (by: By, lost: () => void) => {
      const canvas = typeof OffscreenCanvas === 'undefined' ? undefined : new OffscreenCanvas(1, 1)
      canvas?.addEventListener('webglcontextlost', lost)
      const pose = await library.PoseLandmarker.createFromOptions(await files(), { baseOptions: { modelAssetPath: '/models/pose_landmarker_lite.task', delegate: by }, runningMode: 'VIDEO', numPoses: 1, ...(canvas && { canvas }) })
      // The first picture is slow. Spend that time here and not in the middle of an exercise.
      const blank = typeof document === 'undefined' ? new OffscreenCanvas(64, 64) : Object.assign(document.createElement('canvas'), { width: 64, height: 64 })
      ;(blank.getContext('2d') as CanvasRenderingContext2D).fillRect(0, 0, 64, 64)
      try { pose.detectForVideo(blank, 1) } catch (e) { pose.close(); throw e }
      return pose
    }
    const finder = new Finder(make, null, first)
    await finder.use(first).catch(() => finder.use(other(first)))
    return finder
  }

  /** Only one model is ever in memory: cheap phones have little of it. */
  async use(by: By) {
    try { this.pose?.close() } catch { /* it was broken anyway */ }
    this.pose = null
    this.by = by
    this.failures = 0
    this.stamp = 1
    // The phone may take the graphics chip away at any time. Then nothing fails, but nobody is found any more.
    // Even the processor's way uses it a little, to read the picture.
    this.lost = false
    let mine: PoseLandmarker | null = null
    mine = await this.make(by, () => { if (mine && this.pose === mine) this.lost = true })
    this.pose = mine
  }

  /** Throws when it fails on this picture. */
  async find(picture: Picture, at: number): Promise<Found> {
    if (!this.pose || this.lost || (this.by === 'GPU' && this.failures >= GPU_FAILURES)) await this.use('CPU')
    // The model refuses a time that does not move on.
    this.stamp = Math.max(this.stamp + 1, at)
    try {
      const found = this.pose!.detectForVideo(picture, this.stamp)
      this.failures = 0
      return { points: found.landmarks[0] ?? null, world: found.worldLandmarks[0] ?? null }
    } catch (e) { this.failures++; throw e }
  }

  /** Usual time for one picture, after two that are not counted. null when somebody is waiting for a camera. */
  private async time(picture: ImageBitmap, hurry: () => boolean): Promise<number | null> {
    const all: number[] = []
    for (let i = 0; i < 7; i++) {
      await new Promise((r) => setTimeout(r)) // lets a message in
      if (hurry()) return null
      const from = performance.now()
      if (!(await this.find(picture, this.stamp + 75)).points) throw new Error('nobody in the picture')
      all.push(performance.now() - from)
    }
    return all.slice(2).sort((a, b) => a - b)[2]!
  }

  /**
   * Times both on one picture and stays with the faster. When somebody is waiting it stops where it is:
   * whichever is loaded works, and the timing is done another day. Then it answers null.
   */
  async compare(picture: ImageBitmap, hurry: () => boolean): Promise<Record<By, number | null> | null> {
    const ms: Record<By, number | null> = { GPU: null, CPU: null }
    const now = this.by
    ms[now] = await this.time(picture, hurry)
    if (hurry()) return null
    try {
      await this.use(other(now))
      ms[this.by] = await this.time(picture, hurry)
    } catch { /* It does not work here. */ }
    if (hurry() && this.pose) return null
    const best = faster(ms)
    if (best !== this.by || !this.pose) await this.use(best)
    return ms
  }
}

/** Within a tenth they are equal. Then the one that leaves the graphics chip to the moving figure on the screen. */
const EQUAL: By = 'CPU'
export function faster(ms: Record<By, number | null>): By {
  if (ms.GPU === null || ms.CPU === null) return ms.GPU === null ? 'CPU' : 'GPU'
  if (Math.abs(ms.GPU - ms.CPU) <= 0.1 * Math.max(ms.GPU, ms.CPU)) return EQUAL
  return ms.GPU < ms.CPU ? 'GPU' : 'CPU'
}
