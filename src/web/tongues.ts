import { isFar, learnTongue, tongueOf, type Tongue } from '../shared/tongues.ts'
import type { Lang } from '../shared/types.ts'

const files = import.meta.glob<Tongue>('../shared/tongues/*.json', { import: 'default' })
const WAIT_MS = 6000
/** Fetches the words of a language, once. If they do not come in time the app goes on, in English where it must. */
export async function loadTongue(lang: Lang): Promise<void> {
  const get = files[`../shared/tongues/${lang}.json`]
  if (!isFar(lang) || tongueOf(lang) || !get) return
  const came = get().then((t) => learnTongue(lang, t)).catch(() => {})
  await Promise.race([came, new Promise((r) => setTimeout(r, WAIT_MS))])
}
