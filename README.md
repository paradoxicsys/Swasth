# Swasth

Your physio's sheet, spoken in your language.

Photograph a home exercise sheet, check what was read, put the phone down, and exercise to spoken guidance. Say "ruko" to pause, or "dard ho raha hai" to stop. It repeats a confirmed plan. It never adds to one.

## Run it

Needs Node 22 or later.

```
npm install
cp .env.example .env     # add SARVAM_API_KEY
npm run build && npm start     # http://localhost:8080
```

While developing, run `npm run dev:server` and `npm run dev:web` in two terminals. Without a key, the sample sheet, manual entry, buttons and the phone's own voice still work. `?debug=1` adds a box for typing voice commands and shows how each was understood.

| Command | What it does |
| --- | --- |
| `npm test` | Engine, safety, validation and server tests. No key or network needed |
| `npm run check` | Type check |
| `npm run smoke` | Calls all five Sarvam services for real |
| `npm run compare` | Scores Extract against Parse + 105B on the sample sheets. Add `-- <site address>` to score a deployed app without a key |
| `npm run heldout` | Checks collected phrases for repeats before the spoken test |

## How it fits together

| Path | Role |
| --- | --- |
| `src/shared/types.ts` | The contract between everyone's work |
| `src/shared/engine.ts` | The session state machine. Decides everything that happens |
| `src/shared/safety.ts` | Pain and stop words, echo handling, Prism thresholds |
| `src/shared/plan.ts` | Checks extracted fields against the sheet's own words |
| `src/shared/numbers.ts` | Works out which field each number on the sheet belongs to |
| `src/shared/bargein.ts` | Makes the prompt go quiet when someone talks over it |
| `src/shared/form.ts` | Counts repetitions and picks cues from body points |
| `src/web/camera.ts` | Camera and on-device pose tracking |
| `src/shared/lines.ts` | Every sentence the app can speak |
| `src/server/sarvam.ts` | The only file that knows Sarvam's URLs and models |
| `src/web/` | Screens, microphone and playback |

## Safety rules in code

- A number is flagged unless the sheet's own words give it for that field, even if the model was sure. "5 second roke, 10 baar" cannot become 5 repetitions.
- Missing details stay empty. With no hold, count or rest on the sheet, the user sets the pace and says "done".
- A session cannot be created from an unconfirmed plan.
- Pain and stop words act on partial transcripts, with no model involved.
- After a pain report, no command restarts guidance.
- "No pain" pauses and asks. It is never ignored.
- A translated instruction that changes a number is rejected.
- The only timing the app adds is a 3-second gap around holds, and the app tells the user so.

## Camera (optional, off by default)

For a few exercises the phone's camera can count repetitions and give simple spoken cues. MediaPipe Pose Landmarker Lite (`@mediapipe/tasks-vision`, Apache-2.0) finds body points on the phone. Plain rules in `form.ts` do the rest, and no AI model writes the advice.

- Offered for squats only. Lunges and push-ups have rules too, but appear only with `?debug=1` until they pass the test on real phones.
- The user stands side-on. At an angle it only counts. Facing the camera, it asks them to turn.
- A cue needs the same thing in two repetitions in a row, and is never spoken during a pause, the pain question or after a pain stop.
- The count never ends a set. The user still says "done".
- **The limits are the team's guesses.** No physio has reviewed them, and they have not been tested on real phones.
- `?debug=1` shows the measured angle and can save body points, never pictures, for tuning.

## Sarvam services

| Service | Model | Used for | Measured latency |
| --- | --- | --- | --- |
| Document AI | `sarvam-vision-v1` | Reading the sheet | not yet run |
| Saaras v4 Realtime | `saaras:v4` | Hearing commands | not yet run |
| Prism | `sarvam-prism` | Speech with no keyword | not yet run |
| Bulbul v4 Flash | `bulbul:v4-flash` | Speaking | not yet run |
| Sarvam 105B | `sarvam-105b` | Wording in the chosen language, and the Parse path | not yet run |

**Extraction path:** not decided. `extract` is the default until `npm run compare` has been run.

The end-of-session summary is built from the event log by code, not by a model, so it cannot add a medical interpretation.

## Privacy

There are no accounts, database, or request logs. Camera pictures are read on the phone and never sent or saved. MediaPipe would send usage metrics to Google, so `index.html` has a rule that blocks connections to other websites. The plan and session live in the browser tab. The server holds a finished reading in memory until the browser collects it, for 15 minutes at most. Sheets are sent to Sarvam for reading, and audio for speech recognition. Sarvam may retain uploaded documents and results under its data policy. Its docs disagree on how long and describe no way to delete them sooner, so we quote no period. The app says this before anyone uploads.

## Sample sheets

All are made up. Never add a real patient's sheet. `sheet-1` to `sheet-3` and `sheet-a` to `sheet-c` each have an answer key. `sheet-1-knee` is the built-in demo. Sheets A and C put frequency and warnings at the bottom for the whole sheet, and B has crossed-out words and a "reps?" that must be highlighted. Sheet 3 has a hold with its 5 crossed out ("5 ?? sec"), which must be highlighted too. `test/samples.test.ts` checks each key against the sheet's wording.

## The people on screen

The man and the woman are from [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) (MIT, licence in `public/LICENSE-ROCKETBOX.md`), in the web versions by [rocketbox-threejs](https://github.com/ch-bas/rocketbox-threejs). Our code recolours them and moves them. `docs/MOVEMENTS.md` lists the guide behind each movement.

## Deploy

One Docker service. It needs WebSockets, HTTPS and `SARVAM_API_KEY`. The daily limits in `.env.example` are counted per process, so run a single instance.
