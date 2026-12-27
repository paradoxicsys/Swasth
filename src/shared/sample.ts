import { buildExercise, type Confidences } from './plan.ts'
import { FIELDS, type Lang, type Plan } from './types.ts'
import sheet from '../../samples/sheet-1-knee.expected.json' with { type: 'json' }

// Reviewed wording for the built-in sample. The Kannada needs a native speaker's check.
const SPOKEN: Partial<Record<Lang, string>>[] = [
  {
    'en-IN': 'Sit on a chair. Slowly straighten your knee.',
    'hi-IN': 'कुर्सी पर बैठिए। धीरे-धीरे घुटना सीधा कीजिए।',
    'kn-IN': 'ಕುರ್ಚಿಯ ಮೇಲೆ ಕುಳಿತುಕೊಳ್ಳಿ. ನಿಧಾನವಾಗಿ ಮೊಣಕಾಲನ್ನು ನೇರ ಮಾಡಿ.',
  },
  {
    'en-IN': 'Lie on your back. Slide your heel towards you.',
    'hi-IN': 'पीठ के बल लेटिए। एड़ी को अपनी ओर खिसकाइए।',
    'kn-IN': 'ಬೆನ್ನ ಮೇಲೆ ಮಲಗಿ. ಹಿಮ್ಮಡಿಯನ್ನು ನಿಮ್ಮ ಕಡೆಗೆ ಜಾರಿಸಿ.',
  },
  {
    'en-IN': 'Sit on a chair. Lift your heels, then lower them.',
    'hi-IN': 'कुर्सी पर बैठिए। एड़ियाँ उठाइए, फिर नीचे लाइए।',
    'kn-IN': 'ಕುರ್ಚಿಯ ಮೇಲೆ ಕುಳಿತುಕೊಳ್ಳಿ. ಹಿಮ್ಮಡಿಗಳನ್ನು ಎತ್ತಿ, ನಂತರ ಕೆಳಗಿಳಿಸಿ.',
  },
]

/** The printed sample sheet, already typed in. It never claims to be a live reading. */
export function samplePlan(): Plan {
  const typed: Confidences = Object.fromEntries(FIELDS.map((f) => [f, 1]))
  return {
    source: 'sample', confirmed_at: null,
    exercises: sheet.exercises.map((raw, i) => ({ ...buildExercise(raw, `ex${i + 1}`, typed), spoken: SPOKEN[i] ?? {} })),
  }
}

const WORKOUT = [
  {
    raw: { name: 'Squats', instruction_text: 'Stand with your feet apart. Bend your knees, then stand up.', repetitions: 8, sets: 2, source_text: 'Squats. Stand with your feet apart. Bend your knees, then stand up. 8 reps x 2 sets.' },
    spoken: {
      'en-IN': 'Stand with your feet apart. Bend your knees, then stand up.',
      'hi-IN': 'पैर थोड़े खोलकर खड़े होइए। घुटने मोड़िए, फिर खड़े होइए।',
      'kn-IN': 'ಕಾಲುಗಳನ್ನು ಅಗಲಿಸಿ ನಿಂತುಕೊಳ್ಳಿ. ಮೊಣಕಾಲು ಮಡಿಸಿ, ನಂತರ ಎದ್ದು ನಿಲ್ಲಿ.',
    },
  },
  {
    raw: { name: 'Reverse lunges', instruction_text: 'Step one foot back. Bend both knees, then stand up.', side: 'both', repetitions: 6, sets: 2, source_text: 'Reverse lunges - BOTH legs. Step one foot back. Bend both knees, then stand up. 6 reps x 2 sets.' },
    spoken: {
      'en-IN': 'Step one foot back. Bend both knees, then stand up.',
      'hi-IN': 'एक पैर पीछे रखिए। दोनों घुटने मोड़िए, फिर खड़े होइए।',
      'kn-IN': 'ಒಂದು ಪಾದವನ್ನು ಹಿಂದೆ ಇಡಿ. ಎರಡೂ ಮೊಣಕಾಲು ಮಡಿಸಿ, ನಂತರ ಎದ್ದು ನಿಲ್ಲಿ.',
    },
  },
  {
    raw: { name: 'Push-ups', instruction_text: 'Place your hands on the floor. Bend your elbows, then push up.', repetitions: 6, sets: 2, source_text: 'Push-ups. Place your hands on the floor. Bend your elbows, then push up. 6 reps x 2 sets.' },
    spoken: {
      'en-IN': 'Place your hands on the floor. Bend your elbows, then push up.',
      'hi-IN': 'हाथ ज़मीन पर रखिए। कोहनियाँ मोड़िए, फिर ऊपर उठिए।',
      'kn-IN': 'ಕೈಗಳನ್ನು ನೆಲದ ಮೇಲೆ ಇಡಿ. ಮೊಣಕೈ ಮಡಿಸಿ, ನಂತರ ಮೇಲೆ ಏಳಿ.',
    },
  },
]

/** A made-up workout, to try the camera with. The user checks it like any other plan. */
export function workoutPlan(): Plan {
  const typed: Confidences = Object.fromEntries(FIELDS.map((f) => [f, 1]))
  return { source: 'sample', confirmed_at: null, exercises: WORKOUT.map(({ raw, spoken }, i) => ({ ...buildExercise(raw, `ex${i + 1}`, typed), spoken })) }
}
