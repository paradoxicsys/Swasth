import { moveFor, type Move, type MoveId } from './moves.ts'
import { tongueOf } from './tongues.ts'
import type { Exercise, Lang } from './types.ts'

/** Every movement we have drawn. The names are the ones moveFor() recognises. */
export type Part = 'Knee and leg' | 'Hip' | 'Back and spine' | 'Shoulder' | 'Neck'
export const LIBRARY: { name: string; id: MoveId; side: Move['side']; part?: Part }[] = [
  { name: 'Seated knee extension', id: 'knee_extension', side: 'right' },
  { name: 'Straight leg raise', id: 'leg_raise', side: 'right' },
  { name: 'Heel slides', id: 'heel_slide', side: 'right' },
  { name: 'Squats', id: 'squat', side: 'both' },
  { name: 'Knee to chest', id: 'knee_to_chest', side: 'right', part: 'Back and spine' },
  { name: 'Ankle pumps', id: 'ankle_pump', side: 'both' },
  { name: 'Seated heel raises', id: 'heel_raise', side: 'both' },
  { name: 'Pelvic tilt', id: 'pelvic_tilt', side: 'both', part: 'Back and spine' },
  { name: 'Bridge', id: 'bridge', side: 'both', part: 'Back and spine' },
  { name: 'Cat camel', id: 'cat_camel', side: 'both', part: 'Back and spine' },
  { name: 'Pendulum', id: 'pendulum', side: 'right', part: 'Shoulder' },
  { name: 'Wall walk', id: 'wall_walk', side: 'right', part: 'Shoulder' },
  { name: 'Shoulder blade squeeze', id: 'blade_squeeze', side: 'both', part: 'Shoulder' },
  { name: 'Sit to stand', id: 'sit_to_stand', side: 'both' },
  { name: 'Quad set', id: 'quad_set', side: 'right' },
  { name: 'Standing hamstring curl', id: 'hamstring_curl', side: 'right' },
  { name: 'Standing calf raises', id: 'calf_raise', side: 'both' },
  { name: 'Standing knee raise', id: 'knee_raise', side: 'right', part: 'Hip' },
  { name: 'Standing hip abduction', id: 'hip_abduction', side: 'right', part: 'Hip' },
  { name: 'Standing hip extension', id: 'hip_extension', side: 'right', part: 'Hip' },
  { name: 'Bird dog', id: 'bird_dog', side: 'both', part: 'Back and spine' },
  { name: 'Forward arm raise', id: 'arm_raise', side: 'right', part: 'Shoulder' },
  { name: 'Neck rotation', id: 'neck_turn', side: 'both', part: 'Neck' },
  { name: 'Seated marching', id: 'seated_march', side: 'both', part: 'Hip' },
  { name: 'Seated ankle stretch', id: 'ankle_stretch', side: 'right' },
  { name: 'Neck side bend', id: 'neck_tilt', side: 'both', part: 'Neck' },
  { name: 'Neck flexion', id: 'neck_bend', side: 'both', part: 'Neck' },
  { name: 'Upper body twist', id: 'trunk_turn', side: 'both', part: 'Back and spine' },
  { name: 'Side arm raise', id: 'side_arm_raise', side: 'right', part: 'Shoulder' },
  { name: 'Shoulder extension', id: 'arm_back', side: 'right', part: 'Shoulder' },
  { name: 'Elbow bend', id: 'elbow_bend', side: 'right', part: 'Shoulder' },
  { name: 'Shoulder external rotation', id: 'rotate_out', side: 'right', part: 'Shoulder' },
  { name: 'Crossover arm stretch', id: 'cross_arm', side: 'right', part: 'Shoulder' },
  { name: 'Mini squats', id: 'mini_squat', side: 'both' },
  { name: 'Wall push ups', id: 'wall_pushup', side: 'both', part: 'Shoulder' },
  { name: 'One leg stand', id: 'one_leg_stand', side: 'both', part: 'Hip' },
  { name: 'Calf stretch', id: 'calf_stretch', side: 'right' },
  { name: 'Side bends', id: 'side_bend', side: 'both', part: 'Back and spine' },
  { name: 'Double knee to chest', id: 'both_knees', side: 'both', part: 'Back and spine' },
  { name: 'Lying hip abduction', id: 'leg_slide_out', side: 'right', part: 'Hip' },
  { name: 'Lying hamstring stretch', id: 'hamstring_stretch', side: 'right' },
  { name: 'Knee rolls', id: 'knee_rolls', side: 'both', part: 'Back and spine' },
  { name: 'Short arc quads', id: 'short_arc', side: 'right' },
  { name: 'Assisted shoulder flexion', id: 'lying_arm_lift', side: 'right', part: 'Shoulder' },
  { name: 'Prone leg raise', id: 'prone_leg_raise', side: 'right', part: 'Hip' },
  { name: 'Prone hip extension', id: 'prone_hip_extension', side: 'right', part: 'Hip' },
  { name: 'Prone press up', id: 'press_up', side: 'both', part: 'Back and spine' },
  { name: 'Side lying leg raise', id: 'side_leg_raise', side: 'right', part: 'Hip' },
  { name: 'Clamshell', id: 'clamshell', side: 'right', part: 'Hip' },
  { name: 'Kneeling back stretch', id: 'kneel_back', side: 'both', part: 'Back and spine' },
]

/** The other languages have these in src/shared/tongues, next to their screens. */
export const HINDI_NAMES: Record<string, string> = {
  'Seated knee extension': 'बैठकर घुटना सीधा करना', 'Straight leg raise': 'सीधा पैर उठाना', 'Heel slides': 'एड़ी खिसकाना',
  Squats: 'स्क्वाट', 'Knee to chest': 'घुटना छाती तक', 'Ankle pumps': 'पंजे ऊपर-नीचे',
  'Seated heel raises': 'बैठकर एड़ियाँ उठाना', 'Pelvic tilt': 'कमर फ़र्श पर दबाना', Bridge: 'कूल्हे उठाना (ब्रिज)',
  'Cat camel': 'पीठ गोल करना (कैट कैमल)', Pendulum: 'हाथ झुलाना (पेंडुलम)', 'Wall walk': 'दीवार पर उँगलियाँ चलाना',
  'Shoulder blade squeeze': 'कंधे की हड्डियाँ पीछे मिलाना', 'Sit to stand': 'कुर्सी से उठना-बैठना', 'Quad set': 'जाँघ कसना',
  'Standing hamstring curl': 'खड़े होकर एड़ी पीछे उठाना', 'Standing calf raises': 'खड़े होकर एड़ियाँ उठाना', 'Standing knee raise': 'खड़े होकर घुटना उठाना',
  'Standing hip abduction': 'खड़े होकर पैर बाहर ले जाना', 'Standing hip extension': 'खड़े होकर पैर पीछे ले जाना', 'Bird dog': 'उल्टा हाथ-पैर उठाना (बर्ड डॉग)',
  'Forward arm raise': 'हाथ सामने से ऊपर उठाना', 'Neck rotation': 'गर्दन घुमाना', 'Seated marching': 'बैठकर घुटने उठाना',
  'Seated ankle stretch': 'बैठकर टखने का स्ट्रेच', 'Neck side bend': 'गर्दन बगल में झुकाना', 'Neck flexion': 'गर्दन नीचे झुकाना',
  'Upper body twist': 'बैठकर शरीर घुमाना', 'Side arm raise': 'हाथ बगल से उठाना', 'Shoulder extension': 'हाथ पीछे ले जाना',
  'Elbow bend': 'कोहनी मोड़ना', 'Shoulder external rotation': 'कंधा बाहर की ओर घुमाना', 'Crossover arm stretch': 'हाथ सीने के पार ले जाना',
  'Mini squats': 'छोटा स्क्वाट', 'Wall push ups': 'दीवार पर पुश-अप', 'One leg stand': 'एक पैर पर खड़े होना',
  'Calf stretch': 'पिंडली का स्ट्रेच', 'Side bends': 'बगल में झुकना', 'Double knee to chest': 'दोनों घुटने छाती तक',
  'Lying hip abduction': 'लेटकर पैर बाहर ले जाना', 'Lying hamstring stretch': 'लेटकर जाँघ के पीछे का स्ट्रेच', 'Knee rolls': 'दोनों घुटने एक ओर ले जाना',
  'Short arc quads': 'घुटने के नीचे तौलिया रखकर पैर सीधा करना', 'Assisted shoulder flexion': 'दूसरे हाथ की मदद से हाथ उठाना', 'Prone leg raise': 'पेट के बल पैर उठाना',
  'Prone hip extension': 'पेट के बल जाँघ उठाना', 'Prone press up': 'पेट के बल छाती उठाना', 'Side lying leg raise': 'करवट लेकर पैर उठाना',
  Clamshell: 'करवट लेकर घुटना खोलना (क्लैमशेल)', 'Kneeling back stretch': 'घुटनों के बल पीछे जाना',
}

/**
 * The name of a movement we recognise in the user's own language, or null. The voice says it, so that a listener is not
 * given an English name in the middle of a sentence. The screen always shows it with the sheet's own name, never instead of it.
 */
export function ownName(e: Exercise, lang: Lang): string | null {
  const id = moveFor(e)?.id, known = id && LIBRARY.find((m) => m.id === id)
  if (!known || lang === 'en-IN') return null
  return (lang === 'hi-IN' ? HINDI_NAMES : tongueOf(lang)?.screen)?.[known.name] ?? null
}

/** The same, but only once the user has said that our picture is what their physio showed them. Until then the sheet's own name stands. */
export const agreedName = (e: Exercise, lang: Lang, shown: readonly string[]) => (shown.includes(e.id) ? ownName(e, lang) : null)
