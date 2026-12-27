import { heardWords, isSafetyIntent, matchKeyword, nearly } from './safety.ts'

// A sheet's warning is full of the very words that halt a session: "Stop if pain increases".
// When the app reads it aloud, its own voice must not halt anything, and the user's still must.

const LETTERS: [RegExp, string][] = [
  [/ph/g, 'f'], [/x/g, 'ks'], [/c(?=[eiy])/g, 's'], [/[sc]h/g, 's'], [/[kcgq]/g, 'k'], [/[szj]/g, 's'], [/[td]/g, 't'], [/[pb]/g, 'p'], [/[fvw]/g, 'f'], [/[nm]/g, 'n'],
]
// Every Indian script keeps the same order in Unicode, 128 apart, so one table serves them all.
const INDIC: [number, number, string][] = [
  [0x02, 0x02, 'n'], [0x15, 0x18, 'k'], [0x19, 0x19, 'n'], [0x1a, 0x1d, 's'], [0x1e, 0x1e, 'n'], [0x1f, 0x22, 't'], [0x23, 0x23, 'n'], [0x24, 0x27, 't'], [0x28, 0x29, 'n'],
  [0x2a, 0x2a, 'p'], [0x2b, 0x2b, 'f'], [0x2c, 0x2d, 'p'], [0x2e, 0x2e, 'n'], [0x30, 0x31, 'r'], [0x32, 0x34, 'l'], [0x35, 0x35, 'f'], [0x36, 0x38, 's'], [0x5c, 0x5d, 't'],
]

/** The consonants of a word, roughly. The speech service may write our "Dard badhe" as "दर्द बढ़े". */
export function sound(word: string): string {
  let out = ''
  // Two letters that sound as one: Malayalam writes "tt" with its r, and Tamil writes "f" with a mark before its p.
  for (const ch of word.normalize('NFC').replaceAll('റ്റ', 'ട്ട').replaceAll('ஃப', 'f')) {
    const c = ch.codePointAt(0)!
    const at = c >= 0x0900 && c < 0x0d80 ? (c - 0x0900) % 0x80 : null
    out += at === null ? ch : (INDIC.find(([from, to]) => at >= from && at <= to)?.[2] ?? '')
  }
  for (const [from, to] of LETTERS) out = out.replace(from, to)
  return out.replace(/[^kstpfnrl\d]/g, '').replace(/(.)\1+/g, '$1')
}

/**
 * `sure`: nobody but the app would say this much of the warning. Otherwise it may be a user who used the same words.
 * `led`: our own words came just before it.
 * `split`: a command made of one of our words and one that is not ours, such as "बंद करो" said over our "band karke".
 * `at`: how far through the prompt it got.
 * `scrap`: all that is left is a word, or two where our prompt began. Usually our own, misheard.
 */
export interface Echo { rest: string; sure: boolean; led: boolean; split: string | null; at: number; scrap: boolean }

/** Steps over a word that was misheard, added or lost, or back when the prompt repeats itself after going quiet. */
const STEPS: [number, number][] = [[1, 1], [1, 0], [0, 1], [2, 1], [1, 2], [2, 2], [0, 2], [0, -1], [0, -2], [0, -3], [0, -4]]

/**
 * Takes our own reading of `warning`, inside `prompt`, out of a transcript. Null: no sign of it.
 * `after`: where the last sentence left off. The speech service can cut the warning in two at a breath.
 */
export function withoutWarning(text: string, prompt: string, warning: string, after = -1): Echo | null {
  const heard = heardWords(text), ours = heardWords(prompt), warn = heardWords(warning)
  const from = ours.findIndex((_, i) => warn.every((w, k) => ours[i + k] === w))
  if (!warn.length || from < 0) return null
  const to = from + warn.length
  const a = heard.map(sound), b = ours.map(sound)
  const same = (i: number, j: number) => i < heard.length && j >= 0 && j < ours.length && ((a[i] !== '' && a[i] === b[j]) || nearly(heard[i]!, ours[j]!))

  /** The last word may still be arriving: "Stop i" on its way to "Stop if". */
  const arriving = (i: number, j: number) => i === heard.length - 1 && j < ours.length && (a[i] === '' || b[j]!.startsWith(a[i]!) || ours[j]!.startsWith(heard[i]!))

  let best: [number, number][] = []
  // It has to begin at the start of the warning or before it. "Pain in my knee" is not the end of "Stop if you have pain in your knee".
  for (let i0 = 0; i0 < heard.length; i0++) for (let j0 = 0; j0 <= (after < from ? from : to - 1); j0++) {
    if (j0 > from && j0 <= after) continue
    const run: [number, number][] = []
    for (let i = i0, j = j0; i < heard.length;) {
      if (same(i, j)) { run.push([i++, j++]); continue }
      const step = run.length < 2 ? undefined : STEPS.find(([di, dj]) => same(i + di, j + dj)
        && (same(i + di + 1, j + dj + 1) || (dj > 0 && (same(i + di + 3, j + dj + 2) || same(i + di + 2, j + dj + 2))) || (di === 1 && dj === 1 && (i + di === heard.length - 1 || arriving(i + di + 1, j + dj + 1)))))
      if (!step) break
      i += step[0]
      j += step[1]
    }
    if (run.length > best.length) best = run
  }

  const inside = new Set(best.map(([, j]) => j).filter((j) => j >= from && j < to))
  if (!inside.size) return null
  const taken = new Set(best.map(([i]) => i))
  const [endI, endJ] = best.at(-1)!
  if (arriving(endI + 1, endJ + 1)) taken.add(endI + 1)
  const rest = heard.filter((_, i) => !taken.has(i)).join(' ')
  const lead = best.filter(([, j]) => j < from).length
  const whole = inside.has(to - 1)
  const goesOn = best[0]![1] > from
  const sure = goesOn ? inside.size >= 3 : whole ? lead >= 2 || inside.size >= 3 : inside.size >= (lead >= 2 ? 3 : 4)
  // A few of the same words, with others after them, are a person talking.
  if (!sure && (!taken.has(heard.length - 1) || (rest && lead < 2))) return null
  let split: string | null = null
  for (let n = 2; n <= 3 && !split; n++) for (let i = 0; i + n <= heard.length; i++) {
    const span = Array.from({ length: n }, (_, k) => i + k)
    if (span.every((k) => taken.has(k)) || !span.some((k) => taken.has(k))) continue
    const hit = matchKeyword(span.map((k) => heard[k]).join(' '))
    if (hit && isSafetyIntent(hit.intent) && heardWords(hit.phrase).length === n) split = hit.phrase
  }
  const left = heard.flatMap((_, i) => (taken.has(i) ? [] : [i]))
  const [startI, startJ] = best[0]!
  const scrap = left.length === 1 || (left.length === 2 && startJ >= 2 && left.every((i) => i < startI))
  return { rest, sure, led: lead >= 2, split, at: endJ, scrap }
}
