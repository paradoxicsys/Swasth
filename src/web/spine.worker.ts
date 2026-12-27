import * as ort from 'onnxruntime-web/wasm'

// Runs SpinePose away from the screen, so that the voice and the buttons never wait for it.
// It needs one person cut out of the picture. MediaPipe has already found them.

const W = 192, H = 256
const MEAN = [123.675, 116.28, 103.53], STD = [58.395, 57.12, 57.375]

export interface Ask { picture: ImageBitmap; box: { x: number; y: number; w: number; h: number }; /** Turns that put the head up: 1 is a quarter clockwise. */ turn: -1 | 0 | 1 }
/** 37 points as x, y (shares of the picture) and how sure the model is. null: it failed on this picture. */
export type Told = { ready: boolean } | { points: Float32Array | null }

ort.env.wasm.numThreads = 1 // more would need headers that block other things
ort.env.wasm.wasmPaths = { wasm: new URL('/onnx/ort-wasm-simd-threaded.wasm', self.location.origin).href }
const tell = (m: Told) => (self as unknown as Worker).postMessage(m)
const canvas = new OffscreenCanvas(W, H)
const pen = canvas.getContext('2d', { willReadFrequently: true })!
const session = ort.InferenceSession.create('/models/spinepose_small.onnx', { executionProviders: ['wasm'] })

async function find({ picture, box, turn }: Ask): Promise<Float32Array> {
  // A quarter turn swaps the sides of the box. A little air around the person, as the model was trained with.
  let w = (turn ? box.h : box.w) * 1.25, h = (turn ? box.w : box.h) * 1.25
  if (w > (h * W) / H) h = (w * H) / W; else w = (h * W) / H
  const k = W / w, a = (turn * Math.PI) / 2, cos = Math.round(Math.cos(a)), sin = Math.round(Math.sin(a))
  pen.setTransform(1, 0, 0, 1, 0, 0)
  pen.fillRect(0, 0, W, H)
  pen.setTransform(k * cos, k * sin, -k * sin, k * cos, W / 2 - k * (cos * box.x - sin * box.y), H / 2 - k * (sin * box.x + cos * box.y))
  pen.drawImage(picture, 0, 0)
  const { data } = pen.getImageData(0, 0, W, H)
  const input = new Float32Array(3 * W * H)
  for (let i = 0; i < W * H; i++) for (let c = 0; c < 3; c++) input[c * W * H + i] = (data[i * 4 + c]! - MEAN[c]!) / STD[c]!
  const s = await session
  const out = await s.run({ [s.inputNames[0]!]: new ort.Tensor('float32', input, [1, 3, H, W]) })
  const [xs, ys] = s.outputNames.map((n) => out[n]!) as [ort.Tensor, ort.Tensor]
  const count = xs.dims[1]!, points = new Float32Array(count * 3)
  for (let j = 0; j < count; j++) {
    const px = peak(xs.data as Float32Array, j, xs.dims[2]!), py = peak(ys.data as Float32Array, j, ys.dims[2]!)
    const x = (px.at / 2 - W / 2) / k, y = (py.at / 2 - H / 2) / k
    points.set([(box.x + cos * x + sin * y) / picture.width, (box.y - sin * x + cos * y) / picture.height, (px.sure + py.sure) / 2], j * 3)
  }
  return points
}

/** The highest place in one row, made finer by its neighbours. */
function peak(all: Float32Array, row: number, size: number) {
  const from = row * size
  let best = 0
  for (let i = 1; i < size; i++) if (all[from + i]! > all[from + best]!) best = i
  let sum = 0, at = 0
  for (let i = Math.max(0, best - 3); i <= Math.min(size - 1, best + 3); i++) { const v = Math.max(0, all[from + i]!); sum += v; at += v * i }
  return { at: sum ? at / sum : best, sure: all[from + best]! }
}

session.then(() => tell({ ready: true }), () => tell({ ready: false }))
self.onmessage = (ev: MessageEvent<Ask>) => {
  find(ev.data).then((points) => tell({ points }), () => tell({ points: null })).finally(() => ev.data.picture.close())
}
