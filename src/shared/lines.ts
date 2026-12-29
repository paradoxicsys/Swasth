import type { Angle } from './angles.ts'
import { cueWords } from './cues.ts'
import { BREAKS, type Ask } from './asks.ts'
import { WAYS, type Feels, type Line, type Reason } from './engine.ts'
import { STEPS } from './coach.ts'
import { FORM_CUES, VIEW_CUES, type Cue, type View } from './form.ts'
import { agreedName } from './library.ts'
import { MOVE_WORDS, demoFor, type MoveId } from './moves.ts'
import { POINTS, teaching } from './teach.ts'
import { isFar, tongueOf, type Tongue } from './tongues.ts'
import { TRIAL, TRIAL_COPY, TRIAL_WORDS, type Trial } from './trial.ts'
import type { Exercise, FieldName, Lang, Side } from './types.ts'

// Every sentence the app can speak. Numbers come only from confirmed fields.
// These sentences avoid the pain and stop words, so the speaker cannot trip the
// safety keywords by echo. test/lines.test.ts enforces that.

type Copy = {
  side: Record<Side, string>
  reps: (n: number) => string
  duration: (n: number) => string
  hold: (n: number) => string
  sets: (n: number) => string
  rest: (n: number) => string
  whenReady: string
  fixed: Record<'hold' | 'release' | 'timed_start' | 'open_start' | 'rest_open' | 'paused' | 'ask_pain' | 'cannot_answer' | 'not_on_sheet' | 'pain' | 'severe' | 'finished' | 'ended', string>
  doReps: (n: number) => string
  sideAnswer: Record<Side, string>
  left: Record<'reps' | 'seconds' | 'sheet_reps', (n: number) => string>
  setOf: (set: number, sets: number) => string
  goOn: string
  /** Said just before the sheet's own words. */
  warning: string
  upcoming: (name: string | null) => string
  why: Record<Reason | 'rest' | 'ready' | 'going', string>
  told: Record<'pain' | 'severe', string>
  aside: Record<'slower' | 'own_pace' | 'volume', string>
  /** Before anything ends: see asks.ts. None of them says pain or stop, which the microphone would hear. */
  ask: Record<Ask | 'choices' | 'break' | 'break_over', string>
  /** For doing everything by voice, up to the report. */
  hands: Record<'offer' | 'which' | 'ready' | 'saved' | 'tap' | 'note' | 'noted' | 'failed', string>
  /** From the camera. Always "seems", never "wrong", and never told to push further. */
  cue: Record<Cue, string>
  /** Where to put the phone. */
  place: Record<View, string>
  /** Around a hold: left too soon, back in it, out of the picture, and asked back into it. */
  held: Record<'left' | 'back' | 'unseen' | 'return', string>
  /** Where the figure is seen from now, after they asked for another angle. */
  angle: Record<Angle, string>
  waiting: string
  /** After movements too small to count. Nobody is told to push. */
  small: [string, string, string]
  guided: string
  /** The same, for an exercise that the camera cannot check. */
  mirror: string
  /** Small talk that the app starts, and its answers. */
  talk: Record<'hello' | 'how' | Feels | 'unclear' | 'resumed' | 'ask_physio' | 'off_topic', string>
  /** Other ways to say what comes back again and again. The first way is in `cheer` and `waiting`. */
  ways: Record<'praise' | 'half' | 'last' | 'waiting', [string, string]>
  /** Said along with the count. Languages without it hear only the numbers. */
  cheer?: { half: string; more: (n: number) => string; last: string; praise: string; watched: (n: number) => string }
  /** Swaps "your sheet" for "your plan" when the user typed or changed the value. */
  planNotSheet: [string, string]
}

export const ALL: Record<Exclude<Lang, 'kn-IN' | Trial>, Copy> & { 'kn-IN': Omit<Copy, 'upcoming' | 'why' | 'aside' | 'ask' | 'hands' | 'cue' | 'place' | 'angle' | 'held' | 'small' | 'waiting' | 'guided' | 'mirror' | 'talk' | 'ways'> & { cue: Partial<Copy['cue']> } } = {
  'en-IN': {
    side: { left: 'Left side.', right: 'Right side.', both: 'Both sides.' },
    reps: (n) => `${n} times.`, duration: (n) => `For ${n} seconds.`, hold: (n) => `Hold each one for ${n} seconds.`,
    sets: (n) => (n === 1 ? '1 set.' : `${n} sets.`), rest: (n) => `Rest for ${n} seconds.`,
    whenReady: 'Say start when you are ready.',
    place: {
      side: 'Stand your phone up, 2 to 3 metres away. Turn one side of your body towards it, so I can see all of you.', front: 'Stand your phone up, 2 to 3 metres away. Face it, so I can see all of you.',
      head: 'Stand your phone up in front of you. Sit facing it, so I can see your head and shoulders.', floor: 'Stand your phone up low down, 2 to 3 metres to your side, so I can see all of you when you are down.',
    },
    angle: { side: 'Here it is from the side.', front: 'Here it is from the front.', behind: 'Here it is from behind.', feet: 'Here it is from the feet.', head: 'Here it is from the head.' },
    held: { left: 'I have kept your time. Return to the hold, if it is comfortable.', back: 'Good, keep holding.', unseen: 'I can’t see you.', return: 'Come back into the picture.' },
    small: ['Nearly. A little more, if it is comfortable.', 'A smaller movement is fine too. Please count those yourself.', 'You can rest for a moment if you like.'],
    talk: {
      hello: 'How are you feeling today?', how: 'How did that one feel?', good: 'Good to hear.', hard: 'That is fine. You can make it smaller. I will go slower too.',
      tired: 'Take your time. If you want a longer rest, just tell me.', unclear: 'Sorry, I missed that. You can ask me how many are left.', resumed: 'All right, let us carry on.',
      ask_physio: 'That is a question for your physio. I have noted it for them.', off_topic: 'I can only help with your exercises.',
    },
    ways: { praise: ['Strong work.', 'Good work. You kept at it.'], half: ['You are halfway.', 'Half of them are behind you.'], last: ['This is the last rep.', 'And one last time.'], waiting: ['I am watching. I count when you move.', 'There is plenty of time. I count each time you move.'] },
    waiting: 'Begin when you like. I count when I see you move.', guided: 'Please follow my count.', mirror: 'For this one, watch the figure and follow my count.',
    cheer: { half: 'Halfway there.', more: (n) => `Just ${n} more to go.`, last: 'One more, the last rep.', praise: 'Excellent! You did it.', watched: (n) => `${n} times, at your own speed. I will count for you.` },
    doReps: (n) => `${n} times, at your own speed. Say done when you finish.`,
    sideAnswer: { left: 'Your sheet says the left side.', right: 'Your sheet says the right side.', both: 'Your sheet says both sides.' },
    left: { reps: (n) => `${n} left in this set.`, seconds: (n) => `${n} seconds left in this set.`, sheet_reps: (n) => `Your sheet says ${n} times.` },
    setOf: (set, sets) => `This is set ${set} of ${sets}.`, goOn: 'Say start to go on.', planNotSheet: ['Your sheet', 'Your plan'],
    warning: 'Your sheet has a warning.', upcoming: (name) => (name ? `After this exercise comes ${name}.` : 'This is the last exercise.'),
    why: {
      idle: 'I did not see you move for a while.', lost: 'I could not see you any more.', heard: 'I thought you asked for a break.', button: 'You pressed the button for a break.', phone: 'The phone was asleep, or this app was not on the screen.',
      check: 'I was checking that you are all right.', question: 'I was answering your question.', rest: 'That set is over. This is your rest.', ready: 'I am ready when you are.', going: 'The exercise was still going when you asked.',
    },
    told: { pain: 'You told me about pain or a problem.', severe: 'You told me about a serious symptom.' },
    hands: { offer: 'You have not finished {name}. We can do it now.', which: 'Which exercise? Say its name or its number.', ready: 'Your report is ready. I can read it aloud, save it as a PDF, write a note, or open it to send.', saved: 'The PDF is saved on this phone.', tap: 'Your report is open. To send it, the phone needs one tap on the green button.', note: 'Tell me your note now.', noted: 'I have added it to your report.', failed: 'That did not work. Please use the buttons on the screen.' },
    ask: {
      feel: 'Okay, rest for a moment. How does it feel now? Do you feel able to go on, gently?',
      end: 'You can rest a little and carry on. Or shall we finish for today?',
      reason: 'Okay, that is all for today. May I ask why? Are you tired, short of time, or is there any discomfort?',
      later: 'All right. How long a break would you like? Five minutes, fifteen, or half an hour?',
      choices: 'Okay, taking a break. Shall we go on in a moment, rest for longer, leave out this set, or finish for today? If anything feels uncomfortable, tell me.',
      break: 'Rest well. I will remind you in {n} minutes. Please keep this app open.', break_over: 'Your break is over. Shall we go on? Say start when you are ready.',
    },
    aside: { slower: 'Okay, I will count more slowly.', own_pace: 'Take your time. This one goes at your own speed.', volume: 'Please use the volume buttons on your phone.' },
    cue: {
      heels: 'Your heels seem to lift. Try keeping them down, if that is comfortable.',
      lean: 'You seem to lean far forward. Try lifting your chest, if that is comfortable.',
      hips_low: 'Your hips seem to drop. Try keeping your body in one line, if that is comfortable.',
      hips_high: 'Your hips seem high. Try keeping your body in one line, if that is comfortable.',
      fast: 'Gently. Try taking a little more time.',
      high: 'That seems higher than you need. A little lower is fine.',
      upright: 'You seem to be leaning. Try to stay tall.',
      shoulders: 'Your shoulders seem to turn too. Try turning only your head.',
      level: 'Your head seems to tilt. Try keeping your chin level.',
      elbow: 'Your elbow seems to bend. Straighten it a little, if that is comfortable.',
      knee_bent: 'Your knee seems to bend. Straighten it a little, if that is comfortable.',
      knees_close: 'Your knee seems to move forward. Try keeping your knees side by side.',
      better: 'Thank you. That looks better.',
      head_not_seen: 'I cannot see your head and shoulders. Please come into the picture.',
      face_me: 'Please turn to face the camera.',
      other_side: 'Please turn around, so that the side you are exercising faces the camera.',
      shallow: 'Those looked smaller than your first ones. Take a rest if you are tired.',
      not_seen: 'I cannot see your whole body. Please move back a little.',
      sideways: 'Please turn, so that one side of your body faces the camera.',
    },
    fixed: {
      hold: 'Hold.', release: 'Release.', timed_start: 'Begin.',
      open_start: 'Your sheet does not give a count. Follow what your physio told you, and say done when you finish.',
      rest_open: 'That set is over. Say start when you are ready for the next set.',
      paused: 'Okay. Say start to go on, or end session to finish.',
      ask_pain: 'I have paused. Are you in pain? Yes or no?',
      cannot_answer: 'I can only read your sheet to you. Please ask your physio about that. Say start to go on.',
      not_on_sheet: 'Your sheet does not say that. I have noted the question for your physio. Say start to go on.',
      pain: 'We have stopped. Please rest, and do not continue this session. Tell your physio about this before you exercise again.',
      severe: 'We have stopped. Please get urgent medical help now. Call 112, or ask someone near you to call.',
      finished: 'That was the last exercise on your sheet. Here is your summary.',
      ended: 'The session has ended. Here is your summary.',
    },
  },
  'hi-IN': {
    side: { left: 'बाईं तरफ़।', right: 'दाईं तरफ़।', both: 'दोनों तरफ़।' },
    reps: (n) => `${n} बार।`, duration: (n) => `${n} सेकंड तक।`, hold: (n) => `हर बार ${n} सेकंड होल्ड कीजिए।`,
    sets: (n) => `${n} सेट।`, rest: (n) => `${n} सेकंड आराम कीजिए।`,
    whenReady: 'तैयार होने पर बोलिए, शुरू।',
    place: {
      side: 'फ़ोन को 2 से 3 मीटर दूर खड़ा करके रखिए। शरीर की एक तरफ़ उसकी ओर कीजिए, ताकि मुझे आप पूरे दिखें।', front: 'फ़ोन को 2 से 3 मीटर दूर खड़ा करके रखिए। उसकी ओर मुँह कीजिए, ताकि मुझे आप पूरे दिखें।',
      head: 'फ़ोन को अपने सामने खड़ा करके रखिए। उसकी ओर मुँह करके बैठिए, ताकि मुझे सिर और कंधे दिखें।', floor: 'फ़ोन को अपनी बगल में, 2 से 3 मीटर दूर, नीचे खड़ा करके रखिए, ताकि नीचे आने पर भी मुझे आप पूरे दिखें।',
    },
    angle: { side: 'देखिए, यह रहा साइड से।', front: 'देखिए, यह रहा सामने से।', behind: 'देखिए, यह रहा पीछे से।', feet: 'देखिए, यह रहा पैरों की तरफ़ से।', head: 'देखिए, यह रहा सिर की तरफ़ से।' },
    held: { left: 'आपका समय बचा रखा है। सहज लगे तो वापस उसी स्थिति में आइए।', back: 'अच्छा, ऐसे ही रहिए।', unseen: 'आप तस्वीर से बाहर हैं।', return: 'वापस तस्वीर में आइए।' },
    small: ['सहज लगे तो थोड़ा सा और।', 'छोटी हरकत भी ठीक है। उन्हें ख़ुद गिनते रहिए।', 'चाहें तो थोड़ी देर आराम कर लीजिए।'],
    talk: {
      hello: 'आज आप कैसा महसूस कर रहे हैं?', how: 'यह वाला कैसा लगा?', good: 'सुनकर अच्छा लगा।', hard: 'ठीक है, इसे छोटा करके भी कर सकते हैं। मेरी रफ़्तार भी कम रहेगी।',
      tired: 'इत्मीनान से कीजिए। ज़्यादा आराम चाहिए, तो बता दीजिए।', unclear: 'माफ़ कीजिए, वह बात छूट गई। आप पूछ सकते हैं कि कितने बाकी हैं।', resumed: 'चलिए, अब जारी रखते हैं।',
      ask_physio: 'यह सवाल आपके फ़िज़ियो के लिए है। मैंने इसे उनके लिए लिख लिया है।', off_topic: 'मेरी मदद सिर्फ़ आपकी एक्सरसाइज़ के लिए है।',
    },
    ways: { praise: ['बहुत अच्छे!', 'शाबाश! आप लगे रहे।'], half: ['आप आधे रास्ते पर हैं।', 'आधी गिनती हो चुकी।'], last: ['यह आख़िरी बार है।', 'अब आख़िरी वाला।'], waiting: ['मेरा ध्यान आप पर है। आपके हिलने पर गिनती होगी।', 'आपके पास पूरा समय है। आप हिलेंगे, तब गिनती होगी।'] },
    waiting: 'जब चाहें तब कीजिए। आप हिलेंगे, तो गिनती होगी।', guided: 'मेरी गिनती के साथ कीजिए।', mirror: 'इसे चित्र को देखकर, मेरी गिनती के साथ कीजिए।',
    cheer: { half: 'आधा रास्ता पार।', more: (n) => `सिर्फ़ ${n} और।`, last: 'एक और, यह आख़िरी है।', praise: 'बहुत बढ़िया! आपने कर दिखाया।', watched: (n) => `${n} बार, अपनी रफ़्तार से। गिनती मुझ पर छोड़िए।` },
    doReps: (n) => `${n} बार, अपनी रफ़्तार से। पूरा होने पर बोलिए, हो गया।`,
    sideAnswer: { left: 'आपकी शीट पर बाईं तरफ़ लिखा है।', right: 'आपकी शीट पर दाईं तरफ़ लिखा है।', both: 'आपकी शीट पर दोनों तरफ़ लिखा है।' },
    left: { reps: (n) => `इस सेट में ${n} बार बाकी है।`, seconds: (n) => `इस सेट में ${n} सेकंड बाकी हैं।`, sheet_reps: (n) => `आपकी शीट पर ${n} बार लिखा है।` },
    setOf: (set, sets) => `यह ${sets} में से सेट ${set} है।`, goOn: 'जारी रखने के लिए बोलिए, शुरू।', planNotSheet: ['आपकी शीट पर', 'आपके प्लान में'],
    warning: 'आपकी शीट पर चेतावनी है।', upcoming: (name) => (name ? `इस एक्सरसाइज़ के बाद है, ${name}।` : 'यह आख़िरी एक्सरसाइज़ है।'),
    why: {
      idle: 'मुझे थोड़ी देर से कोई हलचल नहीं दिखी।', lost: 'आप मुझे दिखना बंद हो गए थे।', heard: 'मुझे लगा आपने थोड़ा रुकने को कहा।', button: 'आपने रोकने वाला बटन दबाया था।', phone: 'फ़ोन की स्क्रीन बंद थी, या यह ऐप स्क्रीन पर नहीं था।',
      check: 'मुझे देखना था कि आप ठीक हैं या नहीं।', question: 'आपके सवाल का जवाब दिया जा रहा था।', rest: 'सेट पूरा हुआ। यह आराम का समय है।', ready: 'आप तैयार हों, तो मैं भी तैयार हूँ।', going: 'आपके पूछने तक एक्सरसाइज़ चल रही थी।',
    },
    told: { pain: 'आपने दर्द या परेशानी बताई थी।', severe: 'आपने एक गंभीर लक्षण बताया था।' },
    hands: { offer: '{name} अभी पूरी नहीं हुई है। हम इसे अब कर सकते हैं।', which: 'कौन सी एक्सरसाइज़? उसका नाम या नंबर बोलिए।', ready: 'आपकी रिपोर्ट तैयार है। आप इसे सुन सकते हैं, PDF में सेव करवा सकते हैं, नोट लिखवा सकते हैं, या भेजने के लिए खुलवा सकते हैं।', saved: 'PDF इस फ़ोन पर सेव हो गई है।', tap: 'रिपोर्ट खुल गई है। भेजने के लिए फ़ोन पर हरा बटन एक बार दबाना होगा।', note: 'अब अपना नोट बोलिए।', noted: 'मैंने इसे रिपोर्ट में जोड़ दिया है।', failed: 'यह नहीं हो पाया। स्क्रीन के बटन इस्तेमाल कीजिए।' },
    ask: {
      feel: 'ठीक है, थोड़ा आराम कीजिए। अब कैसा लग रहा है? क्या आप धीरे-धीरे आगे कर पाएँगे?',
      end: 'आप चाहें तो थोड़ा आराम करके आगे कर सकते हैं। या आज के लिए यहीं समाप्त करें?',
      reason: 'ठीक है, यहीं समाप्त करते हैं। क्या वजह है? थकान है, समय कम है, या कोई असुविधा हो रही है?',
      later: 'ठीक है। कितनी देर आराम करना है? पाँच मिनट, पंद्रह मिनट, या आधा घंटा?',
      choices: 'ठीक है, थोड़ा आराम। अभी आगे करेंगे, ज़्यादा देर आराम करेंगे, यह सेट रहने दें, या आज के लिए समाप्त करें? कोई असुविधा हो, तो बताइए।',
      break: 'आराम कीजिए। {n} मिनट बाद याद दिलाया जाएगा। यह ऐप खुला रखिए।', break_over: 'आराम का समय पूरा हुआ। आगे करें? तैयार होने पर बोलिए, शुरू।',
    },
    aside: { slower: 'ठीक है, अब गिनती धीरे होगी।', own_pace: 'आराम से कीजिए। यह आपकी अपनी रफ़्तार से होता है।', volume: 'फ़ोन के वॉल्यूम बटन से आवाज़ बदलिए।' },
    cue: {
      heels: 'लगता है एड़ियाँ उठ रही हैं। सहज लगे, तो उन्हें ज़मीन पर रखिए।',
      lean: 'लगता है शरीर काफ़ी सामने झुक रहा है। सहज लगे, तो छाती थोड़ी ऊपर रखिए।',
      hips_low: 'लगता है कमर नीचे जा रही है। सहज लगे, तो शरीर एक सीध में रखिए।',
      hips_high: 'लगता है कमर ऊपर उठ रही है। सहज लगे, तो शरीर एक सीध में रखिए।',
      fast: 'इत्मीनान से। थोड़ा और समय लीजिए।',
      high: 'लगता है यह ज़रूरत से ऊपर जा रहा है। थोड़ा नीचे भी ठीक है।',
      upright: 'लगता है शरीर झुक रहा है। सीधे रहने की कोशिश कीजिए।',
      shoulders: 'लगता है कंधे भी घूम रहे हैं। सिर्फ़ गर्दन घुमाइए।',
      level: 'लगता है सिर एक तरफ़ झुक रहा है। ठोड़ी सीधी रखिए।',
      elbow: 'लगता है कोहनी मुड़ रही है। सहज लगे, तो थोड़ी सीधी कीजिए।',
      knee_bent: 'लगता है घुटना मुड़ रहा है। सहज लगे, तो थोड़ा सीधा कीजिए।',
      knees_close: 'लगता है घुटना सामने जा रहा है। दोनों घुटने साथ-साथ रखिए।',
      better: 'धन्यवाद। अब बेहतर लग रहा है।',
      head_not_seen: 'मुझे आपका सिर और कंधे नहीं दिख रहे। कैमरे के सामने आइए।',
      face_me: 'कैमरे की ओर मुँह कीजिए।',
      other_side: 'घूम जाइए, ताकि जिस तरफ़ की एक्सरसाइज़ है वह कैमरे को दिखे।',
      shallow: 'हरकत पहले से थोड़ी छोटी दिखी। थकान लगे तो आराम कीजिए।',
      not_seen: 'मुझे आपका पूरा शरीर नहीं दिख रहा। थोड़ा पीछे जाइए।',
      sideways: 'थोड़ा घूम जाइए, ताकि कैमरे को आपके शरीर की एक तरफ़ दिखे।',
    },
    fixed: {
      hold: 'होल्ड।', release: 'ढीला छोड़िए।', timed_start: 'शुरू कीजिए।',
      open_start: 'आपकी शीट पर गिनती नहीं लिखी है। जैसा फ़िज़ियो ने बताया था वैसे कीजिए, और पूरा होने पर बोलिए, हो गया।',
      rest_open: 'यह सेट पूरा हुआ। अगले सेट के लिए तैयार होने पर बोलिए, शुरू।',
      paused: 'ठीक है। जारी रखने के लिए बोलिए, शुरू। ख़त्म करने के लिए बोलिए, बंद करो।',
      ask_pain: 'मैंने रोक दिया है। क्या आपको दर्द हो रहा है? हाँ या नहीं?',
      cannot_answer: 'मुझे सिर्फ़ वही पता है जो आपकी शीट पर लिखा है। यह सवाल अपने फ़िज़ियो से पूछिए। जारी रखने के लिए बोलिए, शुरू।',
      not_on_sheet: 'यह आपकी शीट पर नहीं लिखा है। मैंने यह सवाल आपके फ़िज़ियो के लिए लिख लिया है। जारी रखने के लिए बोलिए, शुरू।',
      pain: 'हमने एक्सरसाइज़ रोक दी है। आराम कीजिए और यह सेशन आगे मत कीजिए। दोबारा एक्सरसाइज़ करने से पहले अपने फ़िज़ियो को यह बताइए।',
      severe: 'हमने एक्सरसाइज़ रोक दी है। अभी तुरंत डॉक्टरी मदद लीजिए। 112 पर कॉल कीजिए, या पास में किसी से कॉल करने को कहिए।',
      finished: 'आपकी शीट की आख़िरी एक्सरसाइज़ पूरी हुई। यह रहा आपका सारांश।',
      ended: 'सेशन समाप्त हुआ। यह रहा आपका सारांश।',
    },
  },
  'kn-IN': {
    warning: 'ನಿಮ್ಮ ಹಾಳೆಯಲ್ಲಿ ಒಂದು ಎಚ್ಚರಿಕೆ ಇದೆ.',
    told: { pain: 'ನೋವು ಅಥವಾ ತೊಂದರೆ ಇದೆ ಎಂದು ನೀವು ಹೇಳಿದ್ದಿರಿ.', severe: 'ಗಂಭೀರ ಲಕ್ಷಣ ಇದೆ ಎಂದು ನೀವು ಹೇಳಿದ್ದಿರಿ.' },
    side: { left: 'ಎಡಭಾಗ.', right: 'ಬಲಭಾಗ.', both: 'ಎರಡೂ ಬದಿ.' },
    reps: (n) => `${n} ಬಾರಿ.`, duration: (n) => `${n} ಸೆಕೆಂಡು.`, hold: (n) => `ಪ್ರತಿ ಬಾರಿ ${n} ಸೆಕೆಂಡು ಹಿಡಿದಿಡಿ.`,
    sets: (n) => `${n} ಸೆಟ್.`, rest: (n) => `${n} ಸೆಕೆಂಡು ವಿಶ್ರಾಂತಿ.`,
    whenReady: 'ಸಿದ್ಧವಾದಾಗ ಶುರು ಎಂದು ಹೇಳಿ.',
    doReps: (n) => `${n} ಬಾರಿ, ನಿಮ್ಮದೇ ವೇಗದಲ್ಲಿ. ಆದ ಮೇಲೆ ಆಯ್ತು ಎಂದು ಹೇಳಿ.`,
    sideAnswer: { left: 'ನಿಮ್ಮ ಹಾಳೆಯಲ್ಲಿ ಎಡಭಾಗ ಎಂದು ಬರೆದಿದೆ.', right: 'ನಿಮ್ಮ ಹಾಳೆಯಲ್ಲಿ ಬಲಭಾಗ ಎಂದು ಬರೆದಿದೆ.', both: 'ನಿಮ್ಮ ಹಾಳೆಯಲ್ಲಿ ಎರಡೂ ಬದಿ ಎಂದು ಬರೆದಿದೆ.' },
    left: { reps: (n) => `ಈ ಸೆಟ್‌ನಲ್ಲಿ ಇನ್ನೂ ${n} ಬಾರಿ ಇದೆ.`, seconds: (n) => `ಈ ಸೆಟ್‌ನಲ್ಲಿ ಇನ್ನೂ ${n} ಸೆಕೆಂಡು ಇದೆ.`, sheet_reps: (n) => `ನಿಮ್ಮ ಹಾಳೆಯಲ್ಲಿ ${n} ಬಾರಿ ಎಂದು ಬರೆದಿದೆ.` },
    setOf: (set, sets) => `ಇದು ${sets} ರಲ್ಲಿ ${set} ನೇ ಸೆಟ್.`, goOn: 'ಮುಂದುವರಿಸಲು ಶುರು ಎಂದು ಹೇಳಿ.', planNotSheet: ['ನಿಮ್ಮ ಹಾಳೆಯಲ್ಲಿ', 'ನಿಮ್ಮ ಯೋಜನೆಯಲ್ಲಿ'],
    cue: {
      heels: 'ಹಿಮ್ಮಡಿಗಳು ಮೇಲೇಳುತ್ತಿರುವಂತೆ ಕಾಣುತ್ತಿದೆ. ಆರಾಮವಾಗಿದ್ದರೆ ನೆಲದ ಮೇಲೆ ಇಡಿ.',
      lean: 'ದೇಹ ತುಂಬಾ ಮುಂದಕ್ಕೆ ಬಾಗುತ್ತಿರುವಂತೆ ಕಾಣುತ್ತಿದೆ. ಆರಾಮವಾಗಿದ್ದರೆ ಎದೆಯನ್ನು ಸ್ವಲ್ಪ ಮೇಲೆ ಇಡಿ.',
      hips_low: 'ಸೊಂಟ ಕೆಳಗೆ ಹೋಗುತ್ತಿರುವಂತೆ ಕಾಣುತ್ತಿದೆ. ಆರಾಮವಾಗಿದ್ದರೆ ದೇಹವನ್ನು ನೇರವಾಗಿ ಇಡಿ.',
      hips_high: 'ಸೊಂಟ ಮೇಲೆ ಇರುವಂತೆ ಕಾಣುತ್ತಿದೆ. ಆರಾಮವಾಗಿದ್ದರೆ ದೇಹವನ್ನು ನೇರವಾಗಿ ಇಡಿ.',
      fast: 'ಸ್ವಲ್ಪ ವೇಗವಾಯಿತು. ಇನ್ನೂ ಸ್ವಲ್ಪ ಸಮಯ ತೆಗೆದುಕೊಳ್ಳಿ.',
      shallow: 'ಮೊದಲಿಗಿಂತ ಸ್ವಲ್ಪ ಕಡಿಮೆ ಎನಿಸಿತು. ದಣಿದಿದ್ದರೆ ವಿಶ್ರಾಂತಿ ತೆಗೆದುಕೊಳ್ಳಿ.',
      not_seen: 'ನಿಮ್ಮ ಪೂರ್ತಿ ದೇಹ ಕಾಣುತ್ತಿಲ್ಲ. ಸ್ವಲ್ಪ ಹಿಂದೆ ಹೋಗಿ.',
      sideways: 'ದೇಹದ ಒಂದು ಬದಿ ಕ್ಯಾಮೆರಾಗೆ ಕಾಣುವಂತೆ ತಿರುಗಿ.',
    },
    fixed: {
      hold: 'ಹಿಡಿದಿಡಿ.', release: 'ಸಡಿಲಿಸಿ.', timed_start: 'ಶುರು ಮಾಡಿ.',
      open_start: 'ನಿಮ್ಮ ಹಾಳೆಯಲ್ಲಿ ಎಣಿಕೆ ಬರೆದಿಲ್ಲ. ಫಿಸಿಯೋ ಹೇಳಿದಂತೆ ಮಾಡಿ, ಆದ ಮೇಲೆ ಆಯ್ತು ಎಂದು ಹೇಳಿ.',
      rest_open: 'ಈ ಸೆಟ್ ಆಯಿತು. ಮುಂದಿನ ಸೆಟ್‌ಗೆ ಸಿದ್ಧವಾದಾಗ ಶುರು ಎಂದು ಹೇಳಿ.',
      paused: 'ಸರಿ. ಮುಂದುವರಿಸಲು ಶುರು ಎಂದು ಹೇಳಿ. ಕೊನೆಗೊಳಿಸಲು ಮುಗಿಸಿ ಎಂದು ಹೇಳಿ.',
      ask_pain: 'ನಾನು ನಿಲ್ಲಿಸಿದ್ದೇನೆ. ನಿಮಗೆ ನೋವು ಆಗುತ್ತಿದೆಯೇ? ಹೌದು ಅಥವಾ ಇಲ್ಲ?',
      cannot_answer: 'ನಾನು ನಿಮ್ಮ ಹಾಳೆಯನ್ನು ಮಾತ್ರ ಓದಬಲ್ಲೆ. ಇದನ್ನು ನಿಮ್ಮ ಫಿಸಿಯೋ ಅವರನ್ನು ಕೇಳಿ. ಮುಂದುವರಿಸಲು ಶುರು ಎಂದು ಹೇಳಿ.',
      not_on_sheet: 'ಇದು ನಿಮ್ಮ ಹಾಳೆಯಲ್ಲಿ ಬರೆದಿಲ್ಲ. ಈ ಪ್ರಶ್ನೆಯನ್ನು ನಿಮ್ಮ ಫಿಸಿಯೋಗಾಗಿ ಬರೆದುಕೊಂಡಿದ್ದೇನೆ. ಮುಂದುವರಿಸಲು ಶುರು ಎಂದು ಹೇಳಿ.',
      pain: 'ವ್ಯಾಯಾಮವನ್ನು ನಿಲ್ಲಿಸಿದ್ದೇವೆ. ವಿಶ್ರಾಂತಿ ತೆಗೆದುಕೊಳ್ಳಿ, ಈ ಸೆಷನ್ ಮುಂದುವರಿಸಬೇಡಿ. ಮತ್ತೆ ವ್ಯಾಯಾಮ ಮಾಡುವ ಮೊದಲು ನಿಮ್ಮ ಫಿಸಿಯೋಗೆ ತಿಳಿಸಿ.',
      severe: 'ವ್ಯಾಯಾಮವನ್ನು ನಿಲ್ಲಿಸಿದ್ದೇವೆ. ಈಗಲೇ ತುರ್ತು ವೈದ್ಯಕೀಯ ಸಹಾಯ ಪಡೆಯಿರಿ. 112 ಗೆ ಕರೆ ಮಾಡಿ, ಅಥವಾ ಹತ್ತಿರದವರಿಗೆ ಕರೆ ಮಾಡಲು ಹೇಳಿ.',
      finished: 'ನಿಮ್ಮ ಹಾಳೆಯ ಕೊನೆಯ ವ್ಯಾಯಾಮ ಆಯಿತು. ನಿಮ್ಮ ಸಾರಾಂಶ ಇಲ್ಲಿದೆ.',
      ended: 'ಸೆಷನ್ ಕೊನೆಗೊಂಡಿದೆ. ನಿಮ್ಮ ಸಾರಾಂಶ ಇಲ್ಲಿದೆ.',
    },
  },
}

// Where a language has no line of its own yet, the one from tongues.ts is used, and the English one if that is missing too.
const { upcoming, why, aside, ask, hands, cue, place, angle, held, small, waiting, guided, mirror, talk, ways } = ALL['en-IN']
const WRITTEN: Record<Lang, Copy> = {
  ...ALL, 'kn-IN': { ...ALL['kn-IN'], upcoming, why, aside, ask, hands, place, angle, held, small, waiting, guided, mirror, talk, ways, cue: { ...cue, ...ALL['kn-IN'].cue } },
  ...(Object.fromEntries(TRIAL.map((l) => [l, { ...TRIAL_COPY[l], upcoming, why, aside, ask, hands, place, angle, held, small, waiting, guided, mirror, talk, ways, cue: { ...cue, ...TRIAL_COPY[l].cue } }])) as Record<Trial, Copy>),
}

const complete = new WeakMap<Tongue, Copy>()
function copyIn(lang: Lang): Copy {
  const own = tongueOf(lang), c = WRITTEN[lang]
  if (!own || !isFar(lang)) return c
  let all = complete.get(own)
  if (!all) {
    const mapped = <K extends string>(at: string, lines: Record<K, string>, mine: Partial<Record<K, string>> = {}) => Object.fromEntries(Object.entries<string>(lines).map(([k, en]) => [k, own.say[`${at}.${k}`] ?? mine[k as K] ?? en])) as Record<K, string>
    const next = own.say.upcoming, last = own.say.last, kind = (k: string) => own.say[`cheer.${k}`], { half, more, last: end, praise, watched } = { half: kind('half'), more: kind('more'), last: kind('last'), praise: kind('praise'), watched: kind('watched') }
    all = {
      ...c, why: mapped('why', why), aside: mapped('aside', aside), ask: mapped('ask', ask), hands: mapped('hands', hands), place: mapped('place', place), angle: mapped('angle', angle), held: mapped('held', held), small: [0, 1, 2].map((n) => own.say[`small.${n}`] ?? small[n]) as Copy['small'], waiting: own.say.waiting ?? waiting, guided: own.say.guided ?? guided, mirror: own.say.mirror ?? mirror, talk: mapped('talk', talk),
      ways: Object.fromEntries(Object.entries(ways).map(([k, en]) => [k, en.map((x, n) => own.say[`ways.${k}.${n}`] ?? x)])) as Copy['ways'],
      ...(half && more && end && praise && watched && { cheer: { half, last: end, praise, more: (n: number) => more.replace('{n}', `${n}`), watched: (n: number) => watched.replace('{n}', `${n}`) } }), cue: mapped('cue', cue, (lang === 'kn-IN' ? ALL['kn-IN'] : TRIAL_COPY[lang]).cue),
      upcoming: next && last ? (name) => (name ? next.replace('{name}', name) : last) : upcoming,
    }
    complete.set(own, all)
  }
  return all
}

const sentence = (s: string) => (/[.।!?]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`)

/** Something kind at the right moments: halfway, three to go, and the last one. `left` counts what is still to do. */
function counted(n: number, left: number, e: Exercise, c: Copy, way = 0): string {
  const all = e.repetitions, say = c.cheer
  const extra = !all || !say ? null : left === 1 && all >= 3 ? c.ways.last[way - 1] ?? say.last : left === 3 && all >= 6 ? say.more(3) : all >= 8 && left === Math.floor(all / 2) ? c.ways.half[way - 1] ?? say.half : null
  return extra ? `${n}. ${extra}` : `${n}.`
}
/** Only a number, which the screen already shows. */
export const isPlainCount = (text: string) => /^\d+\.$/.test(text)

/** `shown`: the exercises whose picture the user has said yes to. Only those get our name for the movement. */
export function render(line: Line, e: Exercise, lang: Lang, shown: readonly string[] = []): string {
  const { praise, ...rest } = line, { cheer, ways } = copyIn(lang), text = words(rest as Line, e, lang, shown).trim()
  // Praise says by itself that the set is over.
  if (praise && cheer && line.kind === 'rest_open' && line.quiet) return ways.praise[(line.way ?? 0) - 1] ?? cheer.praise
  return praise && cheer ? `${ways.praise[(line.way ?? 0) - 1] ?? cheer.praise} ${text}` : text
}
/** Without its last sentence, which is the one about how to go on. */
const short = (text: string) => text.match(/^(.*[.।!?])\s+[^.।!?]+[.।!?]?$/u)?.[1] ?? text
function words(line: Line, e: Exercise, lang: Lang, shown: readonly string[]): string {
  const all = copyIn(lang), c = line.quiet ? { ...all, whenReady: '', goOn: '' } : all
  const from = (f: FieldName, text: string) => (e.source_text === null || e.fields[f].status === 'edited' ? text.replace(...c.planNotSheet) : text)
  switch (line.kind) {
    case 'instruction': {
      const how = e.spoken[lang] ?? e.instruction_text, name = agreedName(e, lang, shown) ?? e.name
      return [
        line.seen && c.angle[line.seen], name && sentence(name), e.side && c.side[e.side], how && sentence(how),
        e.repetitions && c.reps(e.repetitions), e.duration_seconds && c.duration(e.duration_seconds),
        e.hold_seconds && c.hold(e.hold_seconds), e.sets && c.sets(e.sets), !line.more && c.whenReady,
      ].filter(Boolean).join(' ')
    }
    case 'brief': {
      const [, how, watch] = teaching(demoFor(e)!.id, lang)
      // Where the sheet says how to do it, that has just been read out, so only the thing to watch is left to say.
      return [!(e.spoken[lang] ?? e.instruction_text) && how, watch, !line.more && c.whenReady].filter(Boolean).join(' ')
    }
    case 'place': return c.place[line.view]
    case 'waiting': return c.ways.waiting[(line.way ?? 0) - 1] ?? c.waiting
    case 'call': return all.whenReady
    case 'ask_physio':
    case 'off_topic': return line.go ? `${c.talk[line.kind]} ${c.goOn}` : c.talk[line.kind]
    case 'hello':
    case 'how':
    case 'good':
    case 'hard':
    case 'tired':
    case 'unclear':
    case 'resumed': return c.talk[line.kind]
    case 'small': return c.small[line.n]
    case 'angle': return c.angle[line.seen]
    case 'hold_left': return c.held.left
    case 'hold_back': return c.held.back
    case 'unseen': return line.lost ? `${c.held.unseen} ${c.held.return} ${c.goOn}` : c.held.unseen
    case 'guided': return line.mirror ? c.mirror : c.guided
    case 'form': return [teaching(demoFor(e)!.id, lang)[line.n], !line.more && c.whenReady].filter(Boolean).join(' ')
    case 'warning': return [
      from('precautions_text', c.warning), sentence(e.precautions_text!), !line.go && c.whenReady,
    ].filter(Boolean).join(' ')
    case 'upcoming': return `${c.upcoming(line.next && (agreedName(line.next, lang, shown) ?? line.next.name))} ${c.goOn}`
    case 'why': return `${c.why[line.reason]} ${c.goOn}`
    case 'reply': return line.go ? `${sentence(line.text)} ${c.goOn}` : sentence(line.text)
    case 'slower':
    case 'own_pace':
    case 'volume': return line.go ? `${c.aside[line.kind]} ${c.goOn}` : c.aside[line.kind]
    case 'pain':
    case 'severe': return line.why ? `${c.told[line.kind]} ${c.fixed[line.kind]}` : c.fixed[line.kind]
    // Two or three words for somebody who is moving. The whole sentence is for between the sets.
    case 'cue': return line.step ? sentence(cueWords(line.cue, line.step, lang)) : c.cue[line.cue]
    case 'feel':
    case 'end':
    case 'reason':
    case 'later':
    case 'choices':
    case 'break_over': return c.ask[line.kind]
    case 'break': return c.ask.break.replace('{n}', `${line.minutes}`)
    case 'which': return c.hands.which
    // The paused line ends with how to go on and how to finish, which is just what is asked here.
    case 'offer': return `${c.hands.offer.replace('{name}', agreedName(line.next, lang, shown) ?? line.next.name ?? '')} ${c.fixed.paused.replace(/^[^.।]+[.।]\s*/u, '')}`
    // Said as the repetition begins, so this one is still to do.
    case 'count': return counted(line.n, e.repetitions! - line.n + 1, e, c, line.way)
    case 'tally': return counted(line.n, (e.repetitions ?? 0) - line.n, e, c, line.way)
    // They know by now who counts, and that they say when they have finished.
    case 'do_reps': return line.set && e.sets ? (line.set > 2 ? c.setOf(line.set, e.sets) : `${c.setOf(line.set, e.sets)} ${c.reps(e.repetitions!)}`) : line.watched && c.cheer ? c.cheer.watched(e.repetitions!) : c.doReps(line.left ?? e.repetitions!)
    case 'rest_timed': return c.rest(e.rest_seconds!)
    case 'side': return `${from('side', c.sideAnswer[e.side!])} ${c.goOn}`
    case 'not_on_sheet': return from(line.topic === 'side' ? 'side' : 'repetitions', line.quiet ? short(c.fixed.not_on_sheet) : c.fixed.not_on_sheet)
    case 'left': return [from('repetitions', c.left[line.unit](line.n)), e.sets && e.sets > 1 && c.setOf(line.set, e.sets), c.goOn].filter(Boolean).join(' ')
    default: return line.quiet ? short(c.fixed[line.kind]) : c.fixed[line.kind]
  }
}

/** The same line for someone without a microphone: it names the button to press, not a word to say. */
export const byTouch = (text: string) => text
  .replace('or end session to finish', 'or End to finish').replace(/\bSay start\b/g, 'Press Start').replace(/\bsay start\b/g, 'press Start')
  .replace(/\bSay done\b/g, 'Press Done').replace(/\bsay done\b/g, 'press Done')
  .replace(/बोलिए, (शुरू|हो गया|बंद करो)।/g, '$1 दबाइए।')
  .replace(/(ಶುರು|ಆಯ್ತು|ಮುಗಿಸಿ) ಎಂದು ಹೇಳಿ/g, '$1 ಬಟನ್ ಒತ್ತಿ').replace(/(ஆரம்பி|முடிந்தது|முடித்துவிடு) என்று சொல்லுங்கள்/g, '$1 பட்டனை அழுத்துங்கள்')
  .replace(/(మొదలుపెట్టు|అయిపోయింది|ముగించు) అని చెప్పండి/g, '$1 బటన్ నొక్కండి').replace(/(തുടങ്ങാം|കഴിഞ്ഞു|അവസാനിപ്പിക്കൂ) എന്ന് പറയൂ/g, '$1 ബട്ടൺ അമർത്തൂ')
  .replace(/বলুন, (শুরু|হয়ে গেছে|বন্ধ করো)।/g, '$1 বোতাম টিপুন।').replace(/म्हणा, (सुरू करा|झालं|बंद करा)\./g, '$1 बटण दाबा.')
  .replace(/બોલો, (શરૂ|થઈ ગયું|બંધ કરો)\./g, '$1 બટન દબાવો.').replace(/ਬੋਲੋ, (ਸ਼ੁਰੂ|ਹੋ ਗਿਆ|ਬੰਦ ਕਰੋ)।/g, '$1 ਬਟਨ ਦਬਾਓ।').replace(/କୁହନ୍ତୁ, (ଆରମ୍ଭ|ହୋଇଗଲା|ବନ୍ଦ କର)।/g, '$1 ବଟନ୍ ଦବାନ୍ତୁ।')

/** Prompts that contain nothing from the user's sheet, so the server may cache them. */
export function fixedPrompts(lang: Lang): string[] {
  const c = copyIn(lang)
  const all = [...Object.values(c.fixed), ...cueClips(ALL_CUES, lang), ...whyPrompts(lang), ...Object.entries(c.hands).filter(([k]) => k !== 'offer').map(([, t]) => t), ...askPrompts(lang), ...Object.values(c.place), ...Object.values(c.angle), ...heldPrompts(lang), ...c.small, c.waiting, c.guided, c.mirror, ...talkPrompts(lang), `${c.talk.ask_physio} ${c.goOn}`, `${c.talk.off_topic} ${c.goOn}`, short(c.fixed.rest_open), short(c.fixed.paused), short(c.fixed.cannot_answer), ...Object.values(c.aside).flatMap((t) => [t, `${t} ${c.goOn}`]), ...(Object.keys(MOVE_WORDS) as MoveId[]).flatMap((id) => formPrompts(id, lang)), ...Array.from({ length: 30 }, (_, i) => `${i + 1}.`)]
  return [...new Set([...all, ...all.map(byTouch)])]
}

/** Everything this exercise can need, so audio is ready before the user is. */
export function promptsFor(e: Exercise, lang: Lang, { teach = false, watched = false, first = false, /** Sets finished before this exercise, which decide whose turn each wording is. */ done = 0 } = {}): string[] {
  const turn = (n: number) => { const way = Math.max(0, done + n) % WAYS; return way ? { way } : {} }, sets = [...Array(Math.min(e.sets ?? 1, WAYS)).keys()]
  const lines: Line[] = [{ kind: 'instruction' }, { kind: 'call' }]
  if (teach) {
    lines.unshift({ kind: 'instruction', more: true }, { kind: 'brief', ...(!!e.precautions_text?.trim() && { more: true as const }) })
    for (let n = 0; n < POINTS; n++) lines.push({ kind: 'form', n, ...((n < POINTS - 1 || !!e.precautions_text?.trim()) && { more: true as const }) })
  }
  if (e.precautions_text?.trim()) lines.unshift({ kind: 'instruction', more: true }, { kind: 'warning' }, { kind: 'warning', go: true })
  if (e.repetitions && !e.duration_seconds) {
    if (e.hold_seconds) for (let n = 1; n <= Math.min(e.repetitions, 30); n++) for (const k of sets) lines.push({ kind: 'count', n, ...turn(k) })
    else {
      lines.push({ kind: 'do_reps' }, { kind: 'resumed' })
      for (let set = 2; set <= Math.min(e.sets ?? 1, 10); set++) lines.push({ kind: 'do_reps', set })
      if (watched) { lines.push({ kind: 'do_reps', watched: true }); for (let n = 1; n < Math.min(e.repetitions, 30); n++) for (const k of sets) lines.push({ kind: 'tally', n, ...turn(k) }) }
    }
  }
  // What follows a finished set, here or in the exercise before.
  if (e.rest_seconds) lines.push({ kind: 'rest_timed' }, ...sets.map((k): Line => ({ kind: 'rest_timed', praise: true, ...turn(k) })))
  else if (e.sets && e.sets > 1) lines.push(...sets.map((k): Line => ({ kind: 'rest_open', praise: true, ...turn(k) })))
  if (!first) lines.push({ kind: 'instruction', praise: true, ...turn(-1), ...((teach || !!e.precautions_text?.trim()) && { more: true as const }) })
  lines.push({ kind: 'finished', praise: true, ...turn((e.sets ?? 1) - 1) })
  // After a while "say start" is left out.
  return [...new Set(lines.flatMap((l) => [l, { ...l, quiet: true as const }]).map((l) => render(l, e, lang, teach ? [e.id] : [])))]
}
/** Shown at the start, exactly as the user would say it to pause. Never spoken by the app, which would pause itself. */
export const PRACTICE_WORD: Record<Lang, string> = {
  'hi-IN': 'रुको', 'en-IN': 'Stop', 'kn-IN': 'ನಿಲ್ಲಿಸಿ',
  ...(Object.fromEntries(TRIAL.map((l) => [l, TRIAL_WORDS[l].hints[0]![0]])) as Record<Trial, string>),
}
const whyPrompts = (lang: Lang) => Object.values(copyIn(lang).why).map((t) => `${t} ${copyIn(lang).goOn}`)
/** The last point is followed by "say start", unless the sheet has a warning to read first. */
/** What the report page says. */
export const reportLine = (lang: Lang, k: Exclude<keyof Copy['hands'], 'offer' | 'which'>) => copyIn(lang).hands[k]
const formPrompts = (id: MoveId, lang: Lang) => { const p = teaching(id, lang), brief = `${p[1]} ${p[2]}`; return [...p, p[2], brief, `${brief} ${copyIn(lang).whenReady}`, `${p[POINTS - 1]} ${copyIn(lang).whenReady}`] }
const heldPrompts = (lang: Lang) => { const { held: h, goOn } = copyIn(lang); return [h.left, h.back, h.unseen, `${h.unseen} ${h.return} ${goOn}`] }
export const placePrompts = (lang: Lang) => { const { place, small, waiting, guided, mirror } = copyIn(lang); return [...Object.values(place), ...heldPrompts(lang), ...small, waiting, guided, mirror] }
export const talkPrompts = (lang: Lang) => { const { talk, ways } = copyIn(lang); return [...Object.values(talk), ...ways.waiting] }
export const cuePrompts = (lang: Lang) => Object.values(copyIn(lang).cue)
const ALL_CUES: readonly Cue[] = [...FORM_CUES, ...VIEW_CUES, 'better']
/** Every way to say these cues, the words said while moving first. Load them ahead for what an exercise can need, and no more. */
export const cueClips = (cues: readonly Cue[], lang: Lang): string[] => {
  const short = STEPS.flatMap((step) => cues.map((cue) => sentence(cueWords(cue, step, lang))))
  return [...new Set([...short, ...cues.map((cue) => copyIn(lang).cue[cue])])]
}
/** The ones that matter most come first. */
export const urgentPrompts = (lang: Lang) => { const { fixed, ask } = copyIn(lang); return [...new Set([fixed.severe, fixed.pain, ask.feel, fixed.ask_pain, ...Object.values(fixed), ...askPrompts(lang)])] }
const askPrompts = (lang: Lang) => { const { break: rest, ...asks } = copyIn(lang).ask; return [...Object.values(asks), ...BREAKS.map((n) => rest.replace('{n}', `${n}`))] }
