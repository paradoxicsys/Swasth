# Submission pack

The demo script is in DEMO.md. Fill every `[ ]` from EVALUATION.md, never from `npm test`.

## Submission copy draft

### Title
Swasth — your physio's sheet, spoken in your language

### One-line description
Swasth turns a paper physiotherapy sheet into a confirmed, hands-free spoken exercise session in Hindi/Hinglish or English, with voice interruption, pain-stop logging, and a summary for the physiotherapist.

### Problem
Home physiotherapy depends on patients following a paper sheet without supervision. Reading instructions, remembering sequence and dosage, counting repetitions, and exercising simultaneously is difficult, especially for older patients or people with pain and limited mobility. Existing digital programmes usually begin after a clinic has digitised the plan; many patients still leave with paper. In a study of 92 stroke survivors in India, only 28% did more than 70% of the home exercise they were prescribed ([Mahmood et al., 2020](https://doi.org/10.1002/pri.1827)).

### Solution
The patient photographs the sheet. Sarvam Document AI extracts the exercises, the patient confirms or edits every uncertain field, and a deterministic session engine guides the confirmed plan aloud. The patient can pause, repeat, skip, or report pain by voice without touching the phone. A pain report halts the guidance, records where it happened, and asks if the patient feels able to go on. Without a clear yes, the session ends. At the end, the patient receives a summary to show the physiotherapist.

### Why Sarvam
- Document AI reads the sheet, and each detail keeps the words it came from.
- Saaras v4 realtime hears interruptions and commands.
- Sarvam Prism classifies ambiguous intent and safety signals with probabilities.
- Bulbul v4 Flash speaks calm, clear guidance.
- Sarvam 105B puts confirmed instructions into plain Hindi or English for the patient to review, and any changed number is rejected. The summary is built by code from the event log.

### Safety by design
Swasth does not diagnose, prescribe, generate exercises, assess form, or decide whether pain is harmless. Every dosage field is traceable to the sheet, missing information remains missing, uncertain extraction requires confirmation, spoken instructions come from confirmed structured fields, and pain stops guidance immediately.

### What we built
Mobile-first installable PWA with sheet upload, editable confirmation cards, Hindi/Hinglish and English voice guidance, hands-free controls, deterministic session pacing, pain-stop logging, and a printable session summary. Add Kannada here only if tested end to end.

### Evidence
Measured on the live site on 26 and 27 Dec. Details are in EVALUATION.md.
- Sheet reading: on six made-up sheets it found 16 of 18 exercises, and every number and side was correct for those 16.
- Computer voice, 58 phrases: severe symptoms stopped it 16 of 16 times, pain 21 of 22, stop 12 of 20. Test again after the "stop" fix, with new phrases.
- Computer voice: guidance halted a median of 0.7 s after the phrase ended.

Still to fill:
- Pain and stop recall, real people on a phone: `[ ]`
- Median voice-command response time on a phone: `[ ]`
- First-time users completing the sample session: `[ ]`
- Devices tested: `[ ]`

### Do not write
- "Handwritten sheets". No sheet written with a pen has been tested, and handwriting-style ones lost an exercise.
- Kannada, or any language not ticked in EVALUATION.md.
- The voice numbers without the words "computer voice".

### Form fields
| Field | Value |
| --- | --- |
| Repo | https://github.com/paradoxicsys/Swasth |
| Live link | https://swasth.xabyzx6pmnkem.ap-south-1.cs.amazonlightsail.com/ |
| Demo video | `[ ]` |
| Sarvam products | Sarvam 105B, Sarvam Prism, Saaras, Bulbul, Document AI |
| Team name | Team Sisyphus |
| Members | Shambhu Yadav, Arnav Yadav, Ratnesh Vaibhav |

### Screenshots to take from the final design
1. The sheet beside what was read, with one highlighted detail
2. A counted hold
3. The pain stop
4. The summary for the physio

## Judge Q&A

**How is this different from Physitrack or similar apps?**  
Those products generally start with a clinic-created digital programme. Swasth starts from the paper sheet already in the patient's hand and makes it usable hands-free in Hindi/Hinglish and English.

**What if it reads the sheet wrong?**  
Each detail is shown with the words it came from. Uncertain details are highlighted, and the session cannot start until the user confirms the plan. In our tests it sometimes left out a whole exercise on handwriting-style sheets, so the user compares the plan with the paper and can add what is missing.

**What if the patient reports pain?**  
Guidance halts immediately and the event is logged. The app asks if they feel able to go on, and never tells them to or judges whether the pain is normal. A "no", no answer, or pain again in the same exercise ends the session. A serious symptom shows 112 at once.

**Does the camera check form?**  
Only as an optional extra for a few exercises. It counts repetitions and gives gentle cues such as "Your heels seem to lift". Video stays on the phone. It can be wrong, it never says an exercise is safe or done correctly, and it does not replace the physiotherapist.

**Why a PWA instead of a native app?**  
A patient or judge can open one link/QR code with no install friction. The core engine is platform-independent, so a native wrapper can come later for reminders and deeper OS integration.

**What happens to the patient's sheet?**
Your sheet is sent to Sarvam for reading. Sarvam may retain uploaded documents and results under its data policy, so use the sample or manual entry if you do not want to upload a real sheet. An account is optional. With one, we store your name, phone number, checked exercises, app choices and the past sessions you chose to keep. We never store your photo, voice, camera pictures or notes.
