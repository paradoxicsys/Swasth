import type { Far } from '../src/shared/tongues.ts'

const SCRIPT: Record<Far, RegExp> = {
  'kn-IN': /[\u0c80-\u0cff]/, 'ta-IN': /[\u0b80-\u0bff]/, 'te-IN': /[\u0c00-\u0c7f]/, 'bn-IN': /[\u0980-\u09ff]/, 'mr-IN': /[\u0900-\u097f]/,
  'gu-IN': /[\u0a80-\u0aff]/, 'ml-IN': /[\u0d00-\u0d7f]/, 'pa-IN': /[\u0a00-\u0a7f]/, 'od-IN': /[\u0b00-\u0b7f]/,
}
const ANY = /[\u0900-\u0963\u0966-\u0d7f]/
const slots = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join()
const digits = (s: string) => (s.match(/\d+/g) ?? []).sort().join()
/** Why this translation cannot be used, or null. It finds broken text, not a wrong meaning. */
export function wrong(en: string, text: string, lang: Far): string | null {
  const t = text.trim(), bare = t.replace(/\{\w+\}/g, '')
  if (!t) return 'empty'
  if (slots(en) !== slots(t)) return 'a slot is lost'
  if (digits(en) !== digits(t)) return 'a number changed'
  if (/[A-Za-z]{2,}/.test(bare.replace(/Sarvam|Swasth|PDF|JPG|PNG|MB/g, ''))) return 'English left'
  if (!SCRIPT[lang].test(bare) && /[a-z]{2}/i.test(en.replace(/\{\w+\}/g, ''))) return 'not in its own script'
  if ([...bare].some((ch) => ANY.test(ch) && !SCRIPT[lang].test(ch))) return 'another script mixed in'
  if (t.length > Math.max(24, en.length * 2.4)) return 'too long'
  return null
}
