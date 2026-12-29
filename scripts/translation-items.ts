// Every line of the app that needs a translation, with its English and Hindi.
//   npm run tongues -- list          the lines, as JSON
//   npm run tongues -- check ta-IN   what is missing or broken in src/shared/tongues/ta-IN.json (or in a file given after it)
import { existsSync, readFileSync } from 'node:fs'
import { CUE_WORDS } from '../src/shared/cues.ts'
import { ALL } from '../src/shared/lines.ts'
import { MOVE_WORDS } from '../src/shared/moves.ts'
import { EN as TEACH, HI as TEACH_HI } from '../src/shared/teach.ts'
import type { Far, Tongue } from '../src/shared/tongues.ts'
import { EN, INFO, T } from '../src/web/stage.ts'
import { HINDI } from '../src/web/words.ts'
import { wrong } from './translation-checks.ts'

export interface Item { group: keyof Tongue; key: string; en: string; hi: string }
const flat = (o: object, at = ''): [string, string][] => Object.entries(o).flatMap(([k, v]): [string, string][] => (typeof v === 'string' ? [[at + k, v]] : v && typeof v === 'object' ? flat(v as object, `${at}${k}.`) : []))
const pairs = (group: keyof Tongue, en: object, hi: object): Item[] => { const h = new Map(flat(hi)); return flat(en).map(([key, x]) => ({ group, key, en: x, hi: h.get(key) ?? '' })) }
const en = ALL['en-IN'], hi = ALL['hi-IN']
const cheer = (c: typeof en) => ({ ...c.cheer!, more: c.cheer!.more('{n}' as never), watched: c.cheer!.watched('{n}' as never) })
const move = (lang: 'en-IN' | 'hi-IN') => Object.fromEntries(Object.entries(MOVE_WORDS).map(([id, w]) => [id, w[lang]!]))
/** The short words said while somebody moves. The others of them are in `stage`: live and check. */
const moving = (lang: 'en-IN' | 'hi-IN') => { const { again, easier, offer_rest, better } = CUE_WORDS[lang]; return { again, easier, offer_rest, better } }
export const ITEMS: Item[] = [
  ...Object.entries(HINDI).map(([k, h]) => ({ group: 'screen' as const, key: k, en: k, hi: h })),
  ...pairs('stage', EN, INFO['hi-IN']), ...pairs('label', T['en-IN'], T['hi-IN']), ...pairs('move', move('en-IN'), move('hi-IN')), ...pairs('teach', TEACH, TEACH_HI),
  ...pairs('say', moving('en-IN'), moving('hi-IN')),
  ...pairs('say', { why: en.why, aside: en.aside, ask: en.ask, hands: en.hands, cue: en.cue, place: en.place, angle: en.angle, held: en.held, small: en.small, waiting: en.waiting, guided: en.guided, mirror: en.mirror, talk: en.talk, ways: en.ways, cheer: cheer(en), upcoming: en.upcoming('{name}'), last: en.upcoming(null) }, { why: hi.why, aside: hi.aside, ask: hi.ask, hands: hi.hands, cue: hi.cue, place: hi.place, held: hi.held, small: hi.small, waiting: hi.waiting, guided: hi.guided, mirror: hi.mirror, talk: hi.talk, ways: hi.ways, cheer: cheer(hi), upcoming: hi.upcoming('{name}'), last: hi.upcoming(null) }),
]
export const fileOf = (l: Far) => new URL(`../src/shared/tongues/${l}.json`, import.meta.url)
export function broken(t: Tongue, lang: Far): string[] {
  return [
    ...ITEMS.flatMap((i) => { const text = t[i.group]?.[i.key], why = text === undefined ? 'missing' : wrong(i.en, text, lang); return why ? [`${i.group} | ${i.key} | ${why} | ${text ?? ''}`] : [] }),
    ...Object.entries(t).flatMap(([g, lines]) => Object.keys(lines as object).filter((k) => !ITEMS.some((i) => i.group === g && i.key === k)).map((k) => `${g} | ${k} | not a line of the app`)),
  ]
}
if (process.argv[1]?.endsWith('translation-items.ts')) {
  const [what, lang, path] = process.argv.slice(2)
  if (what === 'list') console.log(JSON.stringify(ITEMS, null, 0))
  else {
    const at = path ?? fileOf(lang as Far)
    const bad = existsSync(at) ? broken(JSON.parse(readFileSync(at, 'utf8')), lang as Far) : ['no file']
    console.log(bad.length ? `${bad.length} to fix\n${bad.slice(0, 60).join('\n')}` : `${lang}: all ${ITEMS.length} lines are there`)
  }
}
