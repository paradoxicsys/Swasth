// Puts the pose tracker's runtime where our own server can serve it, so no other site is contacted.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { constants, gzipSync } from 'node:zlib'

const from = 'node_modules/@mediapipe/tasks-vision/'
mkdirSync('public/mediapipe', { recursive: true })
for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
  copyFileSync(`${from}wasm/${f}`, `public/mediapipe/${f}`)
  writeFileSync(`public/mediapipe/${f}.gz`, gzipSync(readFileSync(`${from}wasm/${f}`), { level: constants.Z_BEST_COMPRESSION }))
}
// The runtime of the second model, for the few exercises that need points along the back.
mkdirSync('public/onnx', { recursive: true })
const ort = 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm'
copyFileSync(ort, 'public/onnx/ort-wasm-simd-threaded.wasm')
writeFileSync('public/onnx/ort-wasm-simd-threaded.wasm.gz', gzipSync(readFileSync(ort), { level: constants.Z_BEST_COMPRESSION }))
copyFileSync(`${from}LICENSE`, 'public/mediapipe/LICENSE.txt')
