# Submission pack

The demo script is in DEMO.md. Fill every `[ ]` from EVALUATION.md, never from `npm test`.

## Submission copy draft

### Title
Ghar Ka Physio — your physio's sheet, spoken in your language

### One-line description
Ghar Ka Physio turns a paper physiotherapy sheet into a confirmed, hands-free spoken exercise session in Hindi/Hinglish or English, with voice interruption, pain-stop logging, and a summary for the physiotherapist.

### Problem
Home physiotherapy depends on patients following a paper sheet without supervision. Reading instructions, remembering sequence and dosage, counting repetitions, and exercising simultaneously is difficult, especially for older patients or people with pain and limited mobility. Existing digital programmes usually begin after a clinic has digitised the plan; many patients still leave with paper.

### Solution
The patient photographs the sheet. Sarvam Document AI extracts the exercises, the patient confirms or edits every uncertain field, and a deterministic session engine guides the confirmed plan aloud. The patient can pause, repeat, skip, or report pain by voice without touching the phone. A pain report ends the guidance and records where it happened. At the end, the patient receives a summary to show the physiotherapist.

### Why Sarvam
- Document AI reads the sheet. Say "handwritten" only if `npm run compare` supports it.
- Saaras v4 realtime hears interruptions and commands.
- Sarvam Prism classifies ambiguous intent and safety signals with probabilities.
- Bulbul v4 Flash speaks calm, clear guidance.
- Sarvam 105B puts confirmed instructions into plain Hindi or English for the patient to review, and any changed number is rejected. The summary is built by code from the event log.

### Safety by design
Ghar Ka Physio does not diagnose, prescribe, generate exercises, assess form, or decide whether pain is harmless. Every dosage field is traceable to the sheet, missing information remains missing, uncertain extraction requires confirmation, spoken instructions come from confirmed structured fields, and pain stops guidance immediately.

### What we built
Mobile-first installable PWA with sheet upload, editable confirmation cards, Hindi/Hinglish and English voice guidance, hands-free controls, deterministic session pacing, pain-stop logging, and a printable session summary. Add Kannada here only if tested end to end.

### Evidence to fill after testing
- Extraction field accuracy: `[ ]`
- Pain/stop command recall: `[ ]`
- Median voice-command response time: `[ ]`
- First-time users completing the sample session: `[ ]`
- Devices tested: `[ ]`

## Judge Q&A

**How is this different from Physitrack or similar apps?**  
Those products generally start with a clinic-created digital programme. Ghar Ka Physio starts from the paper sheet already in the patient's hand and makes it usable hands-free in Hindi/Hinglish and English.

**What if the handwriting is wrong?**  
Extraction is source-linked and confidence-scored. Uncertain or missing fields are highlighted and must be confirmed or edited. The session cannot start from an unconfirmed plan.

**What if the patient reports pain?**  
Guidance stops immediately, the event is logged, and the app does not tell the patient to continue or judge whether the pain is normal.

**Why not use the camera to check form?**  
Because incorrect form feedback would be unsafe and unreliable in this scope. The MVP solves adherence, pacing, language, and reporting without pretending to replace the physiotherapist.

**Why a PWA instead of a native app?**  
A patient or judge can open one link/QR code with no install friction. The core engine is platform-independent, so a native wrapper can come later for reminders and deeper OS integration.

**What happens to the patient's sheet?**
Your sheet is sent to Sarvam for reading. Sarvam may retain uploaded documents and results under its data policy, so use the sample or manual entry if you do not want to upload a real sheet. Our app has no accounts and no database.
