import { expect, it } from 'vitest'
import { byTouch, fixedPrompts, promptsFor, render } from '../src/shared/lines.ts'
import { isSafetyIntent, matchKeyword } from '../src/shared/safety.ts'
import { samplePlan } from '../src/shared/sample.ts'
import type { Lang } from '../src/shared/types.ts'

const LANGS: Lang[] = ['hi-IN', 'en-IN', 'kn-IN']

// ask_pain, pain and severe have to use these words. By then guidance has already stopped.
it('routine prompts cannot trigger the safety keywords by echo', () => {
  const e = samplePlan().exercises[0]!
  for (const lang of LANGS) {
    const allowed = new Set((['ask_pain', 'pain', 'severe', 'paused'] as const).map((kind) => render({ kind }, e, lang)).flatMap((t) => [t, byTouch(t)]))
    // The sheet's own warning has them too. The router takes our reading of it out: see warning.test.ts.
    for (const x of samplePlan().exercises) if (x.precautions_text) for (const go of [undefined, true] as const) allowed.add(render({ kind: 'warning', go }, x, lang))
    const routine = [...fixedPrompts(lang), ...samplePlan().exercises.flatMap((x) => promptsFor(x, lang))].filter((t) => !allowed.has(t))
    for (const text of routine) {
      const hit = matchKeyword(text)
      expect(hit && isSafetyIntent(hit.intent) ? `${text} -> ${hit.phrase}` : null).toBeNull()
    }
  }
})

it('speaks only numbers that are on the confirmed plan', () => {
  for (const e of samplePlan().exercises) for (const lang of LANGS) {
    const known = [e.repetitions, e.sets, e.hold_seconds, e.duration_seconds].filter(Boolean)
    const spoken = (render({ kind: 'instruction' }, e, lang).match(/\d+/g) ?? []).map(Number)
    expect(spoken.every((n) => known.includes(n))).toBe(true)
    if (!e.hold_seconds) expect(spoken.length).toBe(2)
  }
})
