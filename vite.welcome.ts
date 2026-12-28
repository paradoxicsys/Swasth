import { defineConfig } from 'vite'

// The page that introduces the app. It is built on its own, so that neither page loads the other's code or styles.
export default defineConfig({
  publicDir: false,
  build: { emptyOutDir: false, assetsDir: 'welcome', rolldownOptions: { input: 'welcome.html' } },
})
