import { normalise } from './plan.ts'
import type { Exercise, Lang } from './types.ts'

// Which exercises have a moving figure. A wrong picture is worse than none, so a
// figure is offered only for an exact name, and the user still has to say that it
// is what their physio showed them. Everything else shows the sheet's own words.

export type MoveId = 'knee_extension' | 'heel_slide' | 'heel_raise' | 'squat'
export interface Move { id: MoveId; side: 'left' | 'right' | 'both' }

const NAMES: Record<MoveId, string[]> = {
  knee_extension: ['seated knee extension', 'seated knee extensions', 'sitting knee extension'],
  heel_slide: ['heel slide', 'heel slides'],
  heel_raise: ['seated heel raise', 'seated heel raises', 'seated calf raise', 'seated calf raises'],
  squat: ['squat', 'squats', 'bodyweight squat', 'bodyweight squats', 'body weight squat', 'body weight squats', 'स्क्वाट', 'स्क्वाट्स'],
}
/** Anything here means the sheet describes a different version from the one we drew. */
const OTHER_VERSION = /\b(stand\w*|band|bands|theraband|weights?|kg|dumbbells?|strap|towel|belt|ball|wall|prone|khade|khadi|patti)\b|खड़े|खड़ी|बैंड|वज़न|वजन|तौलि/iu
/** We drew a plain squat with the arms in front. These say it is held, shallower, wider, or done on one leg. */
const OTHER_SQUAT = /\b(band|bands|theraband|kg|dumbbells?|barbell|kettlebell|strap|towel|belt|ball|wall|chair|kursi|sit|sitting|seated|bench|box|stool|table|counter|sink|rail\w*|support\w*|hold on|holding|mini|half|partial|quarter|shallow|deep|full|sumo|wide|split|single|one leg|jump\w*|heels? (?:raised|up|lifted)|deewar|diwar|patti|sahara|pakad\w*|aadha)\b|कुर्सी|दीवार|बैंड|वज़न|वजन|सहार|पकड़|आधा|एक पैर|तौलि/iu
const SITTING = /\b(sit\w*|seated|chair|kursi|baith\w*)\b|कुर्सी|बैठ/iu
const LYING = /\b(lie|lying|supine|bed|let\w*)\b|लेट/iu

export function moveFor(e: Exercise): Move | null {
  if (!e.name) return null
  const name = normalise(e.name)
  const id = (Object.keys(NAMES) as MoveId[]).find((k) => NAMES[k].includes(name))
  if (!id) return null
  const said = [e.name, e.instruction_text, e.precautions_text, e.source_text].filter(Boolean).join(' ')
  if (id === 'squat') {
    // Both legs work, so most sheets name no side.
    const plain = said.replace(/body ?weight/gi, '')
    return (e.side && e.side !== 'both') || /\bweights?\b/i.test(plain) || OTHER_SQUAT.test(plain) || LYING.test(plain) ? null : { id, side: 'both' }
  }
  if (!e.side) return null
  if (OTHER_VERSION.test(said) || (id === 'heel_slide' ? SITTING : LYING).test(said)) return null
  // One leg works in the first two; both work in the last.
  if ((id === 'heel_raise') !== (e.side === 'both')) return null
  return { id, side: e.side }
}

/** The word on screen while the figure moves out and back. Kannada waits for a native speaker. */
export const MOVE_WORDS: Record<MoveId, Partial<Record<Lang, [out: string, back: string]>>> = {
  knee_extension: { 'hi-IN': ['सीधा कीजिए', 'नीचे लाइए'], 'en-IN': ['Straighten', 'Lower'] },
  heel_slide: { 'hi-IN': ['अपनी ओर', 'वापस'], 'en-IN': ['Slide in', 'Slide back'] },
  heel_raise: { 'hi-IN': ['उठाइए', 'नीचे लाइए'], 'en-IN': ['Lift', 'Lower'] },
  squat: { 'hi-IN': ['नीचे जाइए', 'ऊपर आइए'], 'en-IN': ['Go down', 'Come up'] },
}

const ease = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c < 0.5 ? 2 * c * c : 1 - (-2 * c + 2) ** 2 / 2 }
export { ease }

/** A slow example, for when nobody is being counted. 0 is the start position, 1 the end. */
export function demo(ms: number): number {
  const t = (ms % 8000) / 1000
  return t < 3 ? ease(t / 3) : t < 4 ? 1 : t < 7 ? 1 - ease((t - 4) / 3) : 0
}
