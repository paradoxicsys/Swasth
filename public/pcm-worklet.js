// Microphone audio to 16 kHz mono 16-bit PCM, in 100 ms frames.
class Pcm extends AudioWorkletProcessor {
  constructor() {
    super()
    this.step = sampleRate / 16000
    this.sum = 0; this.count = 0; this.pos = 0
    this.out = new Int16Array(1600); this.n = 0
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0]
    if (!ch) return true
    for (let i = 0; i < ch.length; i++) {
      this.sum += ch[i]; this.count++; this.pos++
      if (this.pos >= this.step) {
        this.pos -= this.step
        const v = Math.max(-1, Math.min(1, this.sum / this.count))
        this.out[this.n++] = v < 0 ? v * 32768 : v * 32767
        this.sum = 0; this.count = 0
        if (this.n === 1600) {
          const full = this.out
          this.out = new Int16Array(1600); this.n = 0
          this.port.postMessage(full.buffer, [full.buffer])
        }
      }
    }
    return true
  }
}
registerProcessor('pcm', Pcm)
