import { HINDI_NAMES } from '../shared/library.ts'
import { tongueOf } from '../shared/tongues.ts'
import type { Lang } from '../shared/types.ts'

// The English text is the key, so the screens stay readable in the code and anything
// without a translation is still shown. The other languages are in src/shared/tongues.
export const HINDI: Record<string, string> = {
  ...HINDI_NAMES,
  // Every screen
  'Step {n} of 3': '3 में से कदम {n}', 'Delete and start over': 'मिटाएँ, नई शुरुआत करें', Back: 'पीछे',
  // The library on the home screen
  'See the exercises': 'एक्सरसाइज़ देखिए', 'Point at a picture to see it move. Press + for the ones your physio gave you.': 'माउस तस्वीर पर लाइए, वह चलने लगेगी। जो फ़िज़ियो ने बताई हैं, उन पर + दबाइए।', 'Hold a picture to see it move. Tap + for the ones your physio gave you.': 'तस्वीर को दबाए रखिए, वह चलने लगेगी। जो फ़िज़ियो ने बताई हैं, उन पर + दबाइए।',
  'Continue with {n}': '{n} के साथ आगे बढ़ें', 'This only shows the movement. Do what your physio told you, in the amount they wrote.': 'यह सिर्फ़ तरीका दिखाता है। उतना ही कीजिए जितना फ़िज़ियो ने लिखा है।',
  Close: 'बंद करें', 'Take it out': 'हटा दें', 'It is on my sheet': 'मेरी शीट में है',
  'Knee and leg': 'घुटना और पैर', 'Back and spine': 'पीठ और कमर', Shoulder: 'कंधा',   Hip: 'कूल्हा', Neck: 'गर्दन',                                                             // Home
  'Your physio’s sheet, shown and spoken.': 'फ़िज़ियो की शीट, अब देखिए और सुनिए।',
  'Prop up your phone and follow along. It counts with you and stops when you say so.': 'फ़ोन सामने टिकाइए और साथ-साथ कीजिए। यह आपके साथ गिनता है और आपके कहते ही रुक जाता है।',
  'Try the demo': 'डेमो आज़माएँ', 'See it read a sample sheet': 'नमूना शीट पढ़वाकर देखें', 'Photo of my sheet': 'मेरी शीट की फ़ोटो', 'Pick my exercises': 'मेरी एक्सरसाइज़ चुनें', 'Squats, counted by camera': 'स्क्वाट, कैमरा गिनेगा', 'Type it in': 'लिखकर भरें',
  'Photo reading is not connected on this server yet.': 'इस सर्वर पर फ़ोटो पढ़ना अभी चालू नहीं है।',
  'The demo and the squats are made-up samples, not a treatment plan.': 'डेमो और स्क्वाट सिर्फ़ नमूने हैं, इलाज की योजना नहीं।',
  'Your phone may ask for the microphone. If you say no, use the buttons.': 'फ़ोन माइक की इजाज़त माँग सकता है। मना करने पर बटन इस्तेमाल कीजिए।',
  'Camera counting is a help, and it can be wrong.': 'कैमरे की गिनती एक मदद है, और ग़लत भी हो सकती है।',
  'Camera can count': 'कैमरा गिन सकता है', 'Done today': 'आज हो गया', 'All done for today': 'आज का सब पूरा हुआ', 'Do them again': 'फिर से करें',
  'The camera can count the ones with this sign. For the others, the figure and the voice guide you.': 'इस निशान वाली एक्सरसाइज़ कैमरा गिन सकता है। बाकी में चित्र और आवाज़ आपका साथ देते हैं।',
  'How many times does your sheet say?': 'आपकी शीट पर कितनी बार लिखा है?', 'My sheet does not say': 'मेरी शीट पर नहीं लिखा', 'Fill in how many times for {x}.': '{x}: कितनी बार, यह भरिए।', 'One less': 'एक कम', 'One more': 'एक ज़्यादा',
  // Amounts for the exercises picked by picture
  'Is each picture what your physio showed you? Left to answer: {n}.': 'क्या हर तस्वीर वही है जो फ़िज़ियो ने बताई थी? जवाब बाकी: {n}।',
  'How much of each?': 'हर एक कितनी बार?', 'Copy the amounts from your sheet. Leave empty what it does not say.': 'शीट से गिनती भर दीजिए। जो नहीं लिखा, उसे खाली छोड़ दीजिए।',
  'Add exercises': 'एक्सरसाइज़ जोड़ें', 'Add my exercises': 'मेरी एक्सरसाइज़ जोड़ें', 'Only the ones your physio gave you.': 'सिर्फ़ वही जो आपके फ़िज़ियो ने दी हैं।', 'The app reads it, and you check every line.': 'ऐप इसे पढ़ता है और आप हर लाइन जाँचते हैं।',
  'Pick from pictures': 'तस्वीरों से चुनें', 'Tap the ones on your sheet, then copy the amounts.': 'जो आपकी शीट पर हैं उन्हें दबाएँ, फिर गिनती भरें।', 'For any exercise, also one without a picture.': 'किसी भी एक्सरसाइज़ के लिए, बिना तस्वीर वाली भी।',
  'Picked exercises are added to yours. A photo or typing replaces yours when you start.': 'चुनी हुई एक्सरसाइज़ आपकी एक्सरसाइज़ में जुड़ती हैं। फ़ोटो या लिखा हुआ प्लान शुरू करने पर उनकी जगह ले लेता है।',
  'See all {n} exercises': 'सभी {n} एक्सरसाइज़ देखें', 'Point at a picture to see it move.': 'तस्वीर पर माउस ले जाएँ, वह चलने लगेगी।', 'Hold a picture to see it move.': 'तस्वीर को दबाकर रखें, वह चलने लगेगी।', 'Body part': 'शरीर का हिस्सा', All: 'सभी', 'Add hold, rest, warnings or notes': 'रोकना, आराम, चेतावनी या नोट जोड़ें',
  'Write the name of the exercise first.': 'पहले एक्सरसाइज़ का नाम लिखिए।', Done: 'हो गया', 'Removed: {x}': 'हटाई गई: {x}', Undo: 'वापस लाएँ', 'Add another exercise': 'एक और एक्सरसाइज़ जोड़ें', Previous: 'पिछली',
  'Are these yours?': 'क्या ये आपकी हैं?', 'Somebody used this phone without an account. Only your own exercises should go into your account.': 'किसी ने इस फ़ोन पर बिना अकाउंट के ऐप चलाया है। आपके अकाउंट में सिर्फ़ आपकी अपनी एक्सरसाइज़ जानी चाहिए।', 'Past sessions: {n}': 'पिछले सेशन: {n}', 'Yes, add them to my account': 'हाँ, मेरे अकाउंट में जोड़ें', 'No, take them off this phone': 'नहीं, इस फ़ोन से हटा दें', 'Your account could not be read. Nothing in it was changed.': 'आपका अकाउंट पढ़ा नहीं जा सका। उसमें कुछ नहीं बदला गया।', 'Somebody else is logged in on this phone now.': 'अब इस फ़ोन पर कोई और लॉग इन है।',
  'Log in': 'लॉग इन', 'Log out': 'लॉग आउट', 'Make an account': 'अकाउंट बनाएँ', 'Your account': 'आपका अकाउंट', 'Your name': 'आपका नाम', 'Phone number': 'फ़ोन नंबर', Password: 'पासवर्ड', Show: 'दिखाएँ', Hide: 'छिपाएँ',
  'I already have an account': 'मेरा अकाउंट पहले से है', 'New here?': 'पहली बार आए हैं?', 'Log in to see your saved exercises.': 'अपनी सेव की हुई एक्सरसाइज़ देखने के लिए लॉग इन कीजिए।', 'One moment': 'एक पल रुकिए', 'At least {n} characters. Write it down somewhere safe: it cannot be reset yet.': 'कम से कम {n} अक्षर। इसे कहीं सुरक्षित लिख लें: अभी इसे बदला नहीं जा सकता।',
  'See your exercises on any phone. You can also use the app without an account.': 'अपनी एक्सरसाइज़ किसी भी फ़ोन पर देखें। बिना अकाउंट के भी ऐप चला सकते हैं।',
  'We keep your name, number, exercises (with the words from your sheet) and the past sessions you chose to keep. Never your photo, voice, video or notes. You can delete it all at any time.': 'हम आपका नाम, नंबर, एक्सरसाइज़ (शीट के शब्दों के साथ) और वे पुराने सेशन रखते हैं जिन्हें आपने रखना चुना। आपकी फ़ोटो, आवाज़, वीडियो या नोट कभी नहीं। आप कभी भी सब मिटा सकते हैं।',
  'This phone has another person’s exercises': 'इस फ़ोन पर किसी और की एक्सरसाइज़ हैं', 'They belong to another account. If you go on, they are taken off this phone. Changes not yet saved to that account are lost.': 'ये किसी दूसरे अकाउंट की हैं। आगे बढ़ने पर ये इस फ़ोन से हट जाएँगी। जो बदलाव उस अकाउंट में अभी सेव नहीं हुए, वे चले जाएँगे।', 'Take them off and log in': 'हटाकर लॉग इन करें',
  'There is too much to save in the account. Your exercises are still on this phone.': 'अकाउंट में सेव करने के लिए यह बहुत ज़्यादा है। आपकी एक्सरसाइज़ इस फ़ोन पर हैं।',
  'If you make an account, your exercises and the past sessions you keep are stored in it too.': 'अकाउंट बनाने पर आपकी एक्सरसाइज़ और रखे हुए पुराने सेशन उसमें भी सेव होते हैं।',
  'Which exercises do you want to keep?': 'आप कौन सी एक्सरसाइज़ रखना चाहते हैं?', 'This phone and your account have different ones. The others will be removed.': 'इस फ़ोन और आपके अकाउंट में अलग-अलग हैं। बाकी हटा दी जाएँगी।', 'On this phone': 'इस फ़ोन पर', 'In your account': 'आपके अकाउंट में', 'Keep these': 'इन्हें रखें',
  'Saved to your account.': 'आपके अकाउंट में सेव है।', 'Saving': 'सेव हो रहा है', 'Not saved to your account yet. It is safe on this phone.': 'अभी अकाउंट में सेव नहीं हुआ। इस फ़ोन पर सुरक्षित है।', 'Try again': 'फिर कोशिश करें',
  'Logging out takes your exercises off this phone. They stay in your account.': 'लॉग आउट करने पर एक्सरसाइज़ इस फ़ोन से हट जाएँगी। वे आपके अकाउंट में रहेंगी।', 'The latest changes could not be saved to your account. If you log out now, they are lost.': 'नए बदलाव अकाउंट में सेव नहीं हो सके। अभी लॉग आउट करने पर वे खो जाएँगे।', 'Log out anyway': 'फिर भी लॉग आउट करें',
  'Delete my account': 'मेरा अकाउंट मिटाएँ', 'Delete the account and everything in it? This cannot be undone. Your exercises are taken off this phone too.': 'अकाउंट और उसमें रखा सब कुछ मिटा दें? इसे वापस नहीं लाया जा सकता। एक्सरसाइज़ इस फ़ोन से भी हट जाएँगी।', 'Keep my account': 'अकाउंट रहने दें', 'Yes, delete it': 'हाँ, मिटाएँ',
  'You are logged out, so changes are saved only on this phone.': 'आप लॉग आउट हैं, इसलिए बदलाव सिर्फ़ इस फ़ोन पर सेव हो रहे हैं।', 'On this phone and in your account.': 'इस फ़ोन पर और आपके अकाउंट में।', 'Use these exercises on another phone?': 'ये एक्सरसाइज़ दूसरे फ़ोन पर भी चाहिए?', 'Make a free account with your phone number and a password.': 'फ़ोन नंबर और पासवर्ड से मुफ़्त अकाउंट बनाएँ।',
  'Accounts are not reachable now. Your exercises are still on this phone.': 'अभी अकाउंट से संपर्क नहीं हो पा रहा। आपकी एक्सरसाइज़ इस फ़ोन पर हैं।', 'Log in again.': 'फिर से लॉग इन कीजिए।', 'Too many tries. Wait ten minutes and try again.': 'बहुत बार कोशिश हुई। दस मिनट रुककर फिर कोशिश कीजिए।', 'Check the phone number.': 'फ़ोन नंबर जाँचिए।', 'Use at least 8 characters for the password.': 'पासवर्ड में कम से कम 8 अक्षर रखिए।',
  'This number already has an account. Log in instead.': 'इस नंबर का अकाउंट पहले से है। लॉग इन कीजिए।', 'That password is too easy to guess. Try a longer one.': 'यह पासवर्ड बहुत आसान है। लंबा पासवर्ड चुनिए।', 'The number or password is not right.': 'नंबर या पासवर्ड सही नहीं है।', 'The account could not be deleted. Try again.': 'अकाउंट नहीं मिट सका। फिर कोशिश कीजिए।', 'That request was not valid.': 'यह जानकारी सही नहीं थी।',
  'You have a paused session.': 'आपका एक सेशन रुका हुआ है।', 'Your session is paused': 'आपका सेशन रुका हुआ है', Continue: 'जारी रखें', 'End and see the summary': 'खत्म करें और सारांश देखें', 'Leave without a summary': 'सारांश के बिना बाहर जाएँ', 'set {n} of {m}': 'सेट {n} / {m}',
  'The photo is not kept after a reload. Compare with the paper.': 'पेज दोबारा खुलने पर फ़ोटो नहीं रहती। काग़ज़ से मिलाइए।', 'The page was reloaded before the sheet was read.': 'शीट पढ़ने से पहले पेज दोबारा खुल गया।', Home: 'होम', 'Back to home': 'होम पर जाएँ',
  '{n} times': '{n} बार', '1 set': '1 सेट', '{n} sets': '{n} सेट',
  'Your exercises': 'आपकी एक्सरसाइज़', 'You checked these on {day}.': 'आपने इन्हें {day} को जाँचा था।', 'Start my exercises': 'मेरी एक्सरसाइज़ शुरू करें', 'Starts with the microphone, as you did last time.': 'पिछली बार की तरह माइक के साथ शुरू होगा।',
  'Delete all recent sessions?': 'हाल के सभी सेशन मिटा दें?', 'Delete this record?': 'यह रिकॉर्ड मिटा दें?', 'Yes, delete': 'हाँ, मिटा दें',
  'Remove these exercises from this phone?': 'क्या ये एक्सरसाइज़ इस फ़ोन से हटा दें?', 'Keep them': 'रहने दें', 'Yes, remove': 'हाँ, हटाएँ', Change: 'बदलें', Remove: 'हटाएँ', Cancel: 'रद्द करें', 'Delete this record': 'यह रिकॉर्ड मिटाएँ',
  'A new sheet or typed plan replaces your exercises when you start it.': 'नई शीट या लिखा हुआ प्लान शुरू करने पर वह इन एक्सरसाइज़ की जगह ले लेगा।', 'Add {n} to my exercises': 'मेरी एक्सरसाइज़ में {n} जोड़ें', 'Your exercises stay on this phone for next time.': 'आपकी एक्सरसाइज़ अगली बार के लिए इस फ़ोन पर रहेंगी।',
  'Which side did your physio say?': 'फ़िज़ियो ने कौन सी तरफ़ बताई है?', 'Choose the side for {x}.': '{x} के लिए तरफ़ चुनिए।', 'To see a figure, tap “Change the plan” and choose the side.': 'तस्वीर देखने के लिए प्लान बदलिए और तरफ़ चुनिए।', 'Add rest, warnings or other details': 'आराम, चेतावनी या और बातें जोड़ें',
  'This app guides you through a sheet you already have. In English and Hindi you can also ask it general questions. An AI model answers. It can be wrong, and it does not replace your physio or doctor.': 'यह ऐप आपकी शीट की एक्सरसाइज़ करवाता है। हिन्दी और अंग्रेज़ी में आप इससे आम सवाल भी पूछ सकते हैं। जवाब एक एआई मॉडल देता है। वह ग़लत हो सकता है, और फ़िज़ियो या डॉक्टर की जगह नहीं लेता।',
  'When you talk to it, your words, the exercises on your sheet, your progress and anything you wrote about yourself are sent to Sarvam too. This app does not save the conversation.': 'इससे बात करने पर आपके शब्द, शीट की एक्सरसाइज़, आपने कितना किया और अपने बारे में जो लिखा, वह भी Sarvam को भेजा जाता है। यह ऐप बातचीत सेव नहीं करता।',
  'About you (optional)': 'आपके बारे में (ज़रूरी नहीं)', 'This helps the voice talk with you. It is sent to Sarvam when you talk, and this app does not save it.': 'इससे आवाज़ आपसे बेहतर बात कर पाती है। बात करने पर यह Sarvam को भेजा जाता है, और यह ऐप इसे सेव नहीं करता।',
  'What should it call you?': 'आपको किस नाम से बुलाएँ?', 'What do you want to be able to do?': 'आप क्या कर पाना चाहते हैं?', 'For example, climb the stairs at home': 'जैसे, घर की सीढ़ियाँ चढ़ना', 'How do you feel today?': 'आज आप कैसा महसूस कर रहे हैं?', Good: 'अच्छा', Tired: 'थका हुआ', Sore: 'शरीर में अकड़न',
  'What you wrote can be an emergency. If you have it now, do not exercise. Get medical help.': 'आपने जो लिखा वह इमरजेंसी हो सकती है। अगर अभी ऐसा है, तो एक्सरसाइज़ मत कीजिए। डॉक्टरी मदद लीजिए।', 'If you do not have it now, take it out to carry on.': 'अगर अभी ऐसा नहीं है, तो आगे बढ़ने के लिए इसे हटा दीजिए।',
  'You can also just ask, for example “Why am I doing this one?”': 'आप सीधे पूछ भी सकते हैं, जैसे “यह वाली क्यों कर रहे हैं?”',
  'This app repeats a sheet you already have. It does not give medical advice.': 'यह ऐप आपकी शीट ही दोहराता है। यह इलाज की सलाह नहीं देता।',
  'Your sheet is sent to Sarvam for reading. Sarvam may retain uploaded documents and results under its data policy, so use the sample or manual entry if you do not want to upload a real sheet.': 'शीट पढ़ने के लिए Sarvam को भेजी जाती है। Sarvam अपनी डेटा नीति के अनुसार शीट और नतीजे रख सकता है। असली शीट नहीं भेजनी हो तो नमूना चुनें या लिखकर भरें।',
  'If you turn on the microphone, your voice is sent to Sarvam to recognise commands and write your note. This app keeps no copy of your photo or voice. The exercises you start are remembered on this phone until you remove them. Past sessions are kept only if you turn that on, or choose for how many days to exercise. Cover names and phone numbers before you take a photo.': 'माइक चालू करने पर आपकी आवाज़ बात समझने और आपका नोट लिखने के लिए Sarvam को भेजी जाती है। यह ऐप आपकी फ़ोटो या आवाज़ की कोई कॉपी नहीं रखता। जो एक्सरसाइज़ आप शुरू करते हैं, वे इस फ़ोन पर याद रहती हैं, जब तक आप उन्हें न हटाएँ। पुराने सेशन तभी रहते हैं जब आप इसे चालू करें, या एक्सरसाइज़ के दिन तय करें। फ़ोटो लेने से पहले नाम और फ़ोन नंबर ढक दें।',
  'Terms and privacy': 'नियम और प्राइवेसी',
  'The camera is optional. It is a mirror, and if you ask, it also counts and gives simple cues for some of the exercises we have drawn. It can be wrong. The picture stays on your phone and is never recorded or sent.': 'कैमरा ज़रूरी नहीं है। यह आईने का काम करता है, और आप चाहें तो कुछ एक्सरसाइज़ में गिनती भी करता है और छोटे सुझाव देता है। इससे गलती हो सकती है। वीडियो फ़ोन में ही रहता है। उसे न रिकॉर्ड किया जाता है, न भेजा जाता है।',
  'Should the camera follow your form?': 'क्या कैमरा आपका तरीका देखे?', 'For: {list}': 'इनके लिए: {list}', 'Yes, use camera': 'हाँ, कैमरा चलाएँ', 'No camera': 'कैमरा नहीं',
  
  'My sheet has a hold': 'मेरी शीट पर होल्ड लिखा है', 'Often held for {n} seconds. Follow your own sheet.': 'अक्सर {n} सेकंड होल्ड करते हैं। अपनी शीट के हिसाब से कीजिए।',
  'Getting the camera ready': 'कैमरा तैयार हो रहा है', 'Camera counting could not load. You can start without it.': 'कैमरे की गिनती चालू नहीं हो सकी। आप इसके बिना शुरू कर सकते हैं।',
  'Swasth can count and give simple tips, but it cannot fully check your form. Your video stays on your phone.': 'स्वस्थ गिन सकता है और आसान सुझाव दे सकता है, पर आपका तरीका पूरी तरह नहीं जाँच सकता। आपका वीडियो आपके फ़ोन में ही रहता है।',
  'Camera counted {n}': 'कैमरे ने {n} बार गिना', 'Camera saw {n} full holds': 'कैमरे ने {n} पूरे होल्ड देखे', '{n} shorter': '{n} छोटे', '{n} out of sight for a while': '{n} कुछ देर नहीं दिखे', 'Camera cues given: {list}': 'कैमरे के सुझाव: {list}',
  'heels lifting': 'एड़ियाँ उठना', 'lifting high': 'ज़्यादा ऊपर उठाना', 'body leaning': 'शरीर झुकना', 'shoulders turning': 'कंधे घूमना', 'head tilting': 'सिर झुकना', 'elbow bending': 'कोहनी मुड़ना', 'knee bending': 'घुटना मुड़ना', 'knee moving forward': 'घुटना सामने जाना', 'leaning forward': 'आगे झुकना', 'hips dropping': 'कमर नीचे जाना', 'hips high': 'कमर ऊपर रहना', 'going quickly': 'जल्दी करना', 'smaller movement than at the start': 'शुरुआत से कम हिलना',
  'A figure sitting on a chair, slowly straightening the right knee': 'कुर्सी पर बैठा व्यक्ति धीरे-धीरे दायाँ घुटना सीधा कर रहा है',
  'Sample home exercise sheet for a knee, with three exercises': 'घुटने की तीन एक्सरसाइज़ वाली नमूना शीट',
  // Reading
  'Your sheet is ready': 'आपकी शीट पढ़ ली गई है', 'Set up while you wait': 'तब तक तैयारी कर लीजिए', 'You can change these later.': 'इन्हें बाद में बदल सकते हैं।', 'Still reading your sheet': 'शीट अभी पढ़ी जा रही है',
  'Found 1 exercise. Check it against your sheet.': '1 एक्सरसाइज़ मिली। इसे अपनी शीट से मिलाइए।', 'Found {n} exercises. Check them against your sheet.': '{n} एक्सरसाइज़ मिलीं। इन्हें अपनी शीट से मिलाइए।', 'Check my sheet': 'शीट से मिलाएँ',
  'Reading your sheet': 'आपकी शीट पढ़ी जा रही है', 'The sheet you sent': 'आपकी भेजी हुई शीट', 'Type it in instead': 'इसके बजाय लिखकर भरें',
  'This can take up to a minute. You will check every detail before anything is spoken.': 'इसमें एक मिनट तक लग सकता है। कुछ भी बोलने से पहले आप हर बात जाँचेंगे।',
  'The sheet could not be sent.': 'शीट भेजी नहीं जा सकी।', 'Reading took too long.': 'पढ़ने में बहुत समय लग गया।', 'The connection dropped.': 'इंटरनेट कनेक्शन टूट गया।', 'The sheet could not be read.': 'शीट पढ़ी नहीं जा सकी।',
  'That file is too large. The limit is 12 MB.': 'फ़ाइल बहुत बड़ी है। सीमा 12 MB है।', 'Use a JPG, PNG or PDF file.': 'JPG, PNG या PDF फ़ाइल चुनें।', 'Something went wrong.': 'कुछ गड़बड़ हो गई।',
  'Sheet reading is not set up on this server.': 'इस सर्वर पर शीट पढ़ना चालू नहीं है।', 'That reading has expired. Upload the sheet again.': 'समय निकल गया। शीट दोबारा भेजिए।', 'The Sarvam service did not respond as expected.': 'Sarvam सेवा से सही जवाब नहीं मिला।',
  'Try again with a clear, well-lit photo, or type the exercises in.': 'अच्छी रोशनी में साफ़ फ़ोटो लेकर फिर कोशिश कीजिए, या एक्सरसाइज़ लिखकर भरिए।',
  // Check
  'Type in your sheet': 'अपनी शीट भरिए', 'Check this against your sheet': 'अपनी शीट से मिलाइए',
  'Copy only what your physio wrote. Leave anything else empty.': 'सिर्फ़ वही लिखिए जो फ़िज़ियो ने लिखा है। बाकी खाली छोड़ दीजिए।',
  'Only what you confirm here will be spoken. Highlighted details need your check.': 'जो आप यहाँ सही बताएँगे, वही बोला जाएगा। पीले रंग वाली बातें ज़रूर जाँचिए।',
  'Sample sheet, already typed in. This is not a live reading and not a treatment plan.': 'यह पहले से भरी नमूना शीट है। यह अभी पढ़ी नहीं गई है और इलाज की योजना नहीं है।',
  'Show the sheet': 'शीट देखें', 'Your exercise sheet': 'आपकी एक्सरसाइज़ शीट', 'Add an exercise': 'एक और एक्सरसाइज़ जोड़ें', 'This matches my sheet': 'शीट में यही लिखा है', Next: 'आगे',
  'Exercise {n}': 'एक्सरसाइज़ {n}', 'Exercise {n} of {m}': 'एक्सरसाइज़ {n} / {m}', '{n} more to fix.': '{n} और बातें ठीक करनी हैं।',
  ' is left out of this session.': ' इस सेशन में नहीं होगी।', 'Put it back': 'वापस जोड़ें', 'Leave this exercise out': 'यह एक्सरसाइज़ छोड़ दें', 'Edit details': 'बदलें', 'Exact words on your sheet': 'शीट के असली शब्द',
  'We have {n} here. Does your sheet have more?': 'यहाँ {n} एक्सरसाइज़ हैं। क्या शीट पर और भी हैं?', 'Count the exercises on the paper. The app can miss one, above all in handwriting.': 'काग़ज़ पर गिनकर देखिए। ऐप से कोई छूट सकती है, ख़ासकर हाथ की लिखाई में।',
  'No, that is all': 'नहीं, इतनी ही हैं', 'Yes, add one': 'हाँ, एक जोड़ें', 'Compare the number of exercises with your sheet.': 'शीट से एक्सरसाइज़ की गिनती मिलाइए।',
  Exercise: 'एक्सरसाइज़', 'How to do it': 'कैसे करनी है', Side: 'तरफ़', Repetitions: 'कितनी बार', 'Keep going for (seconds)': 'कितनी देर (सेकंड)', 'Hold (seconds)': 'होल्ड (सेकंड)', Sets: 'सेट', 'Rest between sets (seconds)': 'सेट के बीच आराम (सेकंड)', 'How often': 'दिन में कितनी बार', 'Warning on the sheet': 'शीट पर चेतावनी',
  'Times a day': 'दिन में कितनी बार', 'Days a week': 'हफ़्ते में कितने दिन', 'For how many days': 'कुल कितने दिन', 'Once a day': 'दिन में एक बार', '{n} times a day': 'दिन में {n} बार', 'Every day': 'हर दिन', 'Once a week': 'हफ़्ते में एक दिन', '{n} days a week': 'हफ़्ते में {n} दिन', 'For 1 week': '1 हफ़्ते तक', 'For {n} weeks': '{n} हफ़्ते तक', 'For {n} days': '{n} दिन तक', 'How often (as written)': 'कब करना है (शीट के शब्द)',
  '{x}: times per day must be a whole number from 1 to {m}.': '{x}: दिन में कितनी बार: 1 से {m} तक की पूरी संख्या हो।', '{x}: days per week must be a whole number from 1 to {m}.': '{x}: हफ़्ते में कितने दिन: 1 से {m} तक की पूरी संख्या हो।', '{x}: for days must be a whole number from 1 to {m}.': '{x}: कुल कितने दिन: 1 से {m} तक की पूरी संख्या हो।',
  'Keep going for': 'कितनी देर', Hold: 'होल्ड', 'Rest between sets': 'सेट के बीच आराम',
  times: 'बार', seconds: 'सेकंड', 'sec hold': 'सेकंड होल्ड', sets: 'सेट', 'sec rest': 'सेकंड आराम',
  Left: 'बायाँ', Right: 'दायाँ', Both: 'दोनों', 'Not stated': 'नहीं लिखा',
  'Not found on your sheet, so it will not be spoken: {list}.': 'शीट पर नहीं मिला, इसलिए बोला नहीं जाएगा: {list}।',
  'Add if your sheet says it:': 'शीट पर लिखा हो तो जोड़ें:', 'Not found on your sheet, so it will not be spoken. Add it only if the sheet says it:': 'शीट पर नहीं मिला, इसलिए बोला नहीं जाएगा। शीट पर लिखा हो, तभी जोड़ें:',
  'Same as the sheet': 'शीट जैसा ही', 'Read from sheet': 'शीट से पढ़ा गया', 'Please check': 'कृपया जाँचें', 'Not on the sheet': 'शीट पर नहीं है', 'You checked this': 'आपने जाँच लिया', 'You typed this': 'आपने लिखा', '{n}% sure': '{n}% भरोसा',
  'This is right': 'यह सही है', 'Leave it empty': 'खाली रहने दें',
  'The sheet has a question mark here': 'शीट पर यहाँ सवालिया निशान है', 'No matching words found on the sheet': 'शीट पर ऐसे शब्द नहीं मिले', 'The sheet’s words do not clearly give this number': 'शीट के शब्दों से यह संख्या साफ़ नहीं है',
  'The side was not found in the sheet’s words': 'शीट के शब्दों में दायाँ या बायाँ नहीं मिला', 'This wording differs from the sheet': 'ये शब्द शीट से अलग हैं', 'The reader gave no confidence for this': 'यह सही पढ़ा गया या नहीं, पक्का नहीं है', 'Hard to read on the sheet': 'शीट पर पढ़ना मुश्किल है', 'This may be crossed out on the sheet': 'शीट पर यह शायद काटा हुआ है', 'Read as {n}, which cannot be right': '{n} पढ़ा गया, जो सही नहीं हो सकता',
  'Add or include at least one exercise.': 'कम से कम एक एक्सरसाइज़ रखिए।', '{x} needs a name.': '{x} का नाम लिखिए।', '{x} has highlighted details to check.': '{x} में पीले रंग वाली बातें जाँचिए।', '{x} has both repetitions and a duration. Keep one.': '{x} में गिनती और समय दोनों हैं। एक ही रखिए।',
  '{x}: repetitions must be a whole number from 1 to {m}.': '{x}: कितनी बार, यह 1 से {m} तक की पूरी संख्या हो।', '{x}: duration seconds must be a whole number from 1 to {m}.': '{x}: समय 1 से {m} सेकंड तक की पूरी संख्या हो।', '{x}: hold seconds must be a whole number from 1 to {m}.': '{x}: होल्ड 1 से {m} सेकंड तक की पूरी संख्या हो।',
  '{x}: sets must be a whole number from 1 to {m}.': '{x}: सेट 1 से {m} तक की पूरी संख्या हो।', '{x}: rest seconds must be a whole number from 1 to {m}.': '{x}: आराम 1 से {m} सेकंड तक की पूरी संख्या हो।',
  // Set up
  'Your plan for today': 'आज की एक्सरसाइज़',
  'If you speak Hindi:': 'अगर आप हिंदी में बोलें:', 'If you speak English:': 'अगर आप अंग्रेज़ी में बोलें:',
  Language: 'भाषा', 'Voice language': 'आवाज़ की भाषा', 'Who should show you the exercises?': 'एक्सरसाइज़ कौन करके दिखाए?', Man: 'पुरुष', Woman: 'महिला',
  'Writing this in your language': 'आपकी भाषा में लिखा जा रहा है', 'Some instructions could not be put into this language. They stay in the sheet’s own words.': 'कुछ निर्देश इस भाषा में नहीं लिखे जा सके। वे शीट के अपने शब्दों में ही रहेंगे।',
  'Check that each picture and instruction means the same as your sheet.': 'देख लीजिए कि हर तस्वीर और निर्देश का मतलब आपकी शीट जैसा ही है।',
  '{name}: start and end position': '{name}: शुरू और आख़िर की स्थिति', 'Is this what your physio showed you?': 'क्या फ़िज़ियो ने यही दिखाया था?', 'Yes, show it': 'हाँ, यही', 'No, use words': 'नहीं, सिर्फ़ शब्द',
  'Your sheet:': 'आपकी शीट:', 'Change this': 'इसे बदलें', 'Spoken wording for {name}': '{name} के लिए बोले जाने वाले शब्द', 'The numbers here differ from your sheet.': 'यहाँ की संख्याएँ आपकी शीट से अलग हैं।', 'Warning on your sheet:': 'शीट पर चेतावनी:',
  'The app leaves {n} seconds to move into and out of each hold. That gap is the app’s, not your sheet’s. Say “slower” to make it longer.': 'हर होल्ड से पहले और बाद में ऐप {n} सेकंड देता है। यह समय ऐप का है, शीट का नहीं। ज़्यादा समय चाहिए तो “धीरे” कहिए।',
  'What you can say': 'आप क्या बोल सकते हैं', 'Keep the phone close, with the volume up. Large buttons do the same things.': 'फ़ोन पास रखिए और आवाज़ तेज़ रखिए। बड़े बटन भी यही काम करते हैं।',
  'Turn on microphone and start': 'माइक चालू करें और शुरू करें', 'Start with buttons': 'बटन से शुरू करें', 'Start without microphone': 'बिना माइक शुरू करें', 'Change the plan': 'एक्सरसाइज़ बदलें',
  // Summary
  '. ': '। ',
  Completed: 'पूरी हुई', Skipped: 'छोड़ दी', 'Stopped because of pain or a problem': 'दर्द या परेशानी की वजह से रोकी गई', 'Ended early': 'बीच में बंद की', 'Not started': 'शुरू नहीं हुई', 'Not finished': 'अधूरी रही',
  'which side to use': 'कौन सी तरफ़', 'how many to do': 'कितनी बार', '{n} of {m} sets finished': '{m} में से {n} सेट पूरे', 'Finished once': 'एक बार पूरी की', '{n} of {m} repetitions': '{m} में से {n} बार', '(as told by the patient)': '(मरीज़ के बताए अनुसार)', 'As told by the patient': 'मरीज़ के बताए अनुसार',
  'Reported pain or a problem in set {n}, repetition {m}': 'सेट {n}, बार {m} में दर्द या परेशानी बताई', 'Reason given: {r}': 'बताई गई वजह: {r}', 'Tired or worn out': 'थकान', 'Short of time': 'समय कम था', 'Too hard': 'बहुत मुश्किल लगी',
  'Reported during set {n}, repetition {m}': 'सेट {n}, बार {m} के दौरान बताया', 'Patient reported a serious symptom': 'मरीज़ ने गंभीर लक्षण बताया', 'Asked {q}, which the confirmed plan does not say': 'पूछा: {q}। यह शीट में नहीं लिखा है', 'Asked a question the app could not answer': 'ऐसा सवाल पूछा जिसका जवाब ऐप नहीं दे सका',
  'Swasth: home session': 'Swasth: घर का सेशन', '{when}, about {n} min': '{when}, लगभग {n} मिनट', 'Patient’s notes': 'मरीज़ की बातें', none: 'कुछ नहीं', 'A record of what the app guided and what the patient reported. Not a medical assessment.': 'ऐप ने क्या कराया और मरीज़ ने क्या बताया, इसका रिकॉर्ड। यह डॉक्टरी जाँच नहीं है।',
  'Swasth: home exercise session': 'Swasth: घर का एक्सरसाइज़ सेशन', 'Show this to your physio': 'यह अपने फ़िज़ियो को दिखाइए', 'You reported pain or a problem. Speak to your physio before you exercise again.': 'आपने दर्द या परेशानी बताई है। दोबारा एक्सरसाइज़ करने से पहले फ़िज़ियो से बात कीजिए।',
  "Days": "दिन",
  "Last day: {day}": "आख़िरी दिन: {day}",
  "Planned": "आगे के दिन",
  "Coming up": "आगे करना है",
  "Choose this to see the days ahead in your calendar.": "यह चुनिए, तब कैलेंडर में आगे के दिन दिखेंगे।",
  "Your sheet says {n} days a week, so some of these are rest days.": "आपकी शीट में हफ़्ते में {n} दिन लिखा है, इसलिए इनमें से कुछ दिन आराम के हैं।",
  "Your {n} days are over.": "आपके {n} दिन पूरे हो गए।",
  "Show your physio how it went, and ask what comes next.": "अपने फ़िज़ियो को दिखाइए कि कैसा रहा, और पूछिए कि आगे क्या करना है।",
  "Share with my physio": "अपने फ़िज़ियो को भेजिए",
  "Summary for your physio": "आपके फ़िज़ियो के लिए सारांश",
  "Share as PDF": "PDF भेजिए",
  "Share as a picture": "तस्वीर भेजिए",
  "Finished in {n} of {m} sessions": "{m} में से {n} सेशन में पूरी हुई",
  "Delete my past sessions": "मेरे पिछले सेशन मिटाइए",
  "My exercises": "मेरी एक्सरसाइज़",
  "Your past sessions are then kept on this phone for the calendar. You can turn this off after a session.": "तब आपके पिछले सेशन कैलेंडर के लिए इस फ़ोन पर रखे जाते हैं। इसे सेशन के बाद बंद कर सकते हैं।",
  "More ways to save or share": "सेव या शेयर करने के और तरीके",
  "Print": "प्रिंट कीजिए",
  'Choose a day to see what you did.': 'कोई दिन चुनिए और देखिए कि आपने क्या किया।', Today: 'आज', 'Not done yet': 'अभी नहीं हुआ', 'My calendar': 'मेरा कैलेंडर', 'See on which days you exercised. It is made from the sessions you keep.': 'देखिए कि आपने किन दिनों एक्सरसाइज़ की। यह आपके रखे हुए सेशन से बनता है।', 'Days all done this week: {n} of {m}': 'इस हफ़्ते पूरे हुए दिन: {m} में से {n}', 'Days all done this week: {n}': 'इस हफ़्ते पूरे हुए दिन: {n}', 'Full sessions today: {n} of {m}': 'आज के पूरे सेशन: {m} में से {n}', 'Previous month': 'पिछला महीना', 'Next month': 'अगला महीना', 'All done': 'सब पूरा', 'Partly done': 'कुछ पूरा', 'Stopped for pain': 'दर्द की वजह से रोका', 'Your first session will show up here.': 'आपका पहला सेशन यहाँ दिखेगा।', 'Share this month': 'यह महीना शेयर कीजिए', 'First session kept: {day}.': 'रखा गया पहला सेशन: {day}।', 'Your sheet says': 'आपकी शीट में लिखा है', 'That did not work. Please try again.': 'यह नहीं हो पाया। फिर से कोशिश कीजिए।',
  'Recent sessions': 'पिछले सेशन', 'Only on this phone. Nobody else can see them unless they use this phone.': 'सिर्फ़ इस फ़ोन पर। जो यह फ़ोन इस्तेमाल करेगा, वही देख सकेगा।',
  'Sample': 'नमूना', '{n} of {m} completed': '{m} में से {n} पूरी हुईं', 'Start over': 'नई शुरुआत करें',
  'Delete record': 'रिकॉर्ड मिटाएँ',
  'End the paused session?': 'रुका हुआ सेशन ख़त्म करें?',
  'Leave without saving?': 'बिना सेव किए छोड़ें?',
  'You have not finished it. It will not be kept.': 'यह अभी पूरा नहीं हुआ है। यह रखा नहीं जाएगा।',
  'What you entered here will be lost.': 'यहाँ भरी हुई जानकारी हट जाएगी।',
  'Go back': 'वापस जाएँ',
  'Yes, end it': 'हाँ, ख़त्म करें',
  'Yes, leave': 'हाँ, छोड़ें',
  'Save for later': 'बाद के लिए सेव करें',
  'Find an exercise': 'एक्सरसाइज़ खोजें',
  'Added': 'जुड़ी हुई है',
  'No picture with that name. You can type the exercise in instead.': 'इस नाम की कोई तस्वीर नहीं है। आप एक्सरसाइज़ टाइप कर सकते हैं।',
  'This browser does not let the app keep a login. A private window can cause that.': 'यह ब्राउज़र ऐप को लॉग इन याद नहीं रखने देता। प्राइवेट विंडो में ऐसा हो सकता है।',
  'Changes not yet saved to your account are lost. What is in your account stays there.': 'जो बदलाव अकाउंट में सेव नहीं हुए, वे हट जाएँगे। अकाउंट में जो है, वह रहेगा।',
  'Take my exercises off this phone': 'मेरी एक्सरसाइज़ इस फ़ोन से हटाएँ',
  'Keep my sessions on this phone': 'मेरे सेशन इस फ़ोन पर रखें', 'This phone would not save it.': 'यह फ़ोन इसे सेव नहीं कर सका।',
  'Only the date, the exercises and how each one ended. Not your sheet, notes or voice. Anyone who uses this phone can see it.': 'सिर्फ़ तारीख़, एक्सरसाइज़ और हर एक कैसे ख़त्म हुई। आपकी शीट, नोट या आवाज़ नहीं। यह फ़ोन इस्तेमाल करने वाला कोई भी इसे देख सकता है।',
  'of {n} exercises completed': '/ {n} एक्सरसाइज़ पूरी हुईं', 'Your notes for the physio': 'फ़िज़ियो के लिए आपकी बात', 'A record of what the app guided and what you reported. It is not a medical assessment.': 'ऐप ने क्या कराया और आपने क्या बताया, इसका रिकॉर्ड। यह डॉक्टरी जाँच नहीं है।', 'It disappears when you close this page.': 'यह पेज बंद करते ही मिट जाता है।',
  'You finished every exercise in your plan.': 'आपने अपने प्लान की सारी एक्सरसाइज़ पूरी कीं।', 'You finished all {n} sets of {name}.': 'आपने {name} के सभी {n} सेट पूरे किए।', 'You finished {name}.': 'आपने {name} पूरा किया।',
  'Say your note': 'बोलकर बताइए', 'I have finished': 'हो गया', 'Listening. Tell your physio how it went.': 'सुन रहा हूँ। बताइए, आज कैसा रहा।', 'Connecting microphone': 'माइक जुड़ रहा है',
  'The microphone is not working. Type your note instead.': 'माइक काम नहीं कर रहा। अपनी बात लिख दीजिए।', 'Check these words before you show or send them.': 'दिखाने या भेजने से पहले ये शब्द पढ़ लीजिए।',
  'If you feel this now, get medical help at once.': 'अगर अभी ऐसा लग रहा है, तो तुरंत डॉक्टरी मदद लीजिए।', 'Call 112': '112 पर कॉल करें',
  'Home exercise session': 'घर पर एक्सरसाइज़', 'The patient reported pain or a problem.': 'मरीज़ ने दर्द या परेशानी बताई है।', 'Make a picture to share': 'भेजने के लिए तस्वीर बनाएँ', 'The picture could not be made. Print it or download it instead.': 'तस्वीर नहीं बन सकी। इसे प्रिंट या डाउनलोड कीजिए।',
  'Your picture': 'आपकी तस्वीर', 'It is made on this phone. Nothing is sent until you share it.': 'यह इसी फ़ोन पर बनी है। जब तक आप शेयर न करें, कुछ नहीं भेजा जाता।', 'Include my notes': 'मेरी बात भी जोड़ें', Share: 'शेयर करें', 'Save picture': 'तस्वीर सेव करें',
  'Listening. Ask me to read the report, save it as a PDF, write a note or send it.': 'सुन रहा है। रिपोर्ट सुनने, PDF सेव करने, नोट लिखने या भेजने के लिए बोलिए।', 'Turn off the microphone': 'माइक बंद करें', 'Save as PDF': 'PDF सेव करें',
  'Send to your physio': 'फ़िज़ियो को भेजें', 'Your phone could not open the share menu. Print it or download it instead.': 'फ़ोन भेजने का मेन्यू नहीं खोल सका। इसे प्रिंट या डाउनलोड कीजिए।', 'Download as text': 'टेक्स्ट में डाउनलोड करें',
}

const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (all, k: string) => String(v[k] ?? all))
type Pattern = { test: RegExp; keys: string[]; own: string }
/** Messages that arrive already filled in, such as "Heel slides needs a name." */
const patternsIn = (lines: Record<string, string>): Pattern[] => Object.entries(lines).filter(([en]) => en.startsWith('{x}') || en.startsWith('Read as')).map(([en, own]) => {
  const keys = [...en.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!)
  return { test: new RegExp(`^${en.replace(/[.?()]/g, '\\$&').replace(/\{\w+\}/g, '(.+)')}$`), keys, own }
})
const patterns = new WeakMap<Record<string, string>, Pattern[]>()

export type Words = (text: string, values?: Record<string, string | number>) => string
const linesOf = (lang: Lang) => (lang === 'hi-IN' ? HINDI : tongueOf(lang)?.screen)
/** The screens are in this language, and not in English for want of a translation. */
export const inOwnWords = (lang: Lang) => !!linesOf(lang)
/** For the `lang` attribute. */
export const pageLang = (lang: Lang) => (inOwnWords(lang) ? lang.replace('od-', 'or-') : 'en-IN')
/** Numbers stay 1, 2, 3, as on the sheet. */
export function dateIn(at: Date | number, lang: Lang, how: 'day' | 'moment' | 'time'): string {
  const page = pageLang(lang), known = Intl.DateTimeFormat.supportedLocalesOf(page).length > 0
  // Few browsers know the months in Odia. Numbers are better than English there.
  if (!known) return new Date(at).toLocaleString('en-IN', how === 'time' ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } : { day: '2-digit', month: '2-digit', ...(how === 'moment' && { year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) })
  return new Date(at).toLocaleString(`${page}-u-nu-latn`, how === 'day' ? { day: 'numeric', month: 'long' } : how === 'time' ? { timeStyle: 'short' } : { dateStyle: 'medium', timeStyle: 'short' })
}
const knows = (lang: Lang) => Intl.DateTimeFormat.supportedLocalesOf(pageLang(lang)).length > 0
export const monthIn = (at: Date, lang: Lang) => (knows(lang) ? at.toLocaleString(`${pageLang(lang)}-u-nu-latn`, { month: 'long', year: 'numeric' }) : `${at.getMonth() + 1}/${at.getFullYear()}`)
/** Monday first. */
export const weekdaysIn = (lang: Lang): string[] => (knows(lang) ? Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i, 12).toLocaleString(pageLang(lang), { weekday: 'narrow' })) : ['ସୋ', 'ମ', 'ବୁ', 'ଗୁ', 'ଶୁ', 'ଶ', 'ର'])
export function words(lang: Lang): Words {
  const lines = linesOf(lang)
  if (!lines) return (text, v = {}) => fill(text, v)
  if (!patterns.has(lines)) patterns.set(lines, patternsIn(lines))
  const say: Words = (text, v = {}) => {
    if (lines[text]) return fill(lines[text], v)
    for (const p of patterns.get(lines)!) {
      const m = text.match(p.test)
      if (m) return fill(p.own, Object.fromEntries(p.keys.map((k, i) => [k, m[i + 1]!])))
    }
    const n = text.match(/^Exercise (\d+)$/)
    return n && lines['Exercise {n}'] ? fill(lines['Exercise {n}'], { n: n[1]! }) : fill(text, v)
  }
  return say
}
