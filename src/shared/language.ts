import { normalise } from './plan.ts'
import type { Lang } from './types.ts'

// Which language did the user just speak? The words decide, not the speech service: its automatic mode calls short
// Hindi English, then keeps to whatever it heard last, our own voice included. So the microphone listens in the
// language of the session, which hears best over our own voice, and moves with it. (Measured on 27 Dec 2026.)

const set = (s: string) => new Set(s.split(/\s+/).filter(Boolean))
/** Hindi in English letters. Words that are also English, such as "main", "band" or "do", are left out. */
const HINDI = set(`sharu shiru ruku roku ruko rukiye ruk rukna roko rukh thehro bas shuru karo kare karein karna karni karne kar kiya karta karti karu karun kijiye chalu chalo
  phir fir se dobara dubara wapas agla agli aage agey badho pichla pichhla pehle ho gaya gayi gya hogaya hua hui raha rahi rahe rha liya
  dard dukh dukhta dukhne takleef taklif jalan chakkar saans sans seene chhati behosh gir sunn kheench khinch tabiyat
  hai hain hoon hun tha thi nahi nahin nhi haan haanji ji mujhe mujhko mera meri mere mein hum humko aap aapko yeh ye woh kya kyun kyon kab kahan kaise kaun kaunsa kaunsi konsa kis
  kitna kitne kitni baki baaki bache bachi bacha baar abhi thoda thodi zyada bahut bohot aur lekin ghutna ghutne pair haath kandha kamar peeth taraf
  dheere dhire aaram zor jor awaaz chhodo chhod chod khatam batao bolo boliye samajh ek theek thik accha acha chahiye chahta chahti namaste gaye wala wali`)
const KANNADA = set(`nillisi nillisu nillu nilli thaali maadi madi novu noyuttide novagtide aytu aayitu mugitu mugisi mugisu saaku saku matte mattomme innomme
  tumba munde mundina munduvarisi mundhuvarisi arthavaaglilla idu madoke agalla hindina nidhana joragi mellage yava kaalu kade eshtu ulidide illa haudu houdu nanage nanna naanu beku beda usiru bidde namaskara`)
const ENGLISH = set(`i my me you your it its is are am was the a an this that these those what which when where why how who many much more left right
  can cant cannot could should would will do does did dont not have has had feel feels feeling hurts hurting hurt in on of for to from with and but again
  want need going go please leg knee foot arm hand shoulder side time times exercise now slow slower down too fast louder say said tell am`)

/** English as Hindi listening writes it: "इट हर्ट्स". */
const ENGLISH_IN_HINDI = set(normalise('इट माय मनी आई आइ यू इज़ नाउ द हर्ट्स हर्टिंग फील नी व्हिच हाउ मेनी लेफ्ट कैन डोंट वांट टू'))
/** Of those, the ones Hindi never uses. One is enough, whatever the unknown words around it, unless there is real Hindi too. */
const SURELY_ENGLISH = set(normalise('इट माय इज़ नाउ हर्ट हर्ट्स हर्टिंग फील व्हिच कैन डोंट वांट'))
const SURELY_HINDI = set(normalise('है हैं हूँ हूं हो रहा रही रहे मैं मुझे मेरा मेरी मेरे में का की के को से नहीं करो कीजिए और दर्द बहुत गया गई'))
/** Said in Hindi and English alike, so they count for neither. */
const BORROWED = set(normalise('स्टॉप स्टार्ट नेक्स्ट प्लीज़ ओके डन यस नो स्किप रिपीट पॉज़ वेट'))

/** The language of the user's words, or null if they fit more than one: "Stop", "Next" and "OK" are said in all of them. */
export function languageOf(text: string): Lang | null {
  const words = normalise(text).split(' ').filter(Boolean)
  const count = (test: (w: string) => boolean) => words.filter(test).length
  const kannada = count((w) => /[\u0c80-\u0cff]/.test(w) || KANNADA.has(w))
  const english = count((w) => ENGLISH.has(w) || ENGLISH_IN_HINDI.has(w))
  const hindi = count((w) => (/[\u0900-\u097f]/.test(w) && !ENGLISH_IN_HINDI.has(w) && !BORROWED.has(w)) || HINDI.has(w))
  // "इट हर्ट्स" is English, and so is "आई फील डिज़ी", where one word could be either.
  if (words.some((w) => SURELY_ENGLISH.has(w)) && !words.some((w) => SURELY_HINDI.has(w) || HINDI.has(w))) return 'en-IN'
  if (english > hindi && !words.some((w) => HINDI.has(w)) && /[\u0900-\u097f]/.test(text)) return 'en-IN'
  if (kannada || hindi) return kannada > hindi ? 'kn-IN' : 'hi-IN'
  // One English word on its own is usually borrowed.
  return words.length > 1 && english > 0 ? 'en-IN' : null
}

// Consonants of the Devanagari block, by offset. Every Indian script uses the same offsets, 128 apart.
const LETTERS = ('k k g g n c c j j n t t d d n t t d d n n p p b b m y r r l l l v s s s h').split(' ')
const FIRST = 0x15
/** Only the consonants, roughly as they sound, so that हो गया and "Ho gaya" compare equal. */
function sound(word: string): string {
  let out = ''
  if (/[\u0900-\u0d7f]/.test(word)) {
    const chars = [...word.normalize('NFD')]
    chars.forEach((ch, i) => {
      const c = ch.codePointAt(0)!
      const at = (c - 0x0900) % 0x80
      if (at === 2 || at === 1) out += i < chars.length - 1 ? 'n' : ''
      else out += at === 0x1c && chars[i + 1] === '\u093c' ? 's' : (LETTERS[at - FIRST] ?? '')
    })
  } else {
    out = word.replace(/ph/g, 'p').replace(/ch+/g, 'C').replace(/x/g, 'ks').replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k').replace(/C/g, 'c').replace(/([kgjtdbs])h/g, '$1').replace(/f/g, 'p').replace(/w/g, 'v').replace(/z/g, 's').replace(/[^kgncjtdpbmyrlvsh]/g, '')
  }
  return out.replace(/y/g, '').replace(/(.)\1+/g, '$1').replace(/(?<=.)n$/, '')
}

/**
 * Our own Hindi voice can come back in English letters. This spells our prompt the way it was heard,
 * so that the echo checks still recognise it.
 */
export function asHeard(prompt: string, transcript: string): string {
  // Words the prompt itself has in English letters are already spelled the same.
  const spelled = new Set(normalise(prompt).split(' '))
  const latin = normalise(transcript).split(' ').filter((w) => /^[a-z]+$/.test(w) && !spelled.has(w))
  if (!latin.length || !/[\u0900-\u0d7f]/.test(prompt)) return prompt
  const bySound = new Map<string, string[]>()
  for (const w of latin) bySound.set(sound(w), [...(bySound.get(sound(w)) ?? []), w])
  // "pura" and "par" sound alike here, so words that share a sound are used in the order they were heard.
  return normalise(prompt).split(' ').map((w) => {
    const same = /[\u0900-\u0d7f]/.test(w) ? bySound.get(sound(w)) : undefined
    if (!same) return w
    same.push(same.shift()!)
    return same.at(-1)!
  }).join(' ')
}
