import '@fontsource-variable/noto-sans-devanagari/wght.css'
import '@fontsource/instrument-serif/400.css'
import '@fontsource/tiro-devanagari-hindi/400.css'

import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { Safety } from './Safety.tsx'
import './style.css'

createRoot(document.getElementById('root')!).render(<Safety><App /></Safety>)
