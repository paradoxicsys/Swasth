import type { MoveId } from './moves.ts'
import type { Lang } from './types.ts'

// How to do each movement, taught before the first repetition: how to begin, how to move, and what to
// watch. Every point comes from the published guide listed for that movement in docs/MOVEMENTS.md, or
// says what our figure shows. There are no amounts here: those come only from the user's own sheet.
// No physiotherapist has reviewed these sentences yet.

type Points = [begin: string, move: string, watch: string]

const EN: Record<MoveId, Points> = {
  knee_extension: ['Sit tall on the chair, with your thigh resting on the seat.', 'Slowly straighten your knee, then lower your foot slowly.', 'Keep your back upright and your thigh on the seat.'],
  heel_slide: ['Lie on your back with your legs flat.', 'Slowly slide your heel towards you, then slide it back.', 'Keep your heel on the bed all the way.'],
  heel_raise: ['Sit tall, with both feet flat on the floor.', 'Slowly lift both heels, then lower them slowly.', 'Keep your toes on the floor.'],
  squat: ['Stand with your feet as wide as your shoulders. You may reach your hands forward.', 'Slowly bend your knees and send your hips back, then stand up slowly.', 'Keep your chest lifted and your weight in your heels.'],
  ankle_pump: ['Lie on your back with your legs relaxed.', 'Slowly bring your toes towards you, then point them away.', 'Move only your feet, and keep your legs still.'],
  leg_raise: ['Lie on your back, with your other knee bent.', 'Slowly lift your straight leg, then lower it slowly.', 'Keep the lifted knee straight, and do not let the leg drop.'],
  knee_to_chest: ['Lie on your back with your knees bent.', 'Slowly bring one knee towards your chest with your hands, then let it down slowly.', 'Keep your back resting on the floor.'],
  pelvic_tilt: ['Lie on your back with your knees bent.', 'Slowly press your low back into the floor, then relax.', 'Keep your chest and feet still.'],
  bridge: ['Lie on your back with your knees bent and your arms at your sides.', 'Slowly lift your hips, then lower them slowly.', 'At the top, your knees, hips and shoulders make one line.'],
  cat_camel: ['Come onto your hands and knees, with your hands under your shoulders.', 'Slowly round your back up, then relax it.', 'Keep your hands and knees where they are.'],
  pendulum: ['Lean forward with your good hand on a table, and let the other arm hang.', 'Gently swing the hanging arm forward and back.', 'Keep the arm loose and the swing small and slow.'],
  wall_walk: ['Stand facing the wall, with your fingers on it.', 'Slowly walk your fingers up the wall, then walk them down.', 'Keep your shoulder down, away from your ear.'],
  blade_squeeze: ['Stand tall with your arms at your sides.', 'Slowly draw your shoulder blades together, then relax.', 'Draw your shoulders back, not up.'],
  sit_to_stand: ['Sit near the front of the chair, with your feet apart.', 'Lean forward a little and stand up slowly, then sit down slowly.', 'Let your legs do the work, and do not drop into the chair.'],
  calf_raise: ['Stand tall and hold the back of a chair.', 'Slowly lift both heels, then lower them slowly.', 'Keep your knees straight and your body upright.'],
  hamstring_curl: ['Stand tall and hold the back of a chair.', 'Slowly bend your knee to bring your heel up behind you, then lower it slowly.', 'Keep your knees close together and your body upright.'],
  quad_set: ['Lie on your back with your leg resting.', 'Slowly tighten your thigh to straighten the knee, then relax.', 'Keep your heel resting down.'],
  knee_raise: ['Stand tall and hold something firm.', 'Slowly lift your knee in front of you, then lower it slowly.', 'Lift no higher than your waist, and do not lean back.'],
  hip_abduction: ['Stand tall and hold the back of a chair, with your toes pointing forward.', 'Slowly lift your straight leg out to the side, then bring it back slowly.', 'Keep your body straight, and do not lean over.'],
  hip_extension: ['Stand tall and hold the back of a chair.', 'Slowly take your straight leg back, then return it slowly.', 'Keep your back upright, and do not lean forward.'],
  bird_dog: ['Come onto your hands and knees, with your back flat.', 'Slowly reach one arm forward and the opposite leg back, then return.', 'Keep your leg no higher than your back.'],
  arm_raise: ['Stand tall, with your thumb pointing forward.', 'Slowly lift your straight arm in front of you, then lower it slowly.', 'Keep your elbow straight, and do not lean back.'],
  neck_turn: ['Sit tall with your shoulders relaxed, and look straight ahead.', 'Slowly turn your head to one side, then come back to the middle slowly.', 'Turn only your head. Keep your shoulders still and your chin level.'],
}

const HI: Record<MoveId, Points> = {
  knee_extension: ['कुर्सी पर सीधे बैठिए, जाँघ सीट पर टिकी रहे।', 'धीरे-धीरे घुटना सीधा कीजिए, फिर पैर धीरे से नीचे लाइए।', 'पीठ सीधी और जाँघ सीट पर रखिए।'],
  heel_slide: ['पीठ के बल लेटिए, पैर सीधे रखिए।', 'धीरे-धीरे एड़ी को अपनी ओर खिसकाइए, फिर वापस ले जाइए।', 'एड़ी पूरे समय बिस्तर पर टिकी रहे।'],
  heel_raise: ['सीधे बैठिए, दोनों पैर ज़मीन पर रखिए।', 'धीरे-धीरे दोनों एड़ियाँ उठाइए, फिर धीरे से नीचे लाइए।', 'पंजे ज़मीन पर ही रखिए।'],
  squat: ['पैर कंधों जितने खोलकर खड़े होइए। हाथ आगे रख सकते हैं।', 'धीरे-धीरे घुटने मोड़िए और कूल्हे पीछे ले जाइए, फिर धीरे से खड़े होइए।', 'छाती ऊपर और वज़न एड़ियों पर रखिए।'],
  ankle_pump: ['पीठ के बल लेटिए, पैर ढीले रखिए।', 'धीरे-धीरे पंजे अपनी ओर लाइए, फिर आगे ले जाइए।', 'सिर्फ़ पंजे हिलाइए, पैर टिके रहें।'],
  leg_raise: ['पीठ के बल लेटिए, दूसरा घुटना मुड़ा रखिए।', 'धीरे-धीरे सीधा पैर उठाइए, फिर धीरे से नीचे लाइए।', 'उठा हुआ घुटना सीधा रखिए, पैर को गिरने मत दीजिए।'],
  knee_to_chest: ['पीठ के बल लेटिए, घुटने मुड़े रखिए।', 'हाथों से एक घुटना धीरे-धीरे छाती की ओर लाइए, फिर धीरे से नीचे रखिए।', 'पीठ ज़मीन पर टिकी रहे।'],
  pelvic_tilt: ['पीठ के बल लेटिए, घुटने मुड़े रखिए।', 'धीरे-धीरे कमर को ज़मीन की ओर दबाइए, फिर ढीला छोड़िए।', 'छाती और पैर टिके रहें।'],
  bridge: ['पीठ के बल लेटिए, घुटने मुड़े और हाथ बगल में रखिए।', 'धीरे-धीरे कूल्हे उठाइए, फिर धीरे से नीचे लाइए।', 'ऊपर पहुँचने पर घुटने, कूल्हे और कंधे एक सीध में रहें।'],
  cat_camel: ['हाथों और घुटनों पर आइए, हाथ कंधों के नीचे रखिए।', 'धीरे-धीरे पीठ को ऊपर गोल कीजिए, फिर ढीला छोड़िए।', 'हाथ और घुटने अपनी जगह पर रखिए।'],
  pendulum: ['एक हाथ मेज़ पर रखकर आगे झुकिए, दूसरा हाथ ढीला लटकने दीजिए।', 'लटके हुए हाथ को आराम से आगे और पीछे झुलाइए।', 'हाथ ढीला रखिए, और धीरे-धीरे थोड़ा ही झुलाइए।'],
  wall_walk: ['दीवार की ओर मुँह करके खड़े होइए, उँगलियाँ दीवार पर रखिए।', 'उँगलियों को धीरे-धीरे दीवार पर ऊपर चलाइए, फिर नीचे लाइए।', 'कंधा नीचे रखिए, कान से दूर।'],
  blade_squeeze: ['सीधे खड़े होइए, हाथ बगल में रखिए।', 'धीरे-धीरे कंधों को पीछे मिलाइए, फिर ढीला छोड़िए।', 'कंधे पीछे जाएँ, ऊपर नहीं।'],
  sit_to_stand: ['कुर्सी पर थोड़ा आगे बैठिए, पैर थोड़े खुले रखिए।', 'थोड़ा आगे झुककर धीरे-धीरे खड़े होइए, फिर धीरे से बैठिए।', 'पैरों की ताक़त से उठिए, और कुर्सी पर धम से मत बैठिए।'],
  calf_raise: ['सीधे खड़े होइए, कुर्सी की पीठ पर हाथ रखिए।', 'धीरे-धीरे दोनों एड़ियाँ उठाइए, फिर धीरे से नीचे लाइए।', 'घुटने और शरीर सीधे रखिए।'],
  hamstring_curl: ['सीधे खड़े होइए, कुर्सी की पीठ पर हाथ रखिए।', 'धीरे-धीरे घुटना मोड़कर एड़ी पीछे उठाइए, फिर धीरे से नीचे लाइए।', 'घुटने पास-पास और शरीर सीधा रखिए।'],
  quad_set: ['पीठ के बल लेटिए, पैर आराम से रखिए।', 'धीरे-धीरे जाँघ कसकर घुटना सीधा कीजिए, फिर ढीला छोड़िए।', 'एड़ी नीचे टिकी रहे।'],
  knee_raise: ['सीधे खड़े होइए, किसी मज़बूत चीज़ पर हाथ रखिए।', 'धीरे-धीरे घुटना सामने उठाइए, फिर धीरे से नीचे लाइए।', 'घुटना कमर से ऊपर मत ले जाइए, और पीछे मत झुकिए।'],
  hip_abduction: ['सीधे खड़े होइए, कुर्सी की पीठ पर हाथ रखिए। पंजे सामने रखिए।', 'धीरे-धीरे सीधा पैर बाहर की ओर उठाइए, फिर धीरे से वापस लाइए।', 'शरीर सीधा रखिए, एक तरफ़ मत झुकिए।'],
  hip_extension: ['सीधे खड़े होइए, कुर्सी की पीठ पर हाथ रखिए।', 'धीरे-धीरे सीधा पैर पीछे ले जाइए, फिर धीरे से वापस लाइए।', 'पीठ सीधी रखिए, आगे मत झुकिए।'],
  bird_dog: ['हाथों और घुटनों पर आइए, पीठ सीधी रखिए।', 'धीरे-धीरे एक हाथ आगे और दूसरी तरफ़ का पैर पीछे ले जाइए, फिर वापस लाइए।', 'पैर को पीठ से ऊपर मत ले जाइए।'],
  arm_raise: ['सीधे खड़े होइए, अँगूठा सामने की ओर रखिए।', 'धीरे-धीरे सीधा हाथ सामने से ऊपर उठाइए, फिर धीरे से नीचे लाइए।', 'कोहनी सीधी रखिए, और पीछे मत झुकिए।'],
  neck_turn: ['सीधे बैठिए, कंधे ढीले रखिए और सामने देखिए।', 'धीरे-धीरे सिर एक तरफ़ घुमाइए, फिर धीरे से सामने लाइए।', 'सिर्फ़ सिर घुमाइए। कंधे टिके रहें और ठोड़ी सीधी रहे।'],
}

/** Kannada hears these in English until a native speaker has checked a translation. */
export const teaching = (id: MoveId, lang: Lang): Points => (lang === 'hi-IN' ? HI : EN)[id]
export const POINTS = 3
