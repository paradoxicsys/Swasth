// Plays recordings saved with ?debug=1 through the rules as they are now, next to what the person really did.
// One file:  npx tsx scripts/score-recording.ts body-points.json reps=10 small=2
//            npx tsx scripts/score-recording.ts body-points.json kept=3 left=1 hold=5
//            npx tsx scripts/score-recording.ts body-points.json still
// A folder:  npx tsx scripts/score-recording.ts private/recordings     with a truth.csv in it, see docs/RECORDINGS.md
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { FORM_CUES, isFormCue } from '../src/shared/form.ts'
import type { Frame } from '../src/shared/record.ts'
import { rate } from '../test/measure.ts'
import { again } from '../test/replay.ts'

/** What the helper counted. `set`: which set of the recording, from 1. Without it, the whole file. */
export interface Truth { file: string; set?: number; still?: boolean; reps?: number; small?: number; kept?: number; left?: number; hold?: number; mistake?: string }
const NUMBERS = ['set', 'reps', 'small', 'kept', 'left', 'hold'] as const
const COLUMNS = ['file', ...NUMBERS, 'still', 'mistake', 'note']
/** The app keeps this many pictures (KEEP in useSession.ts). */
const KEEP = 1500

/** A mistake in the table is reported, never guessed at. */
export function readTruth(text: string): { rows: Truth[]; problems: string[] } {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.replace(/[,;\t\s]/g, '')), by = /[;\t]/.exec(lines[0] ?? '')?.[0] ?? ',', head = (lines[0] ?? '').split(by).map((c) => c.trim().toLowerCase())
  const problems = head.includes('file') ? head.filter((c) => c && !COLUMNS.includes(c)).map((c) => `truth.csv: unknown column "${c}"`) : ['truth.csv: the first line needs the names of the columns, with "file"'], rows: Truth[] = []
  if (problems.length) return { rows, problems }
  lines.slice(1).forEach((line, i) => {
    const cell = line.split(by).map((c) => c.trim()), get = (c: string) => cell[head.indexOf(c)] ?? '', row: Truth = { file: get('file') }, bad = (why: string) => problems.push(`truth.csv line ${i + 2}: ${why}`)
    for (const c of NUMBERS) if (get(c)) { if (/^\d+$/.test(get(c))) row[c] = Number(get(c)); else bad(`${c} is not a whole number: "${get(c)}"`) }
    if (get('still')) { if (/^(yes|y|x|1|true|still)$/i.test(get('still'))) row.still = true; else if (!/^(no|n|0|false)$/i.test(get('still'))) bad(`still should be yes or empty: "${get('still')}"`) }
    if (get('mistake')) row.mistake = get('mistake').toLowerCase()
    const why = unclear(row)
    if (why) bad(why); else rows.push(row)
  })
  return { rows, problems }
}
export function unclear(t: Truth): string | null {
  const holds = t.kept !== undefined || t.left !== undefined
  if (!t.file) return 'no file name'
  if (holds && !t.hold) return 'a hold needs the seconds of the sheet in "hold"'
  if (holds && t.reps !== undefined) return 'write either repetitions or holds, not both'
  if (t.still && (holds || t.reps || t.small)) return 'still, but something was also done'
  return holds || t.still || t.reps !== undefined || t.small !== undefined ? null : 'nothing says what was done'
}

export function readFrames(text: string): Frame[] {
  const x = JSON.parse(text) as Frame[]
  if (!Array.isArray(x) || !x.length) throw new Error('there are no pictures in it')
  if (x.some((f) => typeof f?.t !== 'number' || typeof f.move !== 'string' || typeof f.set !== 'string' || (f.p !== null && f.p?.length !== 33))) throw new Error('it is not a recording made with ?debug=1')
  return x
}
/** One group for every set, with the moments before its start. */
export function setsOf(frames: Frame[]): Frame[][] {
  const out: Frame[][] = []
  let was = ''
  for (const f of frames) {
    const key = `${f.move} ${f.set.split(':').slice(0, 2).join(':')}`, last = out.at(-1)?.at(-1)
    if (key !== was || (f.phase === 'ready' && last?.phase !== 'ready')) { out.push([]); was = key }
    out.at(-1)!.push(f)
  }
  return out.filter((s) => s.some((f) => f.phase !== 'ready'))
}

export interface Found { move: string; minutes: number; seen: number; reps: number; small: number; spoken: number; kept: number; left: number; unseen: number; cues: string[] }
export function find(set: Frame[], hold?: number): Found {
  const r = again(set, { reps: 100, hold: hold ?? null }), run = set.filter((f) => f.phase !== 'ready')
  // The app stops saving when a set ends, so the last hold is judged by where they were then.
  const out = r.s.hold === 'left', last = { kept: +(!!hold && out && r.s.phase === 'exercising' && r.s.cue === 'return' && !r.s.unseen), left: +(out && r.s.phase === 'holding') }
  return {
    move: set[0]!.move, minutes: (run.at(-1)!.t - run[0]!.t) / 60_000, seen: r.pictures ? r.ok / r.pictures : 0,
    reps: hold ? 0 : r.camera?.reps ?? 0, small: r.log.filter((l) => l.type === 'camera_small').length, spoken: r.lines.filter((l) => l.line.kind === 'small').length,
    kept: (r.camera?.holds?.full ?? 0) + last.kept, left: (r.camera?.holds?.short ?? 0) + last.left, unseen: r.camera?.holds?.unseen ?? 0, cues: r.cues.map((c) => c.cue),
  }
}
const join2 = (a: Found, b: Found): Found => ({ move: a.move === b.move ? a.move : 'several', minutes: a.minutes + b.minutes, seen: (a.seen * a.minutes + b.seen * b.minutes) / (a.minutes + b.minutes || 1), reps: a.reps + b.reps, small: a.small + b.small, spoken: a.spoken + b.spoken, kept: a.kept + b.kept, left: a.left + b.left, unseen: a.unseen + b.unseen, cues: [...a.cues, ...b.cues] })

export interface Result { truth: Truth; found: Found }
export function score(frames: Frame[], truths: Truth[]): { results: Result[]; problems: string[] } {
  const sets = setsOf(frames), results: Result[] = [], problems: string[] = []
  for (const truth of truths) {
    const mine = truth.set === undefined ? sets : sets.slice(truth.set - 1, truth.set)
    if (!mine.length || truth.set === 0) problems.push(`${truth.file}: there is no set ${truth.set ?? 1}, the recording has ${sets.length}`)
    else results.push({ truth, found: mine.map((s) => find(s, truth.hold)).reduce(join2) })
  }
  if (truths.some((t) => t.set !== undefined)) sets.forEach((_, i) => { if (!truths.some((t) => t.set === undefined || t.set === i + 1)) problems.push(`${truths[0]!.file}: nothing is written down for set ${i + 1}`) })
  else if (sets.length > 1) problems.push(`${truths[0]!.file}: it has ${sets.length} sets, scored together. Write one line for each, with "set"`)
  if (frames.length >= KEEP) problems.push(`${truths[0]!.file}: it is full, so the beginning may be missing`)
  return { results, problems }
}

const pairs = [['reps', 'repetitions'], ['small', 'small ones'], ['kept', 'holds kept'], ['left', 'holds left early']] as const
/** A small one or a cue in a set nobody described that way is worth seeing, so 0 is taken as the truth. */
const truthOf = (t: Truth, k: (typeof pairs)[number][0]): number | null => (t[k] !== undefined ? t[k]! : k === 'small' && !t.hold ? 0 : t.still && k === 'reps' ? 0 : t.hold && (k === 'kept' || k === 'left') ? 0 : null)
export function lineFor({ truth: t, found: f }: Result): string {
  const parts = pairs.flatMap(([k, name]) => { const real = truthOf(t, k); return real === null ? [] : [`${name} ${f[k]} of ${real}${f[k] === real ? '' : ` (${f[k] > real ? '+' : ''}${f[k] - real})`}`] })
  const form = f.cues.filter((c) => c === 'better' || (FORM_CUES as readonly string[]).includes(c)), other = f.cues.filter((c) => !form.includes(c))
  const noticed = t.mistake ? (FORM_CUES as readonly string[]).includes(t.mistake) ? `, mistake ${t.mistake} ${f.cues.includes(t.mistake) ? 'noticed' : 'NOT noticed'}` : `, mistake "${t.mistake}" (not one the rules know)` : ''
  return `${t.file}${t.set ? ` set ${t.set}` : ''}  ${f.move}${t.still ? ', still' : ''}, ${Math.round(f.minutes * 60)} s: ${parts.join(', ')}${f.unseen ? `, holds not seen ${f.unseen}` : ''}, spoken "nearly" ${f.spoken}, cues ${form.join(' ') || 'none'}${other.length ? `, asked to move ${other.length} times` : ''}${noticed}, seen well enough ${Math.round(100 * f.seen)}% of the time`
}
export function totals(results: Result[]): string[] {
  const out: string[] = [], one = (name: string, rs: Result[]) => {
    const still = rs.filter((r) => r.truth.still), did = rs.filter((r) => !r.truth.still), parts: string[] = []
    for (const [k, label] of pairs) {
      const with_ = did.filter((r) => truthOf(r.truth, k) !== null && (k !== 'small' || r.truth.small !== undefined || r.truth.reps !== undefined))
      if (!with_.length) continue
      const real = with_.map((r) => truthOf(r.truth, k)!), got = with_.map((r) => r.found[k]), add = (xs: number[]) => xs.reduce((a, x) => a + x, 0)
      parts.push(`${label} ${add(got)} of ${add(real)} (missed ${add(real.map((x, i) => Math.max(0, x - got[i]!)))}, too many ${add(real.map((x, i) => Math.max(0, got[i]! - x)))}, right in ${real.filter((x, i) => x === got[i]).length} of ${real.length} sets)`)
    }
    const good = did.filter((r) => !r.truth.mistake), known = did.filter((r) => (FORM_CUES as readonly string[]).includes(r.truth.mistake ?? ''))
    if (good.length) parts.push(`good sets with a cue ${good.filter((r) => r.found.cues.some((c) => c !== 'better' && isFormCue(c as never))).length} of ${good.length}`)
    if (known.length) parts.push(`mistakes noticed ${known.filter((r) => r.found.cues.includes(r.truth.mistake!)).length} of ${known.length}`)
    const minutes = still.reduce((a, r) => a + r.found.minutes, 0)
    if (minutes) {
      const per = (n: number) => { const [a, b] = rate(n, minutes); return `${n}, ${((100 * n) / minutes).toFixed(0)} in 100 minutes (${a.toFixed(0)} to ${b.toFixed(0)})` }
      parts.push(`still for ${minutes.toFixed(1)} minutes: repetitions ${per(still.reduce((a, r) => a + r.found.reps, 0))}, spoken "nearly" ${per(still.reduce((a, r) => a + r.found.spoken, 0))}`)
    }
    out.push(`${name}: ${parts.join('; ')}`)
  }
  for (const move of [...new Set(results.map((r) => r.found.move))].sort()) one(move, results.filter((r) => r.found.move === move))
  if (results.length) one('ALL', results)
  return out
}

function main(args: string[]) {
  const [path, ...said] = args, problems: string[] = [], results: Result[] = []
  if (!path || !existsSync(path)) { console.error(path ? `There is no ${path}` : 'Give a recording or a folder. See the top of this file.'); return 1 }
  const folder = statSync(path).isDirectory(), dir = folder ? path : dirname(path)
  let rows: Truth[]
  if (folder) {
    if (!existsSync(join(dir, 'truth.csv'))) { console.error(`There is no truth.csv in ${dir}`); return 1 }
    const t = readTruth(readFileSync(join(dir, 'truth.csv'), 'utf8'))
    rows = t.rows; problems.push(...t.problems)
    for (const f of readdirSync(dir)) if (f.endsWith('.json') && !rows.some((r) => r.file === f)) problems.push(`${f}: nothing usable is written down for it in truth.csv`)
  } else {
    const cells = said.map((x) => (x.includes('=') ? x.split('=') : [x, 'yes'])), t = readTruth(`${['file', ...cells.map((c) => c[0])].join('\t')}\n${[basename(path), ...cells.map((c) => c[1])].join('\t')}`)
    if (t.problems.length) { t.problems.forEach((p) => console.error(p.replace(/^truth\.csv( line 2)?: /, ''))); return 1 }
    rows = t.rows
  }
  for (const file of new Set(rows.map((r) => r.file))) {
    try { const r = score(readFrames(readFileSync(join(dir, file), 'utf8')), rows.filter((x) => x.file === file)); results.push(...r.results); problems.push(...r.problems) }
    catch (e) { problems.push(`${file}: ${e instanceof Error ? e.message : e}`) }
  }
  for (const r of results) console.log(lineFor(r))
  if (folder) { console.log('\nTotals'); for (const l of totals(results)) console.log(l) }
  if (problems.length) { console.log('\nTo check'); for (const p of problems) console.log(p) }
  return results.length && !problems.length ? 0 : 1
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2))
