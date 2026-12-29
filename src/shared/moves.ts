import { tongueOf } from './tongues.ts'
import { normalise } from './plan.ts'
import type { Exercise, Lang } from './types.ts'

// Which exercises have a moving figure. A wrong picture is worse than none, so a
// figure is offered only for an exact name, and the user still has to say that it
// is what their physio showed them. Everything else shows the sheet's own words.

export type MoveId = 'knee_extension' | 'heel_slide' | 'heel_raise' | 'squat' | 'ankle_pump' | 'leg_raise' | 'knee_to_chest'
  | 'pelvic_tilt' | 'bridge' | 'cat_camel' | 'pendulum' | 'wall_walk' | 'blade_squeeze'
  | 'sit_to_stand' | 'calf_raise' | 'hamstring_curl' | 'quad_set' | 'knee_raise' | 'hip_abduction' | 'hip_extension' | 'bird_dog' | 'arm_raise' | 'neck_turn'
  | 'seated_march' | 'ankle_stretch' | 'neck_tilt' | 'neck_bend' | 'trunk_turn' | 'side_arm_raise' | 'arm_back' | 'elbow_bend' | 'rotate_out'
  | 'cross_arm' | 'mini_squat' | 'wall_pushup' | 'one_leg_stand' | 'calf_stretch' | 'side_bend' | 'both_knees' | 'leg_slide_out' | 'hamstring_stretch'
  | 'knee_rolls' | 'short_arc' | 'lying_arm_lift' | 'prone_leg_raise' | 'prone_hip_extension' | 'press_up' | 'side_leg_raise' | 'clamshell' | 'kneel_back'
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
  seated_march: ['seated march', 'seated marching', 'seated marches', 'seated hip marching', 'hip marching', 'chair march', 'chair marching', 'seated knee lift', 'seated knee lifts'],
  ankle_stretch: ['seated ankle stretch', 'ankle stretch'],
  neck_tilt: ['neck side bend', 'neck side bends', 'neck side tilt', 'neck side tilts', 'neck tilt', 'neck tilts', 'side neck tilt', 'neck side flexion', 'neck lateral flexion', 'cervical side flexion', 'cervical lateral flexion'],
  neck_bend: ['neck flexion', 'cervical flexion', 'neck forward bend', 'neck forward bends', 'chin to chest'],
  trunk_turn: ['upper body twist', 'seated trunk rotation', 'seated trunk rotations', 'seated trunk twist', 'seated twist', 'seated upper body twist'],
  side_arm_raise: ['side arm raise', 'side arm raises', 'lateral arm raise', 'lateral arm raises', 'lateral raise', 'lateral raises', 'shoulder abduction', 'standing shoulder abduction'],
  arm_back: ['shoulder extension', 'shoulder extensions', 'standing shoulder extension', 'backward arm raise', 'backward arm raises'],
  elbow_bend: ['elbow flexion', 'elbow bend', 'elbow bends', 'elbow flexion and extension', 'elbow bend and straighten'],
  rotate_out: ['shoulder external rotation', 'seated shoulder external rotation', 'external rotation of shoulder', 'shoulder outward rotation'],
  cross_arm: ['crossover arm stretch', 'cross body stretch', 'cross body arm stretch', 'cross body shoulder stretch', 'crossbody stretch'],
  mini_squat: ['mini squat', 'mini squats'],
  wall_pushup: ['wall push up', 'wall push ups', 'wall pushup', 'wall pushups', 'wall press up', 'wall press ups'],
  one_leg_stand: ['one leg stand', 'one leg stands', 'single leg stand', 'single leg stands', 'single leg stance', 'one leg balance', 'single leg balance'],
  calf_stretch: ['calf stretch', 'calf stretches', 'standing calf stretch', 'wall calf stretch', 'heel cord stretch'],
  side_bend: ['side bend', 'side bends', 'standing side bend', 'standing side bends', 'sideways bend', 'sideways bends', 'trunk side bend'],
  both_knees: ['double knee to chest', 'double knee to chest stretch', 'both knees to chest', 'knee hug', 'knee hugs'],
  leg_slide_out: ['supine hip abduction', 'lying hip abduction', 'hip abduction in lying', 'lying leg slide out', 'supine hip abduction slide'],
  hamstring_stretch: ['supine hamstring stretch', 'lying hamstring stretch', 'hamstring stretch lying', 'hamstring stretch in lying'],
  knee_rolls: ['knee rolls', 'knee roll', 'lower trunk rotation', 'lower trunk rotations', 'lumbar rotation', 'lumbar rotations', 'supine trunk rotation', 'knee rocks'],
  short_arc: ['short arc quad', 'short arc quads', 'short arc quadriceps', 'inner range quads', 'inner range quadriceps', 'terminal knee extension lying'],
  lying_arm_lift: ['assisted shoulder flexion', 'supine assisted shoulder flexion', 'active assisted shoulder flexion', 'lying arm lift', 'lying arm lifts'],
  prone_leg_raise: ['prone leg raise', 'prone leg raises', 'prone straight leg raise', 'prone straight leg raises'],
  prone_hip_extension: ['prone hip extension', 'prone hip extensions'],
  press_up: ['prone press up', 'prone press ups', 'mckenzie press up', 'mckenzie press ups', 'mckenzie extension', 'mckenzie extensions'],
  side_leg_raise: ['side lying hip abduction', 'side lying leg raise', 'side lying leg raises', 'sidelying hip abduction', 'side lying leg lift', 'side lying leg lifts'],
  clamshell: ['clamshell', 'clamshells', 'clam shell', 'clam shells', 'clam', 'clams', 'clam exercise'],
  kneel_back: ['kneeling back extension', 'kneeling back stretch', 'kneeling sit back'],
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
  seated_march: /\b(stand\w*|khad[ei]|lying|lie|let\w*|straight (?:leg|knee)|both (?:knees|legs)|dono)\b|खड़[ेी]|लेट|दोनों/iu,
  ankle_stretch: /\b(stand\w*|khad[ei]|lying|lie|let\w*|wall|circ\w*|gol|kneel\w*)\b|खड़[ेी]|लेट|गोल|दीवार/iu,
  neck_tilt: /\b(stand\w*|khad[ei]|lying|lie|let\w*|turn\w*|rotat\w*|circl\w*|roll\w*|gol|resist\w*|hands?|haath|push\w*|press\w*|chin|forward|backward)\b|खड़[ेी]|लेट|गोल|हाथ|घुमा|ठुड्डी/iu,
  neck_bend: /\b(stand\w*|khad[ei]|lying|lie|let\w*|turn\w*|rotat\w*|circl\w*|roll\w*|gol|resist\w*|hands?|haath|push\w*|press\w*|side\w*|backward|look up)\b|खड़[ेी]|लेट|गोल|हाथ|घुमा/iu,
  trunk_turn: /\b(stand\w*|khad[ei]|lying|lie|let\w*|floor|cross(?:ed)? (?:one |your )?legs?|bend\w*)\b|खड़[ेी]|लेट|ज़मीन/iu,
  side_arm_raise: /\b(sit\w*|seated|baith\w*|lying|lie|let\w*|wall|overhead|above|over (?:your |the )?head|ears?|elbows? bent|bend|bent|thumbs?|horizontal|(?:other|good) (?:hand|arm)|assist\w*)\b|बैठ|लेट|दीवार|सिर के ऊपर|कान/iu,
  arm_back: /\b(sit\w*|seated|baith\w*|lying|lie|let\w*|prone|stomach|wall|elbows? bent|bend|bent|(?:other|good) (?:hand|arm)|assist\w*|row\w*)\b|बैठ|लेट|दीवार|पेट के बल/iu,
  elbow_bend: /\b(sit\w*|seated|baith\w*|lying|lie|let\w*|wrist|rotat\w*|resist\w*|table|(?:other|good) (?:hand|arm)|assist\w*)\b|बैठ|लेट|कलाई|दूसरे हाथ/iu,
  rotate_out: /\b(stand\w*|khad[ei]|lying|lie|let\w*|abducted|90[- ]?\/90|wall|door\w*|(?:other|good) (?:hand|arm)|assist\w*|hold on|table|internal)\b|खड़[ेी]|लेट|दीवार|दरवाज़|दूसरे हाथ/iu,
  cross_arm: /\b(sit\w*|seated|baith\w*|lying|lie|let\w*|wall|behind|elbows? bent)\b|बैठ|लेट|दीवार|पीछे/iu,
  mini_squat: /\b(sit\w*|seated|baith\w*|lying|lie|let\w*|wall|single|one[- ]leg\w*|ek (?:pair|taang)|deep|step|jump\w*|wide|sumo)\b|बैठ|लेट|दीवार|एक पैर/iu,
  wall_pushup: /\b(sit\w*|seated|baith\w*|lying|lie|let\w*|single|one[- ](?:arm|hand)\w*|ek haath|corner|floor|knees|plus|clap\w*|wide)\b|बैठ|लेट|एक हाथ|कोने/iu,
  one_leg_stand: /\b(sit\w*|seated|baith\w*|lying|lie|let\w*|eyes? closed|close (?:your )?eyes|cushion|pillow|foam|squat\w*|hop\w*|arms? out|without (?:support|holding)|no support)\b|बैठ|लेट|आँखें? बंद|तकि|बिना सहारे/iu,
  calf_stretch: /\b(sit\w*|seated|baith\w*|lying|lie|let\w*|steps?|stairs?|both (?:legs|feet|knees)|dono|bend (?:the |your )?back knee|back knee bent|soleus)\b|बैठ|लेट|सीढ़|दोनों/iu,
  side_bend: /\b(sit\w*|seated|baith\w*|lying|lie|let\w*|arms? (?:up|over\w*)|overhead|over (?:your )?head|neck|wall|floor)\b|बैठ|लेट|सिर के ऊपर|गर्दन|दीवार/iu,
  both_knees: /\b(sit\w*|seated|baith\w*|stand\w*|khad[ei]|single|one (?:knee|leg)|ek|alternat\w*|side ?lying|rock\w*)\b|बैठ|खड़[ेी]|एक घुटन|एक पैर/iu,
  leg_slide_out: /\b(sit\w*|seated|baith\w*|stand\w*|khad[ei]|side ?lying|on (?:your|the) side|karwat|knees? bent|bend|both (?:legs|knees)|dono|lift\w*|uth\w*|pillow)\b|बैठ|खड़[ेी]|करवट|दोनों|उठा|तकि/iu,
  hamstring_stretch: /\b(sit\w*|seated|baith\w*|stand\w*|khad[ei]|wall|door\w*|both (?:legs|knees)|dono|side ?lying)\b|बैठ|खड़[ेी]|दीवार|दोनों/iu,
  knee_rolls: /\b(sit\w*|seated|baith\w*|stand\w*|khad[ei]|one (?:knee|leg)|ek (?:pair|taang|ghutn\w*)|feet (?:up|off)|side ?lying|legs? straight|cross\w*)\b|बैठ|खड़[ेी]|एक पैर|एक घुटन|करवट/iu,
  short_arc: /\b(sit\w*|seated|baith\w*|stand\w*|khad[ei]|both (?:legs|knees)|dono|prone)\b|बैठ|खड़[ेी]|दोनों/iu,
  lying_arm_lift: /\b(sit\w*|seated|baith\w*|stand\w*|khad[ei]|wall|table|side\w*|clasp\w*|cane|wand)\b|बैठ|खड़[ेी]|दीवार|बगल|डंडा/iu,
  prone_leg_raise: /\b(sit\w*|seated|baith\w*|stand\w*|khad[ei]|both (?:legs|knees)|dono|knees? bent|bend|supine|on (?:your|the) back|pillow|arms? (?:and|too))\b|बैठ|खड़[ेी]|दोनों|पीठ के बल|तकि/iu,
  prone_hip_extension: /\b(sit\w*|seated|baith\w*|stand\w*|khad[ei]|both (?:legs|knees)|dono|straight (?:leg|knee)|(?:leg|knee)s? straight|supine|edge|table)\b|बैठ|खड़[ेी]|दोनों|सीधा पैर|पैर सीधा/iu,
  press_up: /\b(sit\w*|seated|baith\w*|stand\w*|khad[ei]|elbows?|forearms?|wall|hips? (?:up|off)|lift (?:your )?hips?|side\w*)\b|बैठ|खड़[ेी]|कोहनी|दीवार/iu,
  side_leg_raise: /\b(sit\w*|seated|baith\w*|stand\w*|khad[ei]|both (?:legs|knees)|dono|circ\w*|gol|bottom leg (?:up|lift\w*)|lift (?:the |your )?(?:bottom|lower)|inner|adduct\w*)\b|बैठ|खड़[ेी]|दोनों|गोल/iu,
  clamshell: /\b(sit\w*|seated|baith\w*|stand\w*|khad[ei]|reverse|feet (?:up|off|raised|lifted)|lift (?:your )?feet|both knees up)\b|बैठ|खड़[ेी]|उल्टा/iu,
  kneel_back: /\b(seated|chair|kursi|stand\w*|khad[ei]|lying|lie|let\w*|arch\w*|one (?:arm|hand)|side\w*)\b|कुर्सी|खड़[ेी]|लेट/iu,
}
/** One arm or leg works, so the sheet has to say which. */
const ONE_SIDE: ReadonlySet<MoveId> = new Set(['pendulum', 'wall_walk', 'hamstring_curl', 'knee_raise', 'hip_abduction', 'hip_extension',
  'cross_arm', 'calf_stretch', 'leg_slide_out', 'hamstring_stretch', 'short_arc', 'lying_arm_lift', 'prone_leg_raise', 'prone_hip_extension', 'side_leg_raise', 'clamshell'])
/** These can be done with one or with both. The sheet still has to say. */
const ONE_OR_BOTH: ReadonlySet<MoveId> = new Set(['quad_set', 'arm_raise', 'ankle_stretch', 'side_arm_raise', 'arm_back', 'elbow_bend', 'rotate_out'])
/** Drawn first to one side and then to the other, unless the sheet names a side. */
const BOTH_IN_TURN: ReadonlySet<MoveId> = new Set(['bird_dog', 'neck_turn', 'seated_march', 'neck_tilt', 'trunk_turn', 'one_leg_stand', 'side_bend', 'knee_rolls'])
export const inTurn = (m: Move) => m.side === 'both' && BOTH_IN_TURN.has(m.id)
/** Often done lying down or seated under the same name, so the sheet has to say that it is done standing. */
const MUST_STAND: ReadonlySet<MoveId> = new Set(['calf_raise', 'hamstring_curl', 'knee_raise', 'hip_abduction', 'hip_extension'])
const STANDING = /\b(stand\w*|khad[ei]\w*)\b|खड़[ेी]/iu
/** Shown from close by, so the picture fades out at the waist. */
export const CLOSE_UP: ReadonlySet<MoveId> = new Set(['blade_squeeze', 'neck_turn', 'neck_tilt', 'neck_bend'])
/** Lying on the back is drawn with nothing under the legs. */
const OTHER_LYING = /\b(side ?lying|on (?:your|the) side|karwat|stomach|pillow|takiya|cushion|roll|raised|elevated|circles?|rotat\w*|gol)\b|करवट|पेट के बल|तकि|गोल/iu
/** Ankle pumps may use both feet. The other lying exercises are drawn one leg at a time. */
const BOTH_AT_ONCE = /\b(double|both (?:knees|legs)|dono (?:ghutn\w*|pair))\b|दोनों (?:घुटन|पैर)/iu
const SITTING = /\b(sit\w*|seated|chair|kursi|baith\w*)\b|कुर्सी|बैठ/iu
const LYING = /\b(lie|lying|supine|bed|let\w*)\b|लेट/iu

export const ON_BACK: ReadonlySet<MoveId> = new Set(['heel_slide', 'ankle_pump', 'leg_raise', 'knee_to_chest', 'pelvic_tilt', 'bridge', 'quad_set',
  'both_knees', 'leg_slide_out', 'hamstring_stretch', 'knee_rolls', 'short_arc', 'lying_arm_lift'])
export const ON_FRONT: ReadonlySet<MoveId> = new Set(['prone_leg_raise', 'prone_hip_extension', 'press_up'])
export const ON_SIDE: ReadonlySet<MoveId> = new Set(['side_leg_raise', 'clamshell'])

export function moveFor(e: Exercise): Move | null {
  if (!e.name) return null
  const name = normalise(e.name)
  const id = (Object.keys(NAMES) as MoveId[]).find((k) => NAMES[k].includes(name))
  if (!id) return null
  const said = [e.name, e.instruction_text, e.precautions_text, e.source_text].filter(Boolean).join(' ')
  const wrong = NOT_OURS[id]
  if (wrong) {
    // The guide itself has a rolled towel under this knee.
    const kit = id === 'short_arc' ? said.replace(/\b(rolled?|roll|towel|tauliya)\b|तौलि\S*/giu, '') : id === 'knee_rolls' ? said.replace(/\broll\b/gi, '') : said
    if (KIT.test(kit) || wrong.test(said)) return null
    // "Left leg" could mean the one that stands or the one that lifts.
    if (id === 'one_leg_stand' && e.side && e.side !== 'both') return null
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

/** Both at the same moment, which is not what we drew for one side. */
const TOGETHER = /\b(together|at (?:the same time|once)|same time|simultaneous\w*|ek ?saath)\b|एक साथ/iu
/**
 * The figure to show. Left and right are the same movement, so when the sheet gives no side, or both sides one after the
 * other, one of them is shown, and `example` says that the side is ours. Nothing is counted from it.
 * A side named for an exercise that uses both legs is the one-legged version, which is another and a harder exercise. That
 * still gets no figure, and neither does one with a band, or lying down instead of standing.
 */
export function demoFor(e: Exercise): (Move & { example?: true }) | null {
  const own = moveFor(e)
  if (own) return own
  if (e.side === 'left' || e.side === 'right') return null
  const said = [e.name, e.instruction_text, e.precautions_text, e.source_text].filter(Boolean).join(' ')
  if (e.side === 'both' && (TOGETHER.test(said) || BOTH_AT_ONCE.test(said))) return null
  for (const side of ['right', 'both'] as const) { const move = moveFor({ ...e, side }); if (move) return { ...move, example: true } }
  return null
}

/** The word on screen while the figure moves out and back. The other languages come from tongues.ts. */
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
  seated_march: { 'hi-IN': ['घुटना उठाइए', 'नीचे लाइए'], 'en-IN': ['Lift knee', 'Lower'] },
  ankle_stretch: { 'hi-IN': ['पंजे अपनी ओर', 'पंजे आगे'], 'en-IN': ['Toes up', 'Toes away'] },
  neck_tilt: { 'hi-IN': ['सिर झुकाइए', 'सीधा कीजिए'], 'en-IN': ['Tilt', 'Back to middle'] },
  neck_bend: { 'hi-IN': ['ठुड्डी नीचे', 'सिर सीधा'], 'en-IN': ['Chin down', 'Head up'] },
  trunk_turn: { 'hi-IN': ['शरीर घुमाइए', 'सामने लाइए'], 'en-IN': ['Turn', 'Back to front'] },
  side_arm_raise: { 'hi-IN': ['हाथ बाहर उठाइए', 'नीचे लाइए'], 'en-IN': ['Raise', 'Lower'] },
  arm_back: { 'hi-IN': ['हाथ पीछे', 'वापस लाइए'], 'en-IN': ['Arm back', 'Return'] },
  elbow_bend: { 'hi-IN': ['कोहनी मोड़िए', 'नीचे लाइए'], 'en-IN': ['Bend', 'Straighten'] },
  rotate_out: { 'hi-IN': ['हाथ बाहर घुमाइए', 'वापस लाइए'], 'en-IN': ['Turn out', 'Return'] },
  cross_arm: { 'hi-IN': ['सीने के पार', 'वापस लाइए'], 'en-IN': ['Across', 'Release'] },
  mini_squat: { 'hi-IN': ['थोड़ा नीचे', 'ऊपर आइए'], 'en-IN': ['Small bend', 'Come up'] },
  wall_pushup: { 'hi-IN': ['दीवार की ओर', 'पीछे धकेलिए'], 'en-IN': ['Bend in', 'Push back'] },
  one_leg_stand: { 'hi-IN': ['एक पैर उठाइए', 'पैर नीचे'], 'en-IN': ['Lift one foot', 'Foot down'] },
  calf_stretch: { 'hi-IN': ['आगे झुकिए', 'वापस आइए'], 'en-IN': ['Lean in', 'Ease back'] },
  side_bend: { 'hi-IN': ['बगल में झुकिए', 'सीधे आइए'], 'en-IN': ['Bend sideways', 'Come up'] },
  both_knees: { 'hi-IN': ['छाती की ओर', 'वापस'], 'en-IN': ['Bring in', 'Lower'] },
  leg_slide_out: { 'hi-IN': ['पैर बाहर', 'वापस लाइए'], 'en-IN': ['Slide out', 'Slide back'] },
  hamstring_stretch: { 'hi-IN': ['घुटना सीधा', 'मोड़िए'], 'en-IN': ['Straighten', 'Bend'] },
  knee_rolls: { 'hi-IN': ['घुटने एक ओर', 'बीच में लाइए'], 'en-IN': ['Roll over', 'Back to middle'] },
  short_arc: { 'hi-IN': ['घुटना सीधा', 'नीचे लाइए'], 'en-IN': ['Straighten', 'Lower'] },
  lying_arm_lift: { 'hi-IN': ['हाथ ऊपर', 'नीचे लाइए'], 'en-IN': ['Lift', 'Lower'] },
  prone_leg_raise: { 'hi-IN': ['पैर उठाइए', 'नीचे लाइए'], 'en-IN': ['Lift', 'Lower'] },
  prone_hip_extension: { 'hi-IN': ['जाँघ उठाइए', 'नीचे लाइए'], 'en-IN': ['Lift thigh', 'Lower'] },
  press_up: { 'hi-IN': ['छाती उठाइए', 'नीचे आइए'], 'en-IN': ['Press up', 'Lower'] },
  side_leg_raise: { 'hi-IN': ['पैर ऊपर', 'नीचे लाइए'], 'en-IN': ['Lift', 'Lower'] },
  clamshell: { 'hi-IN': ['घुटना खोलिए', 'बंद कीजिए'], 'en-IN': ['Open', 'Close'] },
  kneel_back: { 'hi-IN': ['पीछे जाइए', 'आगे आइए'], 'en-IN': ['Sit back', 'Come forward'] },
}

/**
 * Whether published guides hold the end position, and for how many seconds. Sources are in docs/MOVEMENTS.md.
 * 'none': the guide has no hold. null: no guide we have read says. This is only a hint next to an empty box:
 * the sheet decides, and a number is never filled in.
 */
export const HOLDS: Record<MoveId, 'none' | string | null> = {
  sit_to_stand: 'none', calf_raise: 'none', ankle_pump: 'none', pendulum: 'none', wall_walk: 'none', arm_raise: 'none', hip_abduction: 'none', mini_squat: 'none', heel_slide: 'none', seated_march: 'none', ankle_stretch: 'none', wall_pushup: 'none', short_arc: 'none', lying_arm_lift: 'none', leg_slide_out: 'none', arm_back: 'none', pelvic_tilt: 'none', prone_hip_extension: 'none',
  neck_turn: '5', quad_set: '5–10', leg_raise: '5', squat: '5', hamstring_curl: '5', knee_to_chest: '5', knee_extension: '5', bridge: '15', bird_dog: '15', blade_squeeze: '10', cat_camel: '3–5', knee_rolls: '3–5', knee_raise: '2–3', hip_extension: '2–3', trunk_turn: '5', neck_tilt: '5', side_bend: '2', one_leg_stand: '5–10', cross_arm: '30', elbow_bend: '2', both_knees: '5–10', hamstring_stretch: '30–60', prone_leg_raise: '5', calf_stretch: '30', side_leg_raise: '5', clamshell: '5', kneel_back: '5',
  heel_raise: null, neck_bend: null, side_arm_raise: null, rotate_out: null, press_up: null,
}

/** The speed of an unhurried human movement: no sudden start or stop (the minimum-jerk curve). */
const ease = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c ** 3 * (10 - 15 * c + 6 * c * c) }
export { ease }

/** A slow example, for when nobody is being counted. 0 is the start position, 1 the end. */
export function demo(ms: number): number {
  const t = (ms % 8000) / 1000
  return t < 3 ? ease(t / 3) : t < 4 ? 1 : t < 7 ? 1 - ease((t - 4) / 3) : 0
}

/** The two words that pace this movement, or undefined where the language has none. */
export function moveWords(id: MoveId, lang: Lang): [out: string, back: string] | undefined {
  const own = tongueOf(lang)?.move, out = own?.[`${id}.0`], back = own?.[`${id}.1`]
  return MOVE_WORDS[id][lang] ?? (out && back ? [out, back] : undefined)
}
