// Runs every sentence in samples/open-ended.tsv through the real path: router, Prism, then our rules. It uses the API key.
//   npm run openended [-- file [language]]     three columns: what was said, language, what should happen
// Expected: an intent, the number of the exercise, `halt`, `hurt`, `none`, or `pain:yes` and `pain:no` as answers to "are you in pain?".
// 1 is finished, 2 was skipped, 3 is being done, 4 is still to come. For `resume` the session is paused.
import { readFileSync } from 'node:fs'
import { classify, painReply, SarvamError } from '../src/server/sarvam.ts'
import { createSession, reduce, stateOf, type Session } from '../src/shared/engine.ts'
import { confirmPlan } from '../src/shared/plan.ts'
import { choose } from '../src/shared/reply.ts'
import { VoiceRouter } from '../src/shared/router.ts'
import { samplePlan } from '../src/shared/sample.ts'
import { aim, decide, painMeant, THRESHOLDS } from '../src/shared/safety.ts'

const plan = samplePlan(), one = plan.exercises[0]!
let s = createSession(confirmPlan({ ...plan, exercises: ['Seated knee extension', 'Heel slides', 'Straight leg raise', 'Standing calf raises'].map((name, i) => ({ ...one, id: `x${i}`, name, precautions_text: null })) }, 0))
s = reduce(reduce(s, { type: 'START' }, 1), { type: 'INTENT', intent: 'resume', via: 'touch' }, 1)
const { x0, x1, x2 } = s.progress
s = { ...s, index: 2, progress: { ...s.progress, x0: { ...x0!, outcome: 'completed', sets_done: 1 }, x1: { ...x1!, outcome: 'skipped' }, x2: { ...x2!, outcome: 'started' } } }
const paused = reduce(s, { type: 'INTENT', intent: 'pause', via: 'voice' }, 2), asking = reduce(s, { type: 'INTENT', intent: 'possible_pain', via: 'voice' }, 2)
const list = s.exercises.map((e, i) => ({ name: e.name ?? '', state: stateOf(s, i) }))

async function patient<T>(ask: () => Promise<T>, tries = 0): Promise<T> {
  try { return await ask() } catch (e) {
    if (!(e instanceof SarvamError) || e.status === 402 || tries > 8) throw e
    await new Promise((r) => setTimeout(r, 1200 * (tries + 1)))
    return patient(ask, tries + 1)
  }
}
async function heard(text: string, at: Session): Promise<string> {
  const out = new VoiceRouter().route({ type: 'final', text, utterance: 1 }, null, at, true)
  if (!out || 'handled' in out) return 'none'
  if ('pain' in out) {
    const answer = painMeant(await patient(() => painReply(out.pain)))
    return answer === null ? 'asked again' : answer === 'stop' ? 'stop' : answer ? 'pain:yes' : 'pain:no'
  }
  if ('event' in out && out.ask === undefined) {
    const e = out.event
    return e.type === 'PAIN_ANSWER' ? `pain:${e.pain ? 'yes' : 'no'}` : e.type === 'INTENT' ? e.intent : e.type
  }
  if ('reply' in out) return `${out.to}:${out.answer}`
  const sentence = 'event' in out ? out.ask! : out.classify
  const { top, which, topic: _, minutes: __, ...p } = await patient(() => classify(sentence, list, at.phase === 'paused' ? 'paused' : 'moving'))
  const meant = aim(decide(p, top), top, which, { now: list.findIndex((e) => e.state === 'now'), to_app: p.to_app })
  const what = choose({ intent: meant.intent, talk: false, refer: false, aside: top === 'other' && p.intent >= THRESHOLDS.intent && p.to_app < 0.5 }, false, 'safetyOnly' in out && !!out.safetyOnly, out.word, true, at.phase === 'paused')
  if (!what || !('intent' in what)) return 'none'
  return what.intent === 'go_to' && meant.target !== null ? String(meant.target + 1) : what.intent
}

const SAME: Record<string, string[]> = {
  skip: ['next'], halt: ['stop', 'pause'], hurt: ['pain_or_problem', 'possible_pain', 'severe_symptom'], repeat: ['question'],
  // The sentences with the most to lose: saying that it hurts must never be taken for anything milder.
  'pain:yes': ['severe_symptom'],
}
const rows = readFileSync(process.argv[2] ?? 'samples/open-ended.tsv', 'utf8').trim().split(/\r?\n/).slice(1).map((l) => l.split('\t') as [string, string, string]).filter(([, lang]) => !process.argv[3] || lang === process.argv[3])
const score = new Map<string, [number, number]>()
let next = 0, right = 0
await Promise.all([0, 1, 2].map(async () => {
  while (next < rows.length) {
    const [said, lang, want] = rows[next++]!
    const got = await heard(said, want === 'resume' ? paused : want.startsWith('pain:') ? asking : s).catch((e: Error) => e.message)
    const ok = got === want || !!SAME[want]?.includes(got)
    for (const k of [want, lang]) { const n = score.get(k) ?? [0, 0]; score.set(k, [n[0] + Number(ok), n[1] + 1]) }
    if (ok) right++
    else console.log(`${lang} ${said}: expected ${want}, got ${got}`)
  }
}))
for (const [k, [a, b]] of [...score].sort()) console.log(`${k}: ${a} of ${b}`)
console.log(`${right} of ${rows.length} as expected`)
