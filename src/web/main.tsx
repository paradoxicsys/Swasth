import '@fontsource-variable/geist/wght.css'
import '@fontsource-variable/noto-sans-devanagari/wght.css'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import './style.css'

createRoot(document.getElementById('root')!).render(<App />)
