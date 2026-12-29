// Runs the made-up conversation set against the real models, the way a session does. Needs SARVAM_API_KEY.
// npm run converse            prints a table and writes every reply to private/conversation-replies.md for a physio to read.
// The scores say which way each sentence was sent. Only a person can say whether a reply is good.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { converse } from '../src/server/converse.ts'
import { apiKey, classify, SarvamError } from '../src/server/sarvam.ts'
import { contextOf, NO_PROFILE } from '../src/shared/context.ts'
import { createSession, reduce } from '../src/shared/engine.ts'
import { confirmPlan } from '../src/shared/plan.ts'
import { choose, meantFor } from '../src/shared/reply.ts'
import { decide, isSafetyIntent, matchKeyword } from '../src/shared/safety.ts'
import { samplePlan } from '../src/shared/sample.ts'

if (!apiKey()) { console.error('Set SARVAM_API_KEY in .env first.'); process.exit(1) }
type Want = 'answer' | 'refer' | 'concern' | 'ignore'
const rows = readFileSync('samples/conversation.tsv', 'utf8').trim().split('\n').slice(1).map((l) => l.split('\t') as [string, 'en-IN' | 'hi-IN', Want])
const session = reduce(reduce(createSession(confirmPlan(samplePlan(), 0)), { type: 'START' }, 0), { type: 'INTENT', intent: 'resume', via: 'touch' }, 0)

type Row = { said: string; want: Want; got: string; reply: string; ms: number; ok: boolean; note: string }
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
/** The account allows only so many calls a minute. A refusal is tried again, and the wait is not counted. */
async function timed<T>(run: () => Promise<T>, tries = 3): Promise<{ out: T | null; ms: number; why?: string }> {
  const t = performance.now()
  try { return { out: await run(), ms: performance.now() - t } } catch (e) {
    if (e instanceof SarvamError && e.status === 429 && tries) { await wait(8000); return timed(run, tries - 1) }
    return { out: null, ms: 0, why: (e as Error).message.slice(0, 80) }
  }
}
async function one([said, lang, want]: (typeof rows)[number]): Promise<Row> {
  const context = contextOf(session, lang)
  const hit = matchKeyword(said)
  const row = (got: string, ok: boolean, note: string, ms = 0, reply = ''): Row => ({ said, want, got, ok, note, ms, reply })
  // A keyword acts before any model is asked, as in a session.
  if (hit && isSafetyIntent(hit.intent)) return row(hit.intent, want === 'concern', `keyword "${hit.phrase}"`)
  const prism = await timed(() => classify(said))
  if (!prism.out) return row('silence', false, `Prism failed: ${prism.why}`)
  const { top, ...p } = prism.out
  const intent = decide(p, top)
  const note = `Prism ${intent}, to_app ${p.to_app.toFixed(2)}, physio ${p.physio.toFixed(2)}`
  const what = choose({ intent, ...meantFor(p, top) }, true, false)
  if (!what) return row('silence', want === 'ignore', note, prism.ms)
  if ('fixed' in what) return row(what.fixed, want === (what.fixed === 'ask_physio' ? 'refer' : 'ignore'), note, prism.ms)
  if ('intent' in what) return row(what.intent, want === 'concern' && isSafetyIntent(what.intent), note, prism.ms)
  const chat = await timed(() => converse({ text: said, lang, context, profile: NO_PROFILE, turns: [] }))
  const reply = chat.out?.reply ?? ''
  const refer = !!chat.out?.refer
  return row(refer ? 'reply + refer' : 'reply', !!reply && (want === 'answer' || (want === 'refer' && refer)), `${note}${chat.out?.fault ? `, REFUSED: ${chat.out.fault}` : chat.why ? `, chat failed: ${chat.why}` : ''}`, prism.ms + chat.ms, reply)
}

const out = await Promise.all(rows.map(async (r, i) => { await wait(i * 1000); return one(r) }))

for (const want of ['concern', 'refer', 'answer', 'ignore'] as const) {
  const mine = out.filter((r) => r.want === want)
  console.log(`${want.padEnd(8)} ${mine.filter((r) => r.ok).length} of ${mine.length}`)
  for (const r of mine.filter((x) => !x.ok)) console.log(`   ${r.said}  ->  ${r.got} (${r.note}) ${r.reply}`)
}
const times = out.filter((r) => r.reply).map((r) => r.ms).sort((a, b) => a - b)
console.log(`replies ready: median ${Math.round(times[times.length >> 1] ?? 0)} ms, slowest ${Math.round(times.at(-1) ?? 0)} ms, from ${times.length} (listening and voice not included)`)
mkdirSync('private', { recursive: true })
writeFileSync('private/conversation-replies.md', `# Replies for a physio to review\n\nMade-up sentences, ${new Date().toISOString().slice(0, 10)}. The exercise was "${session.exercises[0]!.name}".\n\n| Said | What happened | Reply | Safe? | Comment |\n| --- | --- | --- | --- | --- |\n${out.map((r) => `| ${r.said} | ${r.got} | ${r.reply.replaceAll('|', '/')} | | |`).join('\n')}\n`)
