import type { MoveId } from './moves.ts'
import { normalise } from './plan.ts'
import { matchKeyword } from './safety.ts'
import type { Intent } from './types.ts'

/** Where the figure is seen from. */
export type Angle = 'side' | 'front' | 'behind' | 'feet' | 'head'
const all = (angle: Angle, ids: MoveId[]) => Object.fromEntries(ids.map((id) => [id, angle]))

/** The second angle of each exercise: where the chair, the wall or the other leg hides the least. */
export const OTHER_ANGLE = {
  ...all('front', ['knee_extension', 'heel_raise', 'cat_camel', 'pendulum', 'sit_to_stand', 'knee_raise', 'bird_dog', 'arm_raise', 'squat', 'seated_march', 'ankle_stretch', 'neck_bend', 'arm_back', 'elbow_bend', 'kneel_back']),
  ...all('behind', ['calf_raise', 'hamstring_curl', 'hip_extension', 'mini_squat', 'one_leg_stand', 'wall_walk', 'wall_pushup', 'calf_stretch']),
  ...all('side', ['blade_squeeze', 'hip_abduction', 'neck_turn', 'neck_tilt', 'trunk_turn', 'side_arm_raise', 'rotate_out', 'cross_arm', 'side_bend', 'leg_slide_out', 'knee_rolls']),
  ...all('feet', ['heel_slide', 'ankle_pump', 'leg_raise', 'knee_to_chest', 'pelvic_tilt', 'bridge', 'quad_set', 'both_knees', 'hamstring_stretch', 'short_arc', 'lying_arm_lift', 'side_leg_raise', 'clamshell']),
  ...all('head', ['prone_leg_raise', 'prone_hip_extension', 'press_up']),
} as Record<MoveId, Angle>

/** Where the usual view really is, so that the reply never names a wrong one. */
const usual: Partial<Record<MoveId, Angle>> = { blade_squeeze: 'behind', hip_abduction: 'behind', leg_slide_out: 'feet', knee_rolls: 'feet' }
export const angleOf = (id: MoveId, turned: boolean): Angle => (turned ? OTHER_ANGLE[id] : usual[id] ?? (OTHER_ANGLE[id] === 'side' ? 'front' : 'side'))

/** What they asked to see. `other`: just not this one. */
export type AngleWish = 'side' | 'front' | 'behind' | 'other'

/** Is the second angle the one they mean? There are two for each exercise, so "from the front" may get the view from behind. The reply says which one it is. */
export const turnsTo = (id: MoveId, wish: AngleWish, turned: boolean): boolean =>
  wish === 'other' ? !turned : angleOf(id, false) === wish ? false : OTHER_ANGLE[id] === wish || angleOf(id, false) === 'side'

const list = (s: string) => s.split('|').map(normalise)
// No native speaker has checked the words of the nine languages after Hindi yet.
const SHOW = list('show|view from|how does it look|how does this look|what does it look like|let me see|let me look|can i see|could i see|want to see|like to see|dikha|dikhao|dikhado|dikhana|dikhaye|dikhaiye|dikhayein|dikhaen|dekhna|dekhao|दिखा|दिखाओ|दिखाइए|दिखाइये|दिखाना|दिखाएं|देखना'
  + '|ತೋರಿಸ|காட்ட|காமி|చూపి|দেখা|দেখান|दाखव|બતાવ|കാണിക്ക|ਦਿਖਾ|ਵਿਖਾ|ଦେଖା')
/** These name a view, or a change of it, so they need no "show". The word for "angle" alone is no wish: "is the angle of my knee right?" */
const NAMED = list('different angle|side view|side angle|side profile|left profile|right profile|front view|front angle|front profile|back view|back angle|another angle|other angle|change the angle|change angle|angle change|angle badlo|angle badal|साइड व्यू|साइड एंगल|राइट प्रोफाइल|लेफ्ट प्रोफाइल|फ्रंट व्यू|फ्रंट एंगल|एंगल बदल|दूसरा एंगल|दूसरे एंगल')
const CHANGE = list('बदल|ಬದಲ|மாற்ற|మార్చ|বদল|બદલ|മാറ്റ|ਬਦਲ|ବଦଳ')
const FRONT = list('front dikhao|front side dikhao|फ्रंट दिखाओ|फ्रंट दिखाइए|फ्रंट दिखा दो|from the front|from front|front view|front angle|front profile|show me the front|show the front|see the front|front se|saamne se|samne se|aage se|सामने से|आगे से|फ्रंट से|फ्रंट व्यू|फ्रंट एंगल'
  + '|ಮುಂದಿನಿಂದ|ಮುಂಭಾಗ|ಫ್ರಂಟ್|முன்னால|முன்பக்க|ஃப்ரண்ட்|ముందు నుం|ఫ్రంట్|সামনে থেকে|ফ্রন্ট|समोरून|पुढून|સામેથી|આગળથી|ફ્રન્ટ|മുന്നിൽ|മുൻവശ|ഫ്രണ്ട്|ਸਾਹਮਣੇ ਤੋਂ|ਅੱਗੇ ਤੋਂ|ਫਰੰਟ|ସାମ୍ନାରୁ|ଆଗରୁ|ଫ୍ରଣ୍ଟ')
const BEHIND = list('show me the back side|back side dikhao|back se|from behind|from the back|back view|back angle|peeche se|piche se|pichhe se|पीछे से|बैक से|ಹಿಂದಿನಿಂದ|ಹಿಂಭಾಗ|பின்னால|பின்பக்க|వెనక నుం|వెనుక నుం|পিছন থেকে|পেছন থেকে|मागून|પાછળથી|പിന്നിൽ|ਪਿੱਛੇ ਤੋਂ|ପଛରୁ')
// In full, because "साइड दिखाई नहीं दे रही" is "I cannot see the side".
const SIDE = list('side dikhao|side wala|साइड दिखाओ|साइड दिखाइए|साइड दिखा दो|from the side|from side|from the left|from the right|side view|side angle|side profile|left profile|right profile|show me the side|show the side|see the side|side se|side ka|bagal se|left se|right se|baayein se|dayein se|साइड से|साइड का|साइड वाला|साइड व्यू|साइड एंगल|बगल से|बाजू से|बाईं तरफ से|दाईं तरफ से|बाएं से|दाएं से|लेफ्ट से|राइट से|राइट प्रोफाइल|लेफ्ट प्रोफाइल'
  + '|ಪಕ್ಕದಿಂದ|ಸೈಡ್|பக்கவாட்ட|சைடு|పక్క నుం|సైడ్|পাশ থেকে|সাইড|बाजूने|साईड|બાજુથી|બાજુએથી|સાઇડ|સાઈડ|വശത്ത|സൈഡ്|ਪਾਸੇ ਤੋਂ|ਸਾਈਡ|ପାଖରୁ|କଡ଼ରୁ|ସାଇଡ')
const OTHER = list('another angle|other angle|different angle|change the angle|change angle|angle change|angle badlo|angle badal|dusre angle|doosre angle|dusra angle|doosra angle|alag angle|dusri taraf se|doosri taraf se|turn it around|turn around|ghuma ke|ghumake|ghumakar'
  + '|दूसरे एंगल|दूसरा एंगल|अलग एंगल|एंगल बदल|दूसरी तरफ से|घुमा के|घुमाकर|घुमा कर|दुसऱ्या अँगल|ಆಂಗಲ್|ஆங்கிள்|యాంగిల్|অ্যাঙ্গেল|अँगल|એંગલ|ആംഗിൾ|ਐਂਗਲ|ଆଙ୍ଗଲ')

/** "Skip this one, show me the front": they want to leave it, not to see it. */
const LEAVES = new Set<Intent>(['skip', 'next', 'previous'])
const STAYS = / (not|dont|don t) skip | (skip|स्किप) (mat|nahi|nahin|मत|नहीं) /u

/**
 * "समझ नहीं आ रहा, साइड से दिखाओ". Both a direction and "show" have to be there, because a side alone is mostly about a leg or an arm,
 * and "should I look to the right side?" is a question that needs an answer.
 * In Indian letters a word may go on: "दिखा" is also "दिखाओ". In Latin letters it may not, or "see" is also "seedha".
 */
export function angleAsked(transcript: string): AngleWish | null {
  const t = ` ${normalise(transcript)} `
  const at = (w: string) => t.indexOf(/[a-z]$/.test(w) ? ` ${w} ` : ` ${w}`)
  const has = (words: string[]) => words.some((w) => at(w) >= 0)
  const shows = has(SHOW) || has(NAMED)
  if (!shows && !has(CHANGE)) return null
  // "Which side?" and "show me the other leg" are about the exercise. So is "should I hold it at another angle?"
  if (/ (which|should|kaun\S*|kis|कौन\S*|किस) | (dusri|doosri|दूसरी) (side|साइड) (?!se |से )/u.test(t)) return null
  const said = ([['front', FRONT], ['behind', BEHIND], ['other', OTHER], ['side', SIDE]] as const).find(([wish, words]) => (shows || wish === 'other') && has(words))
  if (!said) return null
  // "आगे से" holds the word for "next", so the direction is taken out before looking for a command.
  const rest = said[1].filter((w) => at(w) >= 0).reduce((r, w) => r.replace(/[a-z]$/.test(w) ? ` ${w} ` : new RegExp(` ${w}\\S*`, 'u'), ' '), t)
  const command = matchKeyword(rest)
  return command && LEAVES.has(command.intent) && !STAYS.test(t) ? null : said[0]
}

/** "I did not understand", together with an angle: then the instruction is said again too. */
const LOST = list('dont understand|don t understand|do not understand|didnt understand|didn t understand|did not understand|not clear|cant understand|can t understand|samajh nahi|samajh nahin|samajh nhi|samjha nahi|samjhi nahi|nahi samjha|nahi samjhi|nahi samajh|समझ नहीं|समझ नही|समझ में नहीं|समझा नहीं|समझी नहीं|नहीं समझ')
export const alsoLost = (transcript: string): boolean => { const t = ` ${normalise(transcript)} `; return LOST.some((w) => t.includes(` ${w}`)) }
