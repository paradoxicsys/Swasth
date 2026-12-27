import type { Ask, Told } from './spine.worker.ts'

/** SpinePose, in its own thread. About 16 MB the first time, so it is fetched only for the exercises that need it. */
export class Spine {
  private answer: ((p: Float32Array | null) => void) | null = null
  private constructor(private worker: Worker) {
    worker.onmessage = ({ data }: MessageEvent<Told>) => { if ('points' in data) { this.answer?.(data.points); this.answer = null } }
  }
  static open(): Promise<Spine> {
    return new Promise((res, rej) => {
      const worker = new Worker(new URL('./spine.worker.ts', import.meta.url), { type: 'module' })
      const fail = () => { worker.terminate(); rej(new Error('spine')) }
      worker.onerror = fail
      worker.onmessage = ({ data }: MessageEvent<Told>) => { if ('ready' in data) { if (data.ready) res(new Spine(worker)); else fail() } }
    })
  }
  get busy() { return this.answer !== null }
  find(ask: Ask): Promise<Float32Array | null> {
    return new Promise((res) => { this.answer = res; this.worker.postMessage(ask, [ask.picture]) })
  }
}

let model: Promise<Spine> | null = null
/** Kept for the next session, like the first model. */
export function loadSpine(): Promise<Spine> {
  model ??= Spine.open()
  model.catch(() => { model = null })
  return model
}
