import { readFileSync } from 'node:fs'
import { FAR, learnTongue, type Tongue } from '../shared/tongues.ts'

/** The server must know every line we wrote, because only those may be kept as sound. */
export function learnAll() {
  for (const lang of FAR) learnTongue(lang, JSON.parse(readFileSync(new URL(`../shared/tongues/${lang}.json`, import.meta.url), 'utf8')) as Tongue)
}
