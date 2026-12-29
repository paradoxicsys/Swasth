# Swasth

Your physio's sheet, spoken in your language.

Photograph a home exercise sheet, check what was read, put the phone down, and exercise to spoken guidance. Say "ruko" to pause. Say "dard ho raha hai", and it halts and asks how you feel. It repeats a confirmed plan and never changes its amounts. For exercises we have drawn, it also says how to do the movement.

It speaks and understands Hindi and English. Kannada, Tamil, Telugu, Bengali, Marathi, Gujarati, Malayalam, Punjabi and Odia are on trial: they work, but no native speaker has checked them. What has been tested, and what has not, is in `docs/EVALUATION.md`.

## Run it

Needs Node 22 or later.

```
npm install
cp .env.example .env     # add SARVAM_API_KEY
npm run build && npm start     # http://localhost:8080 (the app itself is at /app)
```

While developing, run `npm run dev:server` and `npm run dev:web` in two terminals. Without a key, the sample sheet, manual entry, buttons and the phone's own voice still work. `/app?debug=1` adds a box for typing voice commands and shows how each was understood.

| Command | What it does |
| --- | --- |
| `npm test` | Engine, safety, validation and server tests. No key or network needed |
| `npm run check` | Type check |
| `npm run smoke` | Calls all five Sarvam services for real |
| `npm run compare` | Scores Extract against Parse + 105B on the sample sheets. Add `-- <site address>` to score a deployed app without a key |
| `npm run converse` | Sends made-up sentences through the real conversation models and writes the replies for a physio to read |
| `npm run handsfree` | Checks sentences for a session without touching the phone, in 11 languages, with the real Prism |
| `npm run openended` | Scores everyday sentences in 11 languages with the real Prism |
| `npm run tongues -- check ta-IN` | Checks the text of one of the nine trial languages |
| `npm run heldout` | Checks collected phrases for repeats before the spoken test |

## How it fits together

| Path | Role |
| --- | --- |
| `src/shared/types.ts` | The contract between everyone's work |
| `src/shared/engine.ts` | The session state machine. Decides everything that happens |
| `src/shared/asks.ts` | What it asks before anything ends, and what the answers mean |
| `src/shared/safety.ts` | Pain and stop words, echo handling, Prism thresholds |
| `src/shared/plan.ts` | Checks extracted fields against the sheet's own words |
| `src/shared/numbers.ts` | Works out which field each number on the sheet belongs to |
| `src/shared/bargein.ts` | Makes the prompt go quiet when someone talks over it |
| `src/shared/form.ts` | Follows a movement in body points: counts, and notices what needs attention |
| `src/shared/teach.ts` | How to do each movement, said before it starts |
| `src/shared/context.ts` | What the models are told about the session |
| `src/shared/reply.ts` | Checks what the conversation model wrote, and decides whether it may speak |
| `src/server/converse.ts` | The conversation model's rules |
| `src/web/camera.ts` | Camera and on-device pose tracking |
| `src/shared/lines.ts` | Every sentence the app can speak, except conversation replies |
| `src/server/sarvam.ts` | The only file that knows Sarvam's URLs and models |
| `src/web/` | Screens, microphone and playback |

## Safety rules in code

- A number is flagged unless the sheet's own words give it for that field, even if the model was sure. "5 second roke, 10 baar" cannot become 5 repetitions.
- Missing details stay empty. With no hold, count or rest on the sheet, the user sets the pace and says "done".
- A session cannot be created from an unconfirmed plan.
- Pain and stop words act on partial transcripts, with no model involved.
- A pain report halts everything and asks: do you feel able to go on? They can continue, more slowly, take a break, skip that exercise or finish. Pain a second time in the same exercise, a "no", or no answer for a minute ends the session. A serious symptom never gets a question: it shows 112 at once.
- After a pain stop, no command restarts guidance. Pain is always in the report, also when the user went on.
- An exercise that hurt is not offered again at the end. If the user comes back to it, it asks how it feels before it starts.
- "Enough for today" gets at most two questions: rest or finish, and why. Asking to end a second time is never argued with.
- A break can be 2 minutes to an hour. The app says when it is over, twice. This needs the app to stay open: there are no notifications.
- "No pain" pauses and asks. It is never ignored.
- A translated instruction that changes a number is rejected.
- The only timing the app adds is a 3-second gap around holds, and the app tells the user so.

## Conversation (off unless `CHAT=on`)

With `CHAT=on`, people can ask the voice anything in English or Hindi: "why am I doing this one?", then "and can I do it on my bed?". It knows the current exercise, the count, the last few things said, and what the user chose to write about themselves.

1. Pain and stop words act first, on partial transcripts, with no model.
2. Prism reads every other sentence. Pain, stop and commands act as before. It also judges whether the app was being spoken to, and whether only a physio can answer.
3. Only then does `sarvam-105b-conversations` write a reply of one or two sentences. If Prism cannot be reached, nobody has checked the sentence for pain, so there is no reply.
4. `reply.ts` refuses a reply with a number that is not on the sheet, a word that would halt the session by echo, or the wrong language. After two refusals the app uses its own sentences.

The model never changes the session. It cannot speak during the pain question or after a pain stop. **Code cannot check whether advice is right. Keep it off for real users until a physio has read the replies** (`npm run converse`, then `docs/EVALUATION.md`).

## Camera (optional, off by default)

The phone's camera follows the body all through a session. It counts repetitions, shows one short word the moment something needs attention, and says it gently ("Gently. Try taking a little more time."). MediaPipe Pose Landmarker Lite (`@mediapipe/tasks-vision`, Apache-2.0) finds body points on the phone. Plain rules in `form.ts` do the rest, and no AI model writes the advice.

- Follows 22 of the 50 drawn exercises. For the others it is only a mirror and says so: a shoulder blade squeeze hardly shows from any side, and the 27 newest have not been tested with the camera. Lunges and push-ups appear only with `/app?debug=1`.
- On a real sheet it teaches and judges only after the user says that our figure is what their physio showed them.
- Cat camel and quad set also use SpinePose small, which finds points along the back (`spine.worker.ts`). It runs on the phone in its own thread and is downloaded, about 16 MB, only for those two. If it cannot load, they are mirror-only.
- **SpinePose's weights may not be used commercially** (CC BY-NC 4.0, `public/models/SPINEPOSE-LICENSE.txt`). Take them out before Swasth is sold.
- Pelvic tilt and quad set are small movements, so they are measured from where each person rests. Knee to chest follows the hands, because they hide the knee: it cannot tell if the knee comes along.
- Most movements are done side-on. Neck rotation and hip abduction face the camera. It asks the user to turn or move if it cannot see enough.
- A problem has to last about a third of a second. The voice then waits at least 4.5 seconds between cues, and repeats the same one at most three times in a set. The screen always shows it.
- It never speaks during a pause, the pain question or after a pain stop. It never makes a hold longer.
- **While the camera is on, only movement counts.** Time alone never counts a repetition. If nobody moves the app says there is no hurry, twice, and an exercise with a hold is paused after a minute. The seconds of a hold start when the user has reached the position.
- It says each number, and something kind halfway, with three to go and at the last one. When all are counted the set ends by itself. "Done" still works at any time.
- Without the camera, or for an exercise it cannot follow, a set with holds runs on the clock, and the app says first: "I cannot see you, so please follow my count."
- Before the first exercise, and again when the next one needs another place, it shows where to put the phone (`Place.tsx`) and goes on by itself once it can see enough.
- **The limits are the team's guesses.** They were set on our own 3D figures (`test/fixtures/figure-moves.json`). No physio has reviewed them, and they have not been tested on real phones or enough real people.
- `/app?debug=1` shows the measured number and can save body points, never pictures, for tuning.

## Teaching the movement

Before the first repetition the app says in a sentence or two how to move and what to watch, while the figure shows it. "Repeat" gives all three points, with how to begin. The sentences are in `teach.ts` and follow the guides in `docs/MOVEMENTS.md`. They hold no amounts: those come only from the sheet. The sheet's own warning is still read last, and "start" skips the teaching but never the warning. No physio has reviewed these sentences.

## Sarvam services

| Service | Model | Used for | Measured latency |
| --- | --- | --- | --- |
| Document AI | `sarvam-vision-v1` | Reading the sheet | median 18 s, slowest 38 s (18 readings) |
| Saaras v4 Realtime | `saaras:v4` | Hearing commands | final text about 0.7 s after the last word (4 phrases) |
| Prism | `sarvam-prism` | Speech with no keyword | median 0.1 s (6 sentences) |
| Bulbul v4 Flash | `bulbul:v4-flash` | Speaking | median 0.4 s, slowest 0.6 s, for one sentence (6 sentences) |
| Sarvam 105B Conversations | `sarvam-105b-conversations` | Conversation replies, if `CHAT=on` | see `docs/EVALUATION.md` |
| Sarvam 105B | `sarvam-105b` | Wording in the chosen language, and the Parse path | median 0.2 s, slowest 0.3 s, for one instruction (3 instructions) |

These were measured on a laptop: the sheets on 28 Dec with three pen-written pages, the rest on 29 Dec through our own server. The phrases for Saaras were said by a computer voice. They are small samples, and none was measured on a phone. The details are in `docs/EVALUATION.md`.

**Extraction path:** the app uses `extract`. On the six sample sheets it found 16 of 18 exercises on 27 Dec. The two it missed were found in every run after a fix on 28 Dec. The other path, `parse`, has not been scored on these sheets, so the two have not been compared.

The end-of-session summary is built from the event log by code, not by a model, so it cannot add a medical interpretation.

## Privacy

There are no request logs. An account is optional: with one, your name, phone number, checked exercises (with the words from your sheet), language and figure choices, and the past sessions you chose to keep are stored in a Supabase database, and you can delete them all from the account page. Photos, recordings, camera pictures and notes are never stored. On a shared phone, nothing goes into an account until the person logging in says it is theirs, and the server refuses a save or delete meant for another account. Without the two Supabase settings in `.env`, the app runs with no accounts and no database. To set it up, run `db/setup.sql` in the Supabase SQL editor and turn off "Confirm email", because the phone number is used only as a login name and is not verified. Camera pictures are read on the phone and never sent or saved. MediaPipe would send usage metrics to Google, so `index.html` has a rule that blocks connections to other websites. A plan you check and start is kept in this browser until you remove it, with your language and figure, so you can start again with one tap. That includes the words read from your sheet, but never the photo, sound, video or note. Samples are not kept. The session itself lives in the browser tab, so a reload can carry on from the same place, and it is gone when the tab is closed, unless you turn on the short history. The server holds a finished reading in memory until the browser collects it, for 15 minutes at most. Sheets are sent to Sarvam for reading, and audio for speech recognition. The words heard are sent to Prism, to work out what was meant, with the names of the exercises on the list and which are done, so that "the one I skipped" can be found. With `CHAT=on`, a conversation also sends the exercise from the sheet, the progress so far, the last six things said, and the name, goal and feeling the user may have typed. Those three are kept only in memory, never stored, and are gone after a reload. Sarvam may retain uploaded documents and results under its data policy. Its docs disagree on how long and describe no way to delete them sooner, so we quote no period. The app says this before anyone uploads.

## Sample sheets

All are made up. Never add a real patient's sheet. `sheet-1` to `sheet-3` and `sheet-a` to `sheet-c` each have an answer key. `sheet-1-knee` is the built-in demo. Sheets A and C put frequency and warnings at the bottom for the whole sheet, and B has crossed-out words and a "reps?" that must be highlighted. Sheet 3 has a hold with its 5 crossed out ("5 ?? sec"), which must be highlighted too. `test/samples.test.ts` checks each key against the sheet's wording.

## The people on screen

The man, the woman and the older man on the welcome page are our own. The bodies start from [MakeHuman](http://www.makehumancommunity.org)'s free parts (CC0, listed in `public/LICENSE-PEOPLE.md`). The hair, sportswear, skin colours and muscle detail of the man and the woman are ours. Our code moves them. `docs/MOVEMENTS.md` lists the guide behind each movement.

The state outlines on the welcome page's map come from [DataMeet](https://github.com/datameet/maps) (CC BY 4.0, see `public/landing/india/SOURCE.md`).

## Deploy

One Docker service. It needs WebSockets, HTTPS and `SARVAM_API_KEY`. The daily limits in `.env.example` are counted per process, so run a single instance.
