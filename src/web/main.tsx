import '@fontsource-variable/noto-sans-devanagari/wght.css'
import '@fontsource-variable/noto-sans-kannada/wght.css'
import '@fontsource-variable/noto-sans-tamil/wght.css'
import '@fontsource-variable/noto-sans-telugu/wght.css'
import '@fontsource-variable/noto-sans-bengali/wght.css'
import '@fontsource-variable/noto-sans-gujarati/wght.css'
import '@fontsource-variable/noto-sans-malayalam/wght.css'
import '@fontsource-variable/noto-sans-gurmukhi/wght.css'
import '@fontsource-variable/noto-sans-oriya/wght.css'
import '@fontsource/instrument-serif/400.css'
import '@fontsource/tiro-devanagari-hindi/400.css'

import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import type { Lang } from '../shared/types.ts'
import { loadPrefs } from './saved.ts'
import { loadTongue } from './tongues.ts'
import { Safety } from './Safety.tsx'
import './style.css'

// The saved language is fetched first, so the page does not open in English and then change.
await loadTongue((loadPrefs().lang ?? 'en-IN') as Lang)
createRoot(document.getElementById('root')!).render(<Safety><App /></Safety>)
