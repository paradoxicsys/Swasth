import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { defineConfig } from 'vite'

/** Leaves a smaller copy beside every script, style and 3D person of both pages. The server sends that copy to browsers that accept it. */
const smaller = { name: 'smaller', closeBundle() {
  for (const f of readdirSync('dist', { recursive: true, encoding: 'utf8' })) if (/\.(js|css|glb)$/.test(f)) writeFileSync(`dist/${f}.gz`, gzipSync(readFileSync(`dist/${f}`)))
} }

// The page that introduces the app. It is built on its own, so that neither page loads the other's code or styles.
export default defineConfig({
  publicDir: false,
  plugins: [smaller],
  build: { emptyOutDir: false, assetsDir: 'landing-assets', rolldownOptions: { input: 'index.html' } },
})
