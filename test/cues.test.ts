import { beforeAll, describe, expect, it } from 'vitest'
import { learnAll } from '../src/server/tongues.ts'
import { STEPS, type Step } from '../src/shared/coach.ts'
import { CUE_WORDS, cueWords } from '../src/shared/cues.ts'
import { createSession } from '../src/shared/engine.ts'
import { FORM_CUES, VIEW_CUES, type Cue } from '../src/shared/form.ts'
import { cueClips, fixedPrompts, render } from '../src/shared/lines.ts'
import { confirmPlan } from '../src/shared/plan.ts'
import { VoiceRouter } from '../src/shared/router.ts'
import { matchKeyword, painAnswer } from '../src/shared/safety.ts'
import { workoutPlan } from '../src/shared/sample.ts'
import { FAR } from '../src/shared/tongues.ts'
import type { Lang } from '../src/shared/types.ts'
import { stageIn } from '../src/web/stage.ts'

const LANGS: Lang[] = ['en-IN', 'hi-IN', ...FAR]
const CUES: Cue[] = [...FORM_CUES, ...VIEW_CUES, 'better']
const s = createSession(confirmPlan(workoutPlan(), 1)), e = s.exercises[0]!
const say = (cue: Cue, step: Step | undefined, lang: Lang) => render({ kind: 'cue', cue, ...(step && { step }) }, e, lang)
const ways: (Step | undefined)[] = [...STEPS, undefined]
/** Every run of words in it: whole, cut short, and only the middle. */
const pieces = (text: string) => { const w = text.split(' '); return w.flatMap((_, i) => w.slice(i).map((_, n) => w.slice(i, i + n + 1).join(' '))) }

beforeAll(learnAll)

describe.each(LANGS)('%s', (lang) => {
  it('no cue can be taken for a command, whole or cut at any word', () => {
    const at = { ...s, seq: 1, phase: 'exercising' as const }, heard: string[] = []
    for (const text of new Set(CUES.flatMap((cue) => ways.map((step) => say(cue, step, lang))))) for (const piece of pieces(text)) {
      const hit = matchKeyword(piece)
      if (hit) heard.push(`${text}: ${piece} -> ${hit.intent}`)
      for (const type of ['partial', 'final'] as const) for (const [now, before] of [[text, null], [null, text]] as const) {
        const out = new VoiceRouter().route({ type, text: piece, utterance: 1 }, now, at, false, before)
        if (out && 'event' in out) heard.push(`${text}: ${piece} -> ${JSON.stringify(out.event)}`)
      }
    }
    expect(heard).toEqual([])
  }, 30_000)
  // The question can follow a cue at once, and the end of the cue may still be in the room.
  it('none of the words said while moving answers "are you in pain?"', () => {
    for (const cue of CUES) for (const step of STEPS) for (const piece of pieces(say(cue, step, lang))) expect(painAnswer(piece), piece).toBeNull()
  })
  it('has every word of its own, and says and shows the same ones', () => {
    const { live, check } = stageIn(lang).info
    for (const cue of FORM_CUES) expect(live[cue]).toBe(cueWords(cue, 'short', lang))
    for (const cue of VIEW_CUES) expect(check[cue]).toBe(cueWords(cue, 'short', lang))
    if (lang !== 'en-IN') for (const cue of CUES) for (const step of STEPS) expect(cueWords(cue, step, lang)).not.toBe(cueWords(cue, step, 'en-IN'))
  })
  it('says a mistake that goes on in other words, never the same twice', () => {
    for (const cue of FORM_CUES) if (cue !== 'shallow') expect(new Set(ways.map((step) => say(cue, step, lang))).size, cue).toBe(5)
  })
  it('is short while somebody moves, and may be kept as sound', () => {
    const kept = fixedPrompts(lang)
    for (const cue of CUES) {
      for (const step of STEPS) expect(cueWords(cue, step, lang).split(/[ -]/).length, say(cue, step, lang)).toBeLessThanOrEqual(5)
      for (const step of ways) expect(kept).toContain(say(cue, step, lang))
    }
  })
  it('loads what the cues of an exercise can need, and nothing else', () => {
    const some: Cue[] = ['fast', 'lean', 'sideways'], clips = cueClips(some, lang)
    expect(new Set(clips)).toEqual(new Set(some.flatMap((cue) => ways.map((step) => say(cue, step, lang)))))
    expect(new Set(clips).size).toBe(clips.length)
    expect(cueClips([], lang)).toEqual([])
  })
})

it('is gentle: nothing is wrong, bad, a must or safe', () => {
  const all = [...CUES.flatMap((cue) => ways.map((step) => say(cue, step, 'en-IN'))), JSON.stringify(CUE_WORDS['en-IN'])]
  for (const text of all) expect(text).not.toMatch(/\b(wrong|bad|must|safe|safely|injur\w*|further|harder|deeper|push)\b/i)
})
