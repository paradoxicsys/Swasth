# Swasth — speedrun execution board

## Internal deadlines

- **25 Dec night:** deployed vertical slice
- **26 Dec night:** complete golden path with real Sarvam APIs
- **27 Dec 22:00 IST:** feature-complete, deployed, feature freeze
- **28 Dec night:** tested, demo recorded, submission-ready
- **29 Dec:** buffer, rehearsal, submit early
- **30 Dec 00:00 IST:** official close

## Locked decisions

- Mobile-first installable PWA, not native
- One TypeScript repo: Vite + React frontend, Fastify backend
- One HTTPS deployment; backend proxies Sarvam HTTP and realtime WebSocket traffic
- No accounts, database, dashboard, or medical Q&A
- Changed 28 Dec: accounts are optional and use a small database (#63). The app works the same without one
- Changed 26 Dec: optional on-device camera cues, off by default. If squats have not passed on real phones by 27 Dec 18:00 IST, the option is hidden
- Changed 28 Dec, for after the submission: the voice may hold a general conversation (`CHAT=on`, off by default). It never changes amounts or the session, and was to stay off for real users until a physio has read the replies. On 29 Dec the project owner decided to try it on the live site first
- Hindi/Hinglish + English first; Kannada only if proven by 27 Dec noon
- Deterministic session engine; LLM never improvises session instructions
- Sample/manual fallback always available

## Parallel lanes

### Shambhu — systems and safety
Sarvam integrations, extraction schema/validation, session state machine, intent/pain logic, deployment, secrets/privacy checks.

### Arnav (Member 2) — PWA and audio
Upload/confirmation/session/summary screens, microphone streaming, TTS playback/interruption, wake lock, accessibility, PWA manifest.

### Ratnesh (Member 3) — evidence and demo
Sample sheets, expected outputs, voice test set, spoken scripts, user trials, evaluation table, demo video, submission copy, screenshots.

## Tonight, in order

1. **30 minutes:** shared types, mocks, repo, env template, deploy skeleton.
2. **Next 60–90 minutes:** Arnav builds the full flow on mocks; Shambhu smoke-tests all Sarvam APIs; Ratnesh prepares test assets.
3. **Next block:** connect one hardcoded exercise to Bulbul + Saaras and prove voice pause/resume on a real phone.
4. **Before sleep:** merge everything to `main`, redeploy, record blockers and tomorrow's first tasks. Do not leave integration for the morning.

## Merge and blocker rules

- Merge to `main` every 3–4 working hours.
- `main` must always deploy.
- A blocker gets 60 minutes, then the pre-decided fallback is used.
- No long-lived branches or last-day big-bang integration.
- Every bug report includes input/transcript, expected result, actual result, device, and browser.

## Pre-decided fallbacks

- Document AI Extract weak → Parse + strict normalisation → manual/sample path
- Realtime STT proxy weak → touch controls (chunked REST STT is not built)
- Prism weak/slow → deterministic keyword intent only
- Kannada weak → Hindi/Hinglish + English only
- PDF weak → printable summary view

## Daily finish lines

### 25 Dec
Public URL works; sample sheet reaches editable cards; one exercise pauses by voice.

### 26 Dec
Real sheet → confirmation → guided session → pain stop → summary works on Android Chrome and iPhone Safari.

### 27 Dec
Feature-complete and frozen by 22:00; backup demo recorded; submission drafted.

### 28 Dec
Repeated reliability runs pass; final demo and submission package ready.

### 29 Dec
Rehearse and submit. No new features.
