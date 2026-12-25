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
