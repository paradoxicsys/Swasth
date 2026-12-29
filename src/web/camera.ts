import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import type { Point } from '../shared/form.ts'
import type { World } from '../shared/turn.ts'
import { loadPose, restPose, wakePose, withoutWorker, type Reader } from './pose.client.ts'

// Pictures are read on this phone and thrown away. Nothing here sends or saves one.

const VIDEO = { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24 } }
const EVERY_MS = 75
const BONES: [number, number][] = [[11, 13], [13, 15], [12, 14], [14, 16], [11, 12], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 29], [29, 31], [27, 31], [28, 30], [30, 32], [28, 32]]

// The page before a session starts loading it early.
export { loadPose }

export type CameraStatus = 'off' | 'starting' | 'on' | 'denied' | 'lost'

export class Camera {
  readonly video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, autoplay: true })
  readonly canvas = document.createElement('canvas')
  private stream: MediaStream | null = null
  private timer: ReturnType<typeof setTimeout> | undefined
  private stopped = false
  private looking = false
  private failures = 0
  private lastTime = -1
  /** Something needs attention now, so the lines over the body change colour. */
  fault = false
  constructor(private onPoints: (p: Point[] | null, aspect: number, at: number, took: number, world: World[] | null) => void, private onStatus: (s: CameraStatus) => void) {}

  /** One request for both: on some phones a second one silences the first. */
  static ask(audio: MediaTrackConstraints | false): Promise<MediaStream> {
    return navigator.mediaDevices.getUserMedia({ audio, video: VIDEO })
  }

  async start(asked: Promise<MediaStream>) {
    this.onStatus('starting')
    try {
      const all = await asked
      const tracks = all.getVideoTracks()
      if (this.stopped) return tracks.forEach((t) => t.stop())
      this.stream = new MediaStream(tracks)
      tracks[0]!.onended = () => { if (!this.stopped) this.onStatus('lost') }
      this.video.srcObject = this.stream
      await this.video.play()
      const reader = await wakePose()
      if (this.stopped) return
      this.onStatus('on')
      void this.loop(reader)
    } catch {
      if (this.stopped) return
      this.stop()
      this.onStatus('denied')
    }
  }

  /** Without `on` it is only a mirror: the picture is shown, and not read. It goes dark while the app is hidden. */
  look(on: boolean, visible: boolean) {
    this.looking = on && visible
    this.stream?.getVideoTracks().forEach((t) => { t.enabled = visible })
    if (!this.looking) this.draw(null)
  }

  /** Always the newest picture. While one is being read the others go by, and none is kept waiting. */
  private async loop(reader: Reader): Promise<void> {
    if (this.stopped) return
    let from = performance.now()
    const { video } = this
    if (this.looking && video.readyState >= 2 && video.videoWidth && video.currentTime !== this.lastTime) {
      this.lastTime = video.currentTime
      const aspect = video.videoWidth / video.videoHeight
      try {
        const { points, world } = await reader.read(video, from)
        this.failures = 0
        // The app may have been hidden or closed in the meantime.
        if (this.looking && !this.stopped) {
          this.draw(points)
          this.onPoints(points, aspect, from, performance.now() - from, world)
        }
      } catch {
        if (this.stopped) return
        if (reader.broken || ++this.failures > 10) {
          if (!reader.away) return this.lose()
          this.failures = 0
          try { reader = await withoutWorker(reader) } catch { return this.lose() }
          // That took long. There is nothing to rest from.
          from = performance.now()
        }
      }
      if (this.stopped) return
    }
    const took = performance.now() - from
    // On the main thread, leave at least half the time free for the voice and the buttons. A worker only needs a
    // short rest, so that the phone stays cool.
    this.timer = setTimeout(() => void this.loop(reader), Math.max(EVERY_MS - took, reader.away ? took / 4 : took, 15))
  }

  private lose() {
    if (this.stopped) return
    this.stop()
    this.onStatus('lost')
  }

  private draw(points: NormalizedLandmark[] | null) {
    const c = this.canvas
    if (c.width !== this.video.videoWidth) { c.width = this.video.videoWidth; c.height = this.video.videoHeight }
    const g = c.getContext('2d')!
    g.clearRect(0, 0, c.width, c.height)
    if (!points) return
    g.strokeStyle = this.fault ? '#ff7a2f' : '#fffffff0'
    g.lineWidth = Math.max(2, c.width / (this.fault ? 70 : 130))
    // A soft edge keeps the light line clear on a light wall.
    g.shadowColor = '#33142699'
    g.shadowBlur = c.width / 80
    g.lineCap = 'round'
    g.beginPath()
    for (const [a, b] of BONES) {
      const p = points[a]!, q = points[b]!
      if (p.visibility < 0.5 || q.visibility < 0.5) continue
      g.moveTo(p.x * c.width, p.y * c.height)
      g.lineTo(q.x * c.width, q.y * c.height)
    }
    g.stroke()
  }

  stop() {
    if (!this.stopped) restPose()
    this.stopped = true
    clearTimeout(this.timer)
    this.stream?.getTracks().forEach((t) => t.stop())
    this.video.srcObject = null
    this.draw(null)
  }
}
