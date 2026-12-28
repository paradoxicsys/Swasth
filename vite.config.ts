import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // The app lives at /app. The page at / introduces it and is built by vite.landing.ts.
  build: { rolldownOptions: { input: 'app.html' } },
  server: { proxy: { '/api': { target: 'http://localhost:8080', ws: true } } },
})
