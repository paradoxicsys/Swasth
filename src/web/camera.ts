import type { NormalizedLandmark, PoseLandmarker } from '@mediapipe/tasks-vision'
import { withSpine, type Point, type Spined } from '../shared/form.ts'
import { loadSpine, type Spine } from './spine.ts'

// Pictures are read on this phone and thrown away. Nothing here sends or saves one.

const VIDEO = { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24 } }
const EVERY_MS = 75
const BONES: [number, number][] = [[11, 13], [13, 15], [12, 14], [14, 16], [11, 12], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 29], [29, 31], [27, 31], [28, 30], [30, 32], [28, 32]]

let model: Promise<PoseLandmarker> | null = null
/** About 20 MB the first time, so it is fetched only when someone turns the camera on. Kept for the next session. */
export function loadPose(): Promise<PoseLandmarker> {
  model ??= (async () => {
    const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision')
    const files = await FilesetResolver.forVisionTasks('/mediapipe')
    const make = async (delegate: 'GPU' | 'CPU') => {
      const pose = await PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: '/models/pose_landmarker_lite.task', delegate }, runningMode: 'VIDEO', numPoses: 1 })
      // The first picture is slow. Spend that time here and not in the middle of an exercise.
      const blank = Object.assign(document.createElement('canvas'), { width: 64, height: 64 })
      blank.getContext('2d')!.fillRect(0, 0, 64, 64)
      pose.detectForVideo(blank, performance.now())
      return pose
    }
    return make('GPU').catch(() => make('CPU'))
  })()
  model.catch(() => { model = null })
  return model
}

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
  private spined: Spined | null = null
  private spine: Spine | null = null
  private back: Point[] = []

  /** Some exercises need points along the back too. False when that model could not be loaded. */
  async addSpine(how: Spined | null): Promise<boolean> {
    this.spined = how
    this.back = []
    if (!how) return true
    try { this.spine = await loadSpine(); return true } catch { return false }
  }

  constructor(private onPoints: (p: Point[] | null, aspect: number, at: number, took: number) => void, private onStatus: (s: CameraStatus) => void) {}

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
      const pose = await loadPose()
      if (this.stopped) return
      this.onStatus('on')
      this.loop(pose)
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

  private loop(pose: PoseLandmarker) {
    if (this.stopped) return
    const from = performance.now()
    const { video } = this
    if (this.looking && video.readyState >= 2 && video.videoWidth && video.currentTime !== this.lastTime) {
      this.lastTime = video.currentTime
      try {
        const points = pose.detectForVideo(video, from).landmarks[0] ?? null
        this.failures = 0
        this.draw(points)
        if (!this.spined || !points) this.onPoints(points, video.videoWidth / video.videoHeight, from, performance.now() - from)
        else if (this.spine && !this.spine.busy && !this.asking) void this.addBack(points, this.spined, this.spine, from)
      } catch {
        if (++this.failures > 10) { this.stop(); return this.onStatus('lost') }
      }
    }
    // Always leave at least half the time free for the voice and the buttons.
    const took = performance.now() - from
    this.timer = setTimeout(() => this.loop(pose), Math.max(EVERY_MS - took, took, 15))
  }

  private asking = false
  /** The second model is slower. It takes the newest picture whenever it is free, and both sets of points go on together. */
  private async addBack(points: Point[], how: Spined, spine: Spine, from: number) {
    this.asking = true
    try {
      const { videoWidth: w, videoHeight: h } = this.video
      const xs = points.map((p) => p.x * w), ys = points.map((p) => p.y * h)
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
      const picture = await createImageBitmap(this.video)
      // Somebody lying down fills more of the model's upright picture when their head is turned up.
      const turn = how === 'lying' ? (points[0]!.x < (points[23]!.x + points[24]!.x) / 2 ? 1 : -1) : 0
      const found = await spine.find({ picture, box: { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 }, turn })
      if (this.stopped || !this.looking || this.spined !== how || !found) return
      const all = withSpine(points, found)
      this.back = how === 'kneeling' ? all.slice(33, 36) : []
      this.onPoints(all, w / h, from, performance.now() - from)
    } catch { /* the next picture will do */ } finally { this.asking = false }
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
    this.back.forEach((p, i) => (i ? g.lineTo : g.moveTo).call(g, p.x * c.width, p.y * c.height))
    g.stroke()
  }

  stop() {
    this.stopped = true
    clearTimeout(this.timer)
    this.stream?.getTracks().forEach((t) => t.stop())
    this.video.srcObject = null
    this.draw(null)
  }
}
