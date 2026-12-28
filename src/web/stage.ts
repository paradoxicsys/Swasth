import type { viewOf, FormCue, Seen } from '../shared/form.ts'
import type { Lang } from '../shared/types.ts'
import { TRIAL_WORDS, type Trial } from '../shared/trial.ts'
import { isFar, tongueOf, type Tongue } from '../shared/tongues.ts'
import { words } from './words.ts'
import type { MicStatus } from './audio.ts'
import type { MirrorWords } from './Mirror.tsx'

export type Label = 'instructing' | 'ready' | 'exercising' | 'holding' | 'resting' | 'paused' | 'stopped' | 'start' | 'startNow' | 'pause' | 'pain' | 'done' | 'repeat' | 'skip' | 'end' | 'yes' | 'no' | 'summary' | 'rep' | 'set'
export const T: Record<Exclude<Lang, Trial>, Record<Label, string>> = {
  'en-IN': { instructing: 'Listen', ready: 'Get ready', exercising: 'Move', holding: 'Hold', resting: 'Rest', paused: 'Paused', stopped: 'Stopped', start: 'Start', startNow: 'Start now', pause: 'Pause', pain: 'I have pain', done: 'Done', repeat: 'Repeat', skip: 'Skip', end: 'End', yes: 'Yes, pain', no: 'No pain', summary: 'See summary', rep: 'Rep', set: 'Set' },
  'hi-IN': { instructing: 'सुनिए', ready: 'तैयार हो जाइए', exercising: 'कीजिए', holding: 'होल्ड', resting: 'आराम', paused: 'रुका हुआ है', stopped: 'रोक दिया', start: 'शुरू', startNow: 'अभी शुरू', pause: 'रुको', pain: 'दर्द है', done: 'हो गया', repeat: 'फिर से', skip: 'छोड़ो', end: 'बंद करो', yes: 'हाँ, दर्द है', no: 'दर्द नहीं है', summary: 'सारांश देखें', rep: 'बार', set: 'सेट' },
  'kn-IN': { instructing: 'ಕೇಳಿ', ready: 'ಸಿದ್ಧರಾಗಿ', exercising: 'ಮಾಡಿ', holding: 'ಹಿಡಿದಿಡಿ', resting: 'ವಿಶ್ರಾಂತಿ', paused: 'ನಿಂತಿದೆ', stopped: 'ನಿಲ್ಲಿಸಲಾಗಿದೆ', start: 'ಶುರು', startNow: 'ಈಗ ಶುರು', pause: 'ನಿಲ್ಲಿಸಿ', pain: 'ನೋವಿದೆ', done: 'ಆಯ್ತು', repeat: 'ಮತ್ತೆ ಹೇಳಿ', skip: 'ಬಿಡಿ', end: 'ಮುಗಿಸಿ', yes: 'ಹೌದು, ನೋವಿದೆ', no: 'ನೋವಿಲ್ಲ', summary: 'ಸಾರಾಂಶ ನೋಡಿ', rep: 'ಬಾರಿ', set: 'ಸೆಟ್' },
}
export type Info = { cam: string; more: string; keep: string; endYes: string; gently: string; leaveOut: string; notToday: string; tired: string; noTime: string; tooHard: string; noReason: string; longer: string; skipSet: string; minutes: string; breakUntil: string; noPicture: string; of: (n: number, all: number) => string; sheet: string; warning: string; phoneVoice: string; mayDim: string; sample: string; ask: (q: string) => string; watch: Record<ReturnType<typeof viewOf>, string>; learn: string; following: string; onlyMirror: string; live: Record<FormCue, string>; counted: string; noCamera: string; camera: MirrorWords; anyTime: string; place: { title: string; steady: string; light: string; good: string; skip: string; again: string }; next: string; last: string; check: Record<Seen['view'], string>; settle: string; danger: string; call: string; mic: Record<MicStatus, string> }
export const EN: Info = {
  cam: 'Camera', more: 'More', keep: 'No, keep going', endYes: 'Yes, end it', gently: 'Yes, go on gently', leaveOut: 'Leave this one out', notToday: 'No, finish for today', tired: 'I am tired', noTime: 'No time now', tooHard: 'It is too hard', noReason: 'Just finish', longer: 'Longer break', skipSet: 'Skip this set', minutes: '{n} min', breakUntil: 'Break until {t}', noPicture: 'We have no picture for this one. Do it the way your physio showed you.',
  of: (n, all) => `Exercise ${n} of ${all}`, sheet: 'On your sheet', warning: 'Warning on your sheet', 
  phoneVoice: 'Using this phone’s own voice', mayDim: 'Your screen may turn off',
  
  watch: {
    side: 'Go 2 to 3 metres away, with one side towards the camera. The picture stays on your phone.', front: 'Go 2 to 3 metres away, facing the camera. The picture stays on your phone.',
    head: 'Sit facing the camera, with your head and shoulders in the picture. The picture stays on your phone.', floor: 'Put the phone low down beside you, so it sees your whole body. The picture stays on your phone.',
  },
  learn: 'How to do it', following: 'Following you', onlyMirror: 'Mirror only. The camera cannot check this one.',
  live: { fast: 'Slower', high: 'A little lower', upright: 'Stay tall', lean: 'Chest up', shoulders: 'Shoulders still', level: 'Chin level', elbow: 'Straighten elbow', knee_bent: 'Straighten knee', knees_close: 'Knees together', heels: 'Heels down', hips_low: 'Hips up', hips_high: 'Hips lower', shallow: 'Rest if tired' },
  counted: 'counted by the camera', noCamera: 'The camera is not counting',
  camera: { ask: 'Follow along with your camera', stays: 'The picture stays on your device. The first time, this downloads about 10 MB.', later: 'Not now', on: 'Turn on camera', off: 'Turn off your camera', starting: 'Opening', failed: 'The camera is blocked or missing', lost: 'The camera stopped', grow: 'Make the camera picture large', shrink: 'Make the guide large' },
  sample: 'Sample', ask: (q) => `Try asking “${q}”`,
  anyTime: 'You can say this at any time to pause.',
  place: { title: 'Set up your camera', steady: 'Lean the phone on something, so it stands still.', light: 'Keep the light in front of you, not behind you.', good: 'Good, I can see you.', skip: 'Carry on without this', again: 'Camera help' },
  next: 'After this', last: 'This is the last set', check: { ok: 'Ready', not_seen: 'Move back', head_not_seen: 'Show head and shoulders', sideways: 'Turn to the side', face_me: 'Face the camera', other_side: 'Turn around' },
  settle: 'Sit or lie down somewhere comfortable.', danger: 'Chest pain, trouble breathing, numbness or feeling faint? Get medical help now.', call: 'Call 112',
  mic: { off: 'Buttons only', starting: 'Connecting microphone', listening: 'Listening', denied: 'No microphone. Use the buttons.', lost: 'Voice control lost. Use the buttons.' },
}
// The other languages come from src/shared/tongues. See stageIn.
export const INFO: Record<Exclude<Lang, Trial>, Info> = {
  'en-IN': EN, 'kn-IN': EN,
  'hi-IN': {
    cam: 'कैमरा', more: 'और विकल्प', keep: 'नहीं, जारी रखें', endYes: 'हाँ, ख़त्म करें', gently: 'हाँ, धीरे-धीरे करेंगे', leaveOut: 'इसे छोड़ दें', notToday: 'नहीं, आज इतना ही', tired: 'थक गए हैं', noTime: 'अभी समय नहीं है', tooHard: 'बहुत मुश्किल है', noReason: 'बस समाप्त करें', longer: 'ज़्यादा आराम', skipSet: 'यह सेट छोड़ें', minutes: '{n} मिनट', breakUntil: '{t} तक आराम', noPicture: 'इसका चित्र हमारे पास नहीं है। वैसे ही कीजिए जैसे आपके फ़िज़ियो ने बताया था।',
    of: (n, all) => `एक्सरसाइज़ ${n} / ${all}`, sheet: 'आपकी शीट पर', warning: 'शीट पर चेतावनी', 
    phoneVoice: 'फ़ोन की अपनी आवाज़ चल रही है', mayDim: 'स्क्रीन बंद हो सकती है',
    
    watch: {
      side: 'कैमरे से 2 से 3 मीटर दूर, उसकी तरफ़ साइड करके रहिए। वीडियो फ़ोन में ही रहता है।', front: 'कैमरे से 2 से 3 मीटर दूर, उसकी ओर मुँह करके खड़े होइए। वीडियो फ़ोन में ही रहता है।',
      head: 'कैमरे की ओर मुँह करके बैठिए, सिर और कंधे दिखने चाहिए। वीडियो फ़ोन में ही रहता है।', floor: 'फ़ोन को अपने बगल में नीचे रखिए, ताकि पूरा शरीर दिखे। वीडियो फ़ोन में ही रहता है।',
    },
    learn: 'कैसे करें', following: 'देख रहा हूँ', onlyMirror: 'सिर्फ़ आईना। कैमरा इसे जाँच नहीं सकता।',
    live: { fast: 'धीरे', high: 'थोड़ा नीचे', upright: 'सीधे रहिए', lean: 'छाती ऊपर', shoulders: 'कंधे स्थिर', level: 'ठोड़ी सीधी', elbow: 'कोहनी सीधी', knee_bent: 'घुटना सीधा', knees_close: 'घुटने साथ', heels: 'एड़ियाँ नीचे', hips_low: 'कमर ऊपर', hips_high: 'कमर नीचे', shallow: 'थकान हो तो आराम' },
    counted: 'कैमरे ने गिने', noCamera: 'कैमरा नहीं गिन रहा',
    camera: { ask: 'कैमरे के साथ एक्सरसाइज़ कीजिए', stays: 'वीडियो फ़ोन में ही रहता है। पहली बार लगभग 10 MB डाउनलोड होगा।', later: 'अभी नहीं', on: 'कैमरा चालू करें', off: 'कैमरा बंद करें', starting: 'खुल रहा है', failed: 'कैमरा नहीं मिला', lost: 'कैमरा बंद हो गया', grow: 'कैमरा बड़ा करें', shrink: 'गाइड बड़ा करें' },
    sample: 'नमूना', ask: (q) => `पूछिए “${q}”`,
    anyTime: 'आप कभी भी यह बोलकर रोक सकते हैं।',
    place: { title: 'कैमरा ठीक से रखिए', steady: 'फ़ोन को किसी चीज़ से टिकाइए, ताकि वह हिले नहीं।', light: 'रोशनी आपके सामने हो, पीछे नहीं।', good: 'ठीक है, आप दिख रहे हैं।', skip: 'इसके बिना आगे बढ़ें', again: 'कैमरे की मदद' },
    next: 'इसके बाद', last: 'यह आख़िरी सेट है', check: { ok: 'तैयार', not_seen: 'पीछे जाइए', head_not_seen: 'सिर और कंधे दिखाइए', sideways: 'साइड में घूमिए', face_me: 'कैमरे की ओर देखिए', other_side: 'घूम जाइए' },
    settle: 'आराम से बैठ जाइए या लेट जाइए।', danger: 'सीने में दर्द, साँस लेने में तकलीफ़, सुन्नपन या चक्कर? अभी डॉक्टरी मदद लीजिए।', call: '112 पर कॉल करें',
    mic: { off: 'सिर्फ़ बटन', starting: 'माइक जुड़ रहा है', listening: 'सुन रहा हूँ', denied: 'माइक नहीं मिला। बटन दबाइए।', lost: 'आवाज़ सुनना बंद हो गया। बटन दबाइए।' },
  },
}

const cache = new WeakMap<Tongue, { t: Record<Label, string>; info: Info }>()
/** The words of the exercise screen. `own` is false while the information text is in English. */
export function stageIn(lang: Lang): { t: Record<Label, string>; info: Info; own: boolean } {
  if (!isFar(lang)) return { t: T[lang as 'hi-IN' | 'en-IN'], info: INFO[lang as 'hi-IN' | 'en-IN'], own: lang === 'hi-IN' }
  const own = tongueOf(lang)
  if (!own) return { t: T[lang === 'kn-IN' ? lang : 'en-IN'], info: EN, own: false }
  let made = cache.get(own)
  if (!made) {
    const put = (o: object, at = ''): object => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? (own.stage[at + k] ?? v) : v && typeof v === 'object' ? put(v as object, `${at}${k}.`) : v]))
    const w = words(lang)
    // A button carries the very word the microphone listens for.
    const heard = lang === 'kn-IN' ? {} : { ...Object.fromEntries((['start', 'pause', 'repeat', 'done', 'end'] as const).flatMap((k) => { const h = TRIAL_WORDS[lang].hints.find((x) => x[1] === k); return h ? [[k, h[0]]] : [] })) }
    made = { t: { ...T['en-IN'], ...own.label, ...heard }, info: { ...(put(EN) as Info), of: (n, m) => w('Exercise {n} of {m}', { n, m }) } }
    cache.set(own, made)
  }
  return { ...made, own: true }
}
