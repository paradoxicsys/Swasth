import type { Lang } from './types.ts'

// Everything the app says and shows in the languages that no native speaker has checked yet, apart from the lines in
// trial.ts and lines.ts. Drafted by scripts/translate.ts. The server loads all of them, and a phone only the one in use.

export const FAR = ['kn-IN', 'ta-IN', 'te-IN', 'bn-IN', 'mr-IN', 'gu-IN', 'ml-IN', 'pa-IN', 'od-IN'] as const
export type Far = (typeof FAR)[number]
export const isFar = (lang: Lang): lang is Far => (FAR as readonly string[]).includes(lang)

type Lines = Record<string, string>
/** `screen` is keyed by the English text, and the others by the place of the line in the English. */
export interface Tongue { screen: Lines; stage: Lines; label: Lines; move: Lines; teach: Lines; say: Lines }
export const emptyTongue = (): Tongue => ({ screen: {}, stage: {}, label: {}, move: {}, teach: {}, say: {} })

const known = new Map<Lang, Tongue>()
export const learnTongue = (lang: Lang, t: Tongue) => { known.set(lang, t) }
export const tongueOf = (lang: Lang) => known.get(lang)
/** The line in this language, or the English one while it is missing or not loaded yet. */
export const tell = (lang: Lang, group: keyof Tongue, key: string, english: string) => known.get(lang)?.[group][key] ?? english
