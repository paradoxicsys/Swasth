# Submission pack

The demo script is in DEMO.md. Fill every `[ ]` from EVALUATION.md, never from `npm test`.

## Submission copy draft

### Title
Swasth — your physio's sheet, spoken in your language

### One-line description
Swasth turns a paper physiotherapy sheet into a confirmed, hands-free spoken exercise session in ten Indian languages and English, Hinglish included. It can be interrupted by voice, halts at the first word of pain, and ends with a summary for the physiotherapist.

### Problem
Home physiotherapy depends on patients following a paper sheet without supervision. Reading instructions, remembering sequence and dosage, counting repetitions, and exercising simultaneously is difficult, especially for older patients or people with pain and limited mobility. Existing digital programmes usually begin after a clinic has digitised the plan; many patients still leave with paper. In a study of 92 stroke survivors in India, only 28% did more than 70% of the home exercise they were prescribed ([Mahmood et al., 2020](https://doi.org/10.1002/pri.1827)).

### Solution
The patient photographs the sheet. Sarvam Document AI extracts the exercises, the patient confirms or edits every uncertain field, and a deterministic session engine guides the confirmed plan aloud. The patient can pause, repeat, skip, or report pain by voice without touching the phone. A pain report halts the guidance, records where it happened, and asks if the patient feels able to go on. They can continue gently, take a break, skip that exercise or finish. If they say no, or don't answer for a minute, the session ends. At the end, the patient receives a summary to show the physiotherapist.

### Why Sarvam
- Document AI reads the sheet, and each detail keeps the words it came from.
- Saaras v4 realtime hears interruptions and commands.
- Sarvam Prism classifies ambiguous intent and safety signals with probabilities.
- Bulbul v4 Flash speaks calm, clear guidance.
- Sarvam 105B puts instructions into plain words in the chosen language for the patient to review, and any changed number is rejected. The summary is built by code from the event log.

### Safety by design
Swasth does not diagnose, prescribe, generate exercises, say that a movement is done correctly, or decide whether pain is harmless. Every dosage field is traceable to the sheet, missing information remains missing, uncertain extraction requires confirmation, and spoken instructions come from confirmed structured fields.

Everything halts at the first word of pain, and the app asks if the patient feels able to go on. They can continue, more slowly, take a break, skip that exercise or finish. A "no", no answer for a minute, or pain again in the same exercise ends the session, and no command restarts it. Chest pain, a fall and other serious symptoms get no question: the app shows 112 at once. Pain is always in the summary, also when the patient went on.

A physiotherapist told us on a call on 29 Dec that it looks good overall, and guided us to add more guardrails. Since that call, questions about health are sent to the physio instead of being answered, and a second check reads every reply before it is spoken, and is there to stop medical advice or a promise that something is safe. This was informal advice, not a clinical approval.

### What we built
A mobile-first installable PWA with:
- Sheet upload and editable confirmation cards. It also reads how often, and for how many weeks, each exercise should be done.
- Voice guidance and hands-free controls in Hindi/Hinglish, English, Kannada, Tamil, Telugu, Bengali, Marathi, Gujarati, Malayalam, Punjabi and Odia. Native speakers tried the app in all 11 languages. The language numbers in our results come from typed text and a computer voice.
- Moving pictures of 50 exercises, each from two angles. The patient can ask for the other angle by voice.
- An optional camera. All 50 exercises are guided by voice and a 3D figure. For 15 of them, the camera can also count your repetitions. The picture stays on the phone.
- A calendar for the number of days the patient chooses: what was done, what is coming, and a summary of all the days for the physio as a PDF or a picture.
- A session summary that can be read aloud, printed or saved as a PDF. The patient can add a note by voice.
- An optional account, to see the same exercises on another phone.

### Evidence
Measured from 26 to 29 Dec. Details are in EVALUATION.md. None of this is a test with people.
- Made-up sheets, 27 Dec: on six of them it found 16 of 18 exercises, and every number and side was correct for those 16. The two it missed were on handwriting-style sheets. After a fix on 28 Dec, both sheets gave 3 of 3 exercises in 3 runs each.
- Pen-written sheets: on three pages written by the team and photographed on a phone, it found every exercise and kept the warning in 9 of 9 runs. An untidy "12" was read as 10.
- Reading time: 18 of 18 readings of three pen-written pages finished, in a median of 18 s and 38 s at the slowest.
- Computer voice, 58 phrases, 26 and 27 Dec: severe symptoms halted it 16 of 16 times, pain 21 of 22, stop 12 of 20. Two of the 16 severe ones were taken as ordinary pain, so 112 did not show. This was before the fixes for both, and has not been measured again with new phrases.
- The same test: guidance halted a median of 0.7 s after the phrase ended.
- Typed text, 11 languages, 29 Dec: it did the right thing for 342 of 396 new, harder sentences (86%). Its weakest point is talk meant for somebody else, 14 of 33.
- Typed text, 11 languages, 29 Dec: it understood 257 of 286 answers to its questions about pain, breaks and finishing (90%). Nobody was told to go on without having said so.
- Computer voice in a browser, 28 Dec: a whole session was done in all 11 languages with nothing tapped after the start. Some commands needed a second try. The questions about pain and finishing were added after this.

Still to fill:
- Pain and stop recall, real people on a phone: `[ ]`
- Median voice-command response time on a phone: `[ ]`
- First-time users completing the sample session: `[ ]`
- Devices tested: `[ ]`

### Do not write
- "Handwritten sheets" without "written by the team". No real patient's sheet has been tested.
- The number for typed sentences without the words "typed text".
- That it was tested with people on a phone, until the blanks above are filled.
- That the camera corrects form, or that a physio approved anything. One gave informal feedback on a call, and asked for more guardrails.
- The voice numbers without the words "computer voice".

### Form fields
| Field | Value |
| --- | --- |
| Repo | https://github.com/paradoxicsys/Swasth |
| Live link | https://swasth.xabyzx6pmnkem.ap-south-1.cs.amazonlightsail.com/ |
| Demo video | https://youtu.be/dDFoawqbpFc |
| Sarvam products | Sarvam 105B, Sarvam Prism, Saaras, Bulbul, Document AI |
| Team name | Team Sisyphus |
| Members | Shambhu Yadav, Arnav Yadav, Ratnesh Vaibhav |

### Screenshots to take from the final design
1. The sheet beside what was read, with one highlighted detail
2. A counted hold
3. The question after pain, and the pain stop
4. The summary for the physio

## Judge Q&A

**How is this different from Physitrack or similar apps?**  
Those products generally start with a clinic-created digital programme. Swasth starts from the paper sheet already in the patient's hand and makes it usable hands-free in ten Indian languages and English.

**What if it reads the sheet wrong?**  
Each detail is shown with the words it came from. Uncertain details are highlighted, and the session cannot start until the user confirms the plan. It can still make mistakes: an untidy "12" was read as 10 in our tests. So the user compares the plan with the paper, and can correct it or add what is missing.

**What if the patient reports pain?**  
Guidance halts immediately and the event is logged. The app asks if they feel able to go on, and never tells them to or judges whether the pain is normal. A "no", no answer, or pain again in the same exercise ends the session. A serious symptom shows 112 at once.

**Does the camera check form?**  
Only as an optional extra, for 15 of the 50 exercises. It counts repetitions, and for some exercises gives gentle cues such as "Your heels seem to lift". Video stays on the phone. It can be wrong, it never says an exercise is safe or done correctly, and it does not replace the physiotherapist.

**Why a PWA instead of a native app?**  
A patient or judge can open one link/QR code with no install friction. The core engine is platform-independent, so a native wrapper can come later for reminders and deeper OS integration.

**What happens to the patient's sheet?**
Your sheet is sent to Sarvam for reading. Sarvam may retain uploaded documents and results under its data policy, so use the sample or manual entry if you do not want to upload a real sheet. An account is optional. With one, we store your name, phone number, checked exercises, app choices and the past sessions you chose to keep. We never store your photo, voice, camera pictures or notes.
