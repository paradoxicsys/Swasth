import type { NormalizedLandmark, PoseLandmarker } from '@mediapipe/tasks-vision'
import type { Point } from '../shared/form.ts'
import type { World } from '../shared/turn.ts'

// Pictures are read on this phone and thrown away. Nothing here sends or saves one.

const VIDEO = { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24 } }
const EVERY_MS = 75
const BONES: [number, number][] = [[7, 0], [0, 8], [11, 13], [13, 15], [12, 14], [14, 16], [11, 12], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 29], [29, 31], [27, 31], [28, 30], [30, 32], [28, 32]]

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
        const found = pose.detectForVideo(video, from), points = found.landmarks[0] ?? null
        this.failures = 0
        this.draw(points)
        this.onPoints(points, video.videoWidth / video.videoHeight, from, performance.now() - from, found.worldLandmarks[0] ?? null)
      } catch {
        if (++this.failures > 10) { this.stop(); return this.onStatus('lost') }
      }
    }
    // Always leave at least half the time free for the voice and the buttons.
    const took = performance.now() - from
    this.timer = setTimeout(() => this.loop(pose), Math.max(EVERY_MS - took, took, 15))
  }

  private draw(points: NormalizedLandmark[] | null) {
    const c = this.canvas
    if (c.width !== this.video.videoWidth) { c.width = this.video.videoWidth; c.height = this.video.videoHeight }
    const g = c.getContext('2d')!
    g.clearRect(0, 0, c.width, c.height)
    if (!points) return
    g.strokeStyle = this.fault ? '#ff7a2f' : '#7ff0b2'
    g.lineWidth = Math.max(3, c.width / (this.fault ? 60 : 90))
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
    this.stopped = true
    clearTimeout(this.timer)
    this.stream?.getTracks().forEach((t) => t.stop())
    this.video.srcObject = null
    this.draw(null)
  }
}
