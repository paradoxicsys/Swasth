import type { Step } from './coach.ts'
import { isFormCue, type Cue, type FormCue, type ViewCue } from './form.ts'
import { tell } from './tongues.ts'
import type { Lang } from './types.ts'

// The short words for what the camera sees. The screen shows them and the voice says them while somebody is moving.
// The other languages are in src/shared/tongues: `stage` has `live.*` and `check.*`, and `say` has the rest.
// No native speaker has checked any of the new wording yet, Hindi included.
// Our own speaker is heard by the microphone, so none of these may hold a command word of any language, and no
// yes or no either. "Slower", "no rush" and "again" do. Change the cue then, never the command. test/cues.test.ts checks it.

type Said = Exclude<FormCue, 'shallow'>
interface Words {
  live: Record<FormCue, string>
  check: Record<ViewCue, string>
  /** The same advice in other words. */
  again: Record<Said, string>
  easier: Record<'smaller' | 'slower', string>
  offer_rest: string
  better: string
}

export const CUE_WORDS: Record<'en-IN' | 'hi-IN', Words> = {
  'en-IN': {
    live: { fast: 'Take your time', high: 'A little lower', upright: 'Stay tall', lean: 'Chest up', shoulders: 'Shoulders still', level: 'Chin level', elbow: 'Straighten elbow', knee_bent: 'Straighten knee', knees_close: 'Knees together', heels: 'Heels down', hips_low: 'Hips up', hips_high: 'Hips lower', shallow: 'Rest if tired' },
    check: { not_seen: 'Move back', head_not_seen: 'Show head and shoulders', sideways: 'Turn to the side', face_me: 'Face the camera', other_side: 'Turn around' },
    again: { fast: 'Nice and gently', high: 'Lower is fine', upright: 'Body straight', lean: 'Lift your chest', shoulders: 'Turn head only', level: 'Head level', elbow: 'Arm a bit straighter', knee_bent: 'Leg a bit straighter', knees_close: 'Knees side by side', heels: 'Feet flat', hips_low: 'Body in one line', hips_high: 'Body in one line' },
    easier: { smaller: 'Smaller is fine too', slower: 'Give it more time' },
    offer_rest: 'Rest if you like', better: 'That looks better',
  },
  'hi-IN': {
    live: { fast: 'इत्मीनान से कीजिए', high: 'थोड़ा नीचे', upright: 'सीधे रहिए', lean: 'छाती ऊपर रखिए', shoulders: 'कंधे स्थिर रखिए', level: 'ठोड़ी सीधी रखिए', elbow: 'कोहनी सीधी कीजिए', knee_bent: 'घुटना सीधा कीजिए', knees_close: 'घुटने साथ रखिए', heels: 'एड़ियाँ नीचे रखिए', hips_low: 'कमर ऊपर उठाइए', hips_high: 'कमर नीचे लाइए', shallow: 'थकान लगे तो आराम' },
    check: { not_seen: 'पीछे जाइए', head_not_seen: 'सिर और कंधे दिखाइए', sideways: 'साइड में घूमिए', face_me: 'कैमरे की ओर देखिए', other_side: 'घूम जाइए' },
    again: { fast: 'थोड़ा समय लीजिए', high: 'नीचे भी ठीक है', upright: 'शरीर सीधा रखिए', lean: 'छाती थोड़ी उठाइए', shoulders: 'सिर्फ़ गर्दन घुमाइए', level: 'सिर सीधा रखिए', elbow: 'हाथ थोड़ा सीधा कीजिए', knee_bent: 'पैर थोड़ा सीधा कीजिए', knees_close: 'घुटने पास-पास रखिए', heels: 'पूरा पैर ज़मीन पर', hips_low: 'शरीर एक सीध में', hips_high: 'शरीर एक सीध में' },
    easier: { smaller: 'छोटी हरकत भी ठीक है', slower: 'थोड़ा और समय लीजिए' },
    offer_rest: 'चाहें तो आराम कीजिए', better: 'अब बेहतर है',
  },
}

/**
 * What makes each mistake easier to put right. Going slower gives time to notice it. A smaller movement asks less.
 * The team's guesses, like the limits in form.ts. A physio has not reviewed them.
 */
export const EASIER: Record<Said, 'smaller' | 'slower'> = {
  fast: 'slower', high: 'smaller', upright: 'smaller', lean: 'smaller', shoulders: 'smaller', level: 'slower', elbow: 'smaller',
  knee_bent: 'smaller', knees_close: 'slower', heels: 'smaller', hips_low: 'smaller', hips_high: 'slower',
}

/** Two or three words, without a full stop. Where to stand has only one wording, and so has being tired. */
export function cueWords(cue: Cue, step: Step, lang: Lang): string {
  const own = lang === 'hi-IN' ? CUE_WORDS['hi-IN'] : CUE_WORDS['en-IN']
  const say = (key: string, words: string) => tell(lang, 'say', key, words)
  if (cue === 'better') return say('better', own.better)
  if (!isFormCue(cue)) return tell(lang, 'stage', `check.${cue}`, own.check[cue])
  if (step === 'short') return tell(lang, 'stage', `live.${cue}`, own.live[cue])
  if (step === 'rest' || cue === 'shallow') return say('offer_rest', own.offer_rest)
  if (step === 'again') return say(`again.${cue}`, own.again[cue])
  return say(`easier.${EASIER[cue]}`, own.easier[EASIER[cue]])
}
