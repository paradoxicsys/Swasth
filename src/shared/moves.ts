import { normalise } from './plan.ts'
import type { Exercise, Lang } from './types.ts'

// Which exercises have a moving figure. A wrong picture is worse than none, so a
// figure is offered only for an exact name, and the user still has to say that it
// is what their physio showed them. Everything else shows the sheet's own words.

export type MoveId = 'knee_extension' | 'heel_slide' | 'heel_raise' | 'squat' | 'ankle_pump' | 'leg_raise' | 'knee_to_chest'
  | 'pelvic_tilt' | 'bridge' | 'cat_camel' | 'pendulum' | 'wall_walk' | 'blade_squeeze'
  | 'sit_to_stand' | 'calf_raise' | 'hamstring_curl' | 'quad_set' | 'knee_raise' | 'hip_abduction' | 'hip_extension' | 'bird_dog' | 'arm_raise' | 'neck_turn'
export interface Move { id: MoveId; side: 'left' | 'right' | 'both' }

const NAMES: Record<MoveId, string[]> = {
  knee_extension: ['seated knee extension', 'seated knee extensions', 'sitting knee extension'],
  heel_slide: ['heel slide', 'heel slides'],
  heel_raise: ['seated heel raise', 'seated heel raises', 'seated calf raise', 'seated calf raises'],
  squat: ['squat', 'squats', 'bodyweight squat', 'bodyweight squats', 'body weight squat', 'body weight squats', 'स्क्वाट', 'स्क्वाट्स'],
  ankle_pump: ['ankle pump', 'ankle pumps'],
  leg_raise: ['straight leg raise', 'straight leg raises', 'straight leg raising', 'slr', 'seedha pair uthana'],
  knee_to_chest: ['knee to chest', 'single knee to chest', 'knee to chest stretch', 'single knee to chest stretch'],
  pelvic_tilt: ['pelvic tilt', 'pelvic tilts', 'posterior pelvic tilt', 'posterior pelvic tilts'],
  bridge: ['bridge', 'bridges', 'bridging', 'glute bridge', 'glute bridges', 'hip bridge', 'hip bridges'],
  cat_camel: ['cat camel', 'cat and camel', 'cat-camel', 'cat cow', 'cat-cow', 'cat and cow'],
  pendulum: ['pendulum', 'pendulums', 'pendulum exercise', 'pendulum exercises', 'pendulum swing', 'pendulum swings', 'shoulder pendulum'],
  wall_walk: ['wall walk', 'wall walks', 'finger wall walk', 'finger walk', 'finger walks', 'wall climb', 'finger wall climb'],
  blade_squeeze: ['scap squeeze', 'scap squeezes', 'scapular squeeze', 'scapular squeezes', 'shoulder blade squeeze', 'shoulder blade squeezes', 'scapular retraction'],
  sit_to_stand: ['sit to stand', 'sit to stands', 'chair stand', 'chair stands', 'chair rise', 'chair rises'],
  calf_raise: ['standing calf raise', 'standing calf raises', 'standing heel raise', 'standing heel raises', 'calf raise', 'calf raises', 'heel raise', 'heel raises'],
  hamstring_curl: ['standing hamstring curl', 'standing hamstring curls', 'hamstring curl', 'hamstring curls', 'standing knee flexion'],
  quad_set: ['quad set', 'quad sets', 'quadriceps set', 'quadriceps sets', 'static quads', 'static quadriceps', 'static quadriceps contraction'],
  knee_raise: ['standing knee raise', 'standing knee raises', 'standing hip flexion', 'knee raise', 'knee raises'],
  hip_abduction: ['standing hip abduction', 'hip abduction', 'standing side leg raise', 'standing side leg raises', 'sideways leg lift', 'sideways leg lifts'],
  hip_extension: ['standing hip extension', 'standing hip extensions', 'hip extension', 'hip extensions'],
  bird_dog: ['bird dog', 'bird dogs'],
  arm_raise: ['forward arm raise', 'forward arm raises', 'front arm raise', 'front arm raises', 'shoulder flexion', 'standing shoulder flexion'],
  neck_turn: ['neck rotation', 'neck rotations', 'cervical rotation', 'cervical rotations', 'neck turn', 'neck turns', 'head turn', 'head turns'],
}
/** Anything here means the sheet describes a different version from the one we drew. "Band karna" is Hindi for stopping. */
const OTHER_VERSION = /\b(stand\w*|band(?! kar)|bands|theraband|weights?|kg|dumbbells?|strap|towel|belt|ball|wall|prone|khade|khadi|patti)\b|खड़े|खड़ी|बैंड|वज़न|वजन|तौलि/iu
/** We drew a plain squat with the arms in front. These say it is held, shallower, wider, or done on one leg. */
const OTHER_SQUAT = /\b(band(?! kar)|bands|theraband|kg|dumbbells?|barbell|kettlebell|strap|towel|belt|ball|wall|chair|kursi|sit|sitting|seated|bench|box|stool|table|counter|sink|rail\w*|support\w*|hold on|holding|mini|half|partial|quarter|shallow|deep|full|sumo|wide|split|single|one leg|jump\w*|heels? (?:raised|up|lifted)|deewar|diwar|patti|sahara|pakad\w*|aadha)\b|कुर्सी|दीवार|बैंड|वज़न|वजन|सहार|पकड़|आधा|एक पैर|तौलि/iu
/** For the back and shoulder movements, which may well be done standing or at a wall. */
const KIT = /\b(band(?! kar)|bands|theraband|tubing|weights?|kg|dumbbells?|bottle|strap|towel|belt|ball|roll|stick|pulley|patti)\b|बैंड|वज़न|वजन|तौलि|बोतल/iu
/** What each of them must not say, because it would be a version we have not drawn. */
const NOT_OURS: Partial<Record<MoveId, RegExp>> = {
  pelvic_tilt: /\b(sit\w*|seated|chair|kursi|baith\w*|stand\w*|khad[ei]|wall|side ?lying|prone|kneel\w*|anterior)\b|कुर्सी|बैठ|खड़[ेी]|दीवार|करवट/iu,
  bridge: /\b(single|one[- ]leg\w*|ek (?:pair|taang)|march\w*|lift (?:one|your) (?:leg|foot)|side|raised|elevated|step|chair|kursi|arms? (?:crossed|up))\b|एक पैर|कुर्सी|करवट/iu,
  cat_camel: /\b(sit\w*|seated|chair|kursi|baith\w*|stand\w*|khad[ei])\b|कुर्सी|बैठ|खड़[ेी]/iu,
  pendulum: /\b(circ\w*|clockwise|anticlockwise|gol|side[- ](?:to|2)[- ]side|sideways|across|sit\w*|seated|lying|prone)\b|गोल|बैठ|लेट/iu,
  wall_walk: /\b(side\w*|abduction|both (?:arms|hands)|dono|back to|slide|sit\w*|seated)\b|करवट|बगल|दोनों|बैठ/iu,
  blade_squeeze: /\b(sit\w*|seated|chair|kursi|baith\w*|lying|lie|prone|wall|row\w*|let\w*|elbows? (?:up|high|out|bent)|bend (?:your )?elbows?|hands? behind)\b|कुर्सी|बैठ|लेट|दीवार|कोहनी/iu,
  sit_to_stand: /\b(single|one[- ]leg\w*|ek (?:pair|taang)|arm ?rests?|push\w*|hands? on|us(?:e|ing) (?:your |both |the )?(?:hands?|arms?)|with (?:your |both )?(?:hands|arms) (?:on|for)|ha+th(?:on?)? (?:se|ka|ke)|walker|lying|lie|let\w*|squat\w*)\b|एक पैर|हाथ|लेट/iu,
  calf_raise: /\b(sit\w*|seated|baith\w*|lying|lie|let\w*|single|one[- ](?:leg|foot)\w*|(?:other|one|unaffected) foot|ek pair|steps?|stairs?|sidhi\w*|bent|bend|ben[dt]\w* knees?|toes? (?:up|raise\w*))\b|बैठ|लेट|एक पैर|सीढ़/iu,
  hamstring_curl: /\b(sit\w*|seated|baith\w*|lying|lie|let\w*|prone|stomach|bridge|slid\w*|machine)\b|बैठ|लेट|पेट के बल/iu,
  quad_set: /\b(sit\w*|seated|baith\w*|stand\w*|khad[ei]|prone|side ?lying|pillow|takiya|cushion|lift\w*|uth\w*|bent|bend)\b|बैठ|खड़[ेी]|तकि|उठा/iu,
  knee_raise: /\b(sit\w*|seated|baith\w*|lying|lie|let\w*|chest|march\w*|alternat\w*|straight (?:leg|knee)|knee straight)\b|बैठ|लेट|छाती|सीन/iu,
  hip_abduction: /\b(sit\w*|seated|baith\w*|lying|lie|let\w*|on (?:your|the) side|karwat|clam\w*|circl\w*|knees? bent|bend)\b|बैठ|लेट|करवट/iu,
  hip_extension: /\b(sit\w*|seated|baith\w*|lying|lie|let\w*|prone|stomach|kneel\w*|all fours|knees? bent|bend|bridge)\b|बैठ|लेट|पेट के बल/iu,
  bird_dog: /\b(sit\w*|seated|stand\w*|khad[ei]|lying|prone|(?:arm|leg)s? only|only (?:the )?(?:arm|leg)s?|just (?:the )?(?:arm|leg)s?|elbows?|knee to)\b|बैठ|खड़[ेी]|कोहनी|सिर्फ़/iu,
  arm_raise: /\b(sit\w*|seated|baith\w*|lying|lie|let\w*|wall|deewar|table|side\w*|abduct\w*|other (?:hand|arm)|good (?:hand|arm)|assist\w*|clasp\w*|elbows? bent|bend)\b|बैठ|लेट|दीवार|दूसरे हाथ|बगल/iu,
  neck_turn: /\b(stand\w*|khad[ei]|lying|lie|let\w*|tilt\w*|side ?bend\w*|ear to|chin (?:down|up|to (?:your )?chest)|circl\w*|roll\w*|gol|resist\w*|hands?|haath|push\w*|press\w*)\b|खड़[ेी]|लेट|गोल|हाथ|झुका/iu,
}
/** One arm or leg works, so the sheet has to say which. */
const ONE_SIDE: ReadonlySet<MoveId> = new Set(['pendulum', 'wall_walk', 'hamstring_curl', 'knee_raise', 'hip_abduction', 'hip_extension'])
/** These can be done with one or with both. The sheet still has to say. */
const ONE_OR_BOTH: ReadonlySet<MoveId> = new Set(['quad_set', 'arm_raise'])
/** Drawn first to one side and then to the other, unless the sheet names a side. */
const BOTH_IN_TURN: ReadonlySet<MoveId> = new Set(['bird_dog', 'neck_turn'])
export const inTurn = (m: Move) => m.side === 'both' && BOTH_IN_TURN.has(m.id)
/** Often done lying down or seated under the same name, so the sheet has to say that it is done standing. */
const MUST_STAND: ReadonlySet<MoveId> = new Set(['calf_raise', 'hamstring_curl', 'knee_raise', 'hip_abduction', 'hip_extension'])
const STANDING = /\b(stand\w*|khad[ei]\w*)\b|खड़[ेी]/iu
/** Shown from close by, so the picture fades out at the waist. */
export const CLOSE_UP: ReadonlySet<MoveId> = new Set(['blade_squeeze', 'neck_turn'])
/** Lying on the back is drawn with nothing under the legs. */
const OTHER_LYING = /\b(side ?lying|on (?:your|the) side|karwat|stomach|pillow|takiya|cushion|roll|raised|elevated|circles?|rotat\w*|gol)\b|करवट|पेट के बल|तकि|गोल/iu
/** Ankle pumps may use both feet. The other lying exercises are drawn one leg at a time. */
const BOTH_AT_ONCE = /\b(double|both (?:knees|legs)|dono (?:ghutn\w*|pair))\b|दोनों (?:घुटन|पैर)/iu
const SITTING = /\b(sit\w*|seated|chair|kursi|baith\w*)\b|कुर्सी|बैठ/iu
const LYING = /\b(lie|lying|supine|bed|let\w*)\b|लेट/iu

export const ON_BACK: ReadonlySet<MoveId> = new Set(['heel_slide', 'ankle_pump', 'leg_raise', 'knee_to_chest', 'pelvic_tilt', 'bridge', 'quad_set'])

export function moveFor(e: Exercise): Move | null {
  if (!e.name) return null
  const name = normalise(e.name)
  const id = (Object.keys(NAMES) as MoveId[]).find((k) => NAMES[k].includes(name))
  if (!id) return null
  const said = [e.name, e.instruction_text, e.precautions_text, e.source_text].filter(Boolean).join(' ')
  const wrong = NOT_OURS[id]
  if (wrong) {
    if (KIT.test(said) || wrong.test(said)) return null
    if (MUST_STAND.has(id) && !STANDING.test(said)) return null
    if (ONE_OR_BOTH.has(id)) return e.side ? { id, side: e.side } : null
    if (BOTH_IN_TURN.has(id)) return { id, side: e.side ?? 'both' }
    if (ONE_SIDE.has(id)) return e.side === 'left' || e.side === 'right' ? { id, side: e.side } : null
    return e.side && e.side !== 'both' ? null : { id, side: 'both' }
  }
  if (id === 'squat') {
    // Both legs work, so most sheets name no side.
    const plain = said.replace(/body ?weight/gi, '')
    return (e.side && e.side !== 'both') || /\bweights?\b/i.test(plain) || OTHER_SQUAT.test(plain) || LYING.test(plain) ? null : { id, side: 'both' }
  }
  if (!e.side) return null
  if (OTHER_VERSION.test(said) || (ON_BACK.has(id) ? SITTING : LYING).test(said)) return null
  if (ON_BACK.has(id) && id !== 'heel_slide' && (OTHER_LYING.test(said) || (id !== 'ankle_pump' && BOTH_AT_ONCE.test(said)))) return null
  // Ankle pumps can be one foot or both. Heel raises use both legs, and the rest use one.
  if (id !== 'ankle_pump' && (id === 'heel_raise') !== (e.side === 'both')) return null
  return { id, side: e.side }
}

/** The word on screen while the figure moves out and back. Kannada waits for a native speaker. */
export const MOVE_WORDS: Record<MoveId, Partial<Record<Lang, [out: string, back: string]>>> = {
  knee_extension: { 'hi-IN': ['सीधा कीजिए', 'नीचे लाइए'], 'en-IN': ['Straighten', 'Lower'] },
  heel_slide: { 'hi-IN': ['अपनी ओर', 'वापस'], 'en-IN': ['Slide in', 'Slide back'] },
  heel_raise: { 'hi-IN': ['उठाइए', 'नीचे लाइए'], 'en-IN': ['Lift', 'Lower'] },
  squat: { 'hi-IN': ['नीचे जाइए', 'ऊपर आइए'], 'en-IN': ['Go down', 'Come up'] },
  ankle_pump: { 'hi-IN': ['पंजे अपनी ओर', 'पंजे आगे'], 'en-IN': ['Toes up', 'Toes down'] },
  leg_raise: { 'hi-IN': ['उठाइए', 'नीचे लाइए'], 'en-IN': ['Lift', 'Lower'] },
  knee_to_chest: { 'hi-IN': ['छाती की ओर', 'वापस'], 'en-IN': ['Bring in', 'Lower'] },
  pelvic_tilt: { 'hi-IN': ['कमर दबाइए', 'ढीला छोड़िए'], 'en-IN': ['Press down', 'Relax'] },
  bridge: { 'hi-IN': ['कूल्हे उठाइए', 'नीचे लाइए'], 'en-IN': ['Lift hips', 'Lower'] },
  cat_camel: { 'hi-IN': ['पीठ ऊपर', 'वापस नीचे'], 'en-IN': ['Round up', 'Relax down'] },
  pendulum: { 'hi-IN': ['आगे', 'पीछे'], 'en-IN': ['Forward', 'Back'] },
  wall_walk: { 'hi-IN': ['ऊपर चढ़ाइए', 'नीचे लाइए'], 'en-IN': ['Walk up', 'Walk down'] },
  blade_squeeze: { 'hi-IN': ['पीछे मिलाइए', 'ढीला छोड़िए'], 'en-IN': ['Squeeze', 'Relax'] },
  sit_to_stand: { 'hi-IN': ['खड़े होइए', 'धीरे बैठिए'], 'en-IN': ['Stand up', 'Sit down'] },
  calf_raise: { 'hi-IN': ['एड़ियाँ उठाइए', 'नीचे लाइए'], 'en-IN': ['Lift heels', 'Lower'] },
  hamstring_curl: { 'hi-IN': ['एड़ी पीछे उठाइए', 'नीचे लाइए'], 'en-IN': ['Bend', 'Lower'] },
  quad_set: { 'hi-IN': ['जाँघ कसिए', 'ढीला छोड़िए'], 'en-IN': ['Tighten', 'Relax'] },
  knee_raise: { 'hi-IN': ['घुटना उठाइए', 'नीचे लाइए'], 'en-IN': ['Lift knee', 'Lower'] },
  hip_abduction: { 'hi-IN': ['बाहर की ओर', 'वापस लाइए'], 'en-IN': ['Out to the side', 'Back in'] },
  hip_extension: { 'hi-IN': ['पीछे ले जाइए', 'वापस लाइए'], 'en-IN': ['Leg back', 'Return'] },
  bird_dog: { 'hi-IN': ['हाथ और पैर सीधे', 'वापस लाइए'], 'en-IN': ['Reach out', 'Return'] },
  arm_raise: { 'hi-IN': ['हाथ ऊपर', 'नीचे लाइए'], 'en-IN': ['Raise', 'Lower'] },
  neck_turn: { 'hi-IN': ['सिर घुमाइए', 'सामने लाइए'], 'en-IN': ['Turn', 'Back to front'] },
}

/** The speed of an unhurried human movement: no sudden start or stop (the minimum-jerk curve). */
const ease = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c ** 3 * (10 - 15 * c + 6 * c * c) }
export { ease }

/** A slow example, for when nobody is being counted. 0 is the start position, 1 the end. */
export function demo(ms: number): number {
  const t = (ms % 8000) / 1000
  return t < 3 ? ease(t / 3) : t < 4 ? 1 : t < 7 ? 1 - ease((t - 4) / 3) : 0
}
