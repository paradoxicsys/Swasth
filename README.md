<div align="center">

# Swasth स्वस्थ

Your physio's sheet, spoken in your language.

[![A son's story: Papa once carried him on his shoulders. Now Papa's shoulder will not lift, and the physio's sheet is just paper. Swasth reads it, speaks it, and stops when it hurts.](docs/media/trailer.webp)](https://youtu.be/dDFoawqbpFc)

**[▶ Try the demo](https://swasth.xabyzx6pmnkem.ap-south-1.cs.amazonlightsail.com/app)** &nbsp;·&nbsp; **[Watch the film](https://youtu.be/dDFoawqbpFc)** &nbsp;·&nbsp; **[See the website](https://swasth.xabyzx6pmnkem.ap-south-1.cs.amazonlightsail.com)**

[![Tests](https://github.com/paradoxicsys/Swasth/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/paradoxicsys/Swasth/actions/workflows/deploy.yml) ![11 languages](https://img.shields.io/badge/languages-11-7a2560) ![Built with Sarvam AI](https://img.shields.io/badge/built%20with-Sarvam%20AI-f28c28) ![No account needed](https://img.shields.io/badge/account-not%20needed-3b1a2b)

</div>

Physiotherapy goes home on a sheet of paper. You cannot read paper while lying on the floor with one leg in the air, and the physio is not there to ask: *which arm? How many times? When do I stop?*

Photograph a home exercise sheet, check what was read, put the phone down, and exercise to spoken guidance. Say "ruko" to pause. Say "dard ho raha hai", and it halts and asks how you feel. It repeats a confirmed plan and never changes its amounts. For exercises we have drawn, it also says how to do the movement.

It speaks and understands ten Indian languages, and English: Hindi, Kannada, Tamil, Telugu, Bengali, Marathi, Gujarati, Malayalam, Punjabi and Odia. What has been tested, and what has not, is in `docs/EVALUATION.md`.

| In short | |
| --- | --- |
| **Who it is for** | Anyone sent home with an exercise sheet, and the family who cannot be there to help |
| **What the physio has to do** | Nothing new. It starts from the paper sheet they already give |
| **What it runs on** | A phone's browser. Nothing to install, no account needed |
| **What it will not do** | Invent an exercise, change an amount, or say that a movement is safe |

Built for the Sarvam Year-End Hackathon 2026, **Hit the Gym** track, by Team Sisyphus.

**On this page:** [Try it](#try-it-in-one-minute) · [What it does](#what-it-does) · [How it works](#how-it-works) · [Where AI is not trusted](#where-ai-is-not-trusted) · [Sarvam services](#sarvam-services) · [Results](#what-we-measured) · [Limits](#limits) · [Run it](#run-it) · [Code guide](#how-it-fits-together)

## Try it in one minute

You need no physio, no sheet and no account. Turn the sound on.

1. Open **[the app](https://swasth.xabyzx6pmnkem.ap-south-1.cs.amazonlightsail.com/app)** and tap **Try the demo**. It is a made-up sheet for a knee. Allow the microphone if you want to talk to it.
2. Say **"start"**, or tap **Start now**. It counts the repetitions and the holds.
3. Say **"dard ho raha hai"** or **"it hurts"**, or tap **I have pain**. It halts and asks if you can go on.
4. Answer **"no"**. The session ends, and the report for the physio says where it hurt.

To see it read a sheet, tap **Add my exercises**, then **See it read a sample sheet**. In our tests a reading took 9 to 38 seconds.

| Start | Count | "It hurts" | Stopped | For the physio |
| :---: | :---: | :---: | :---: | :---: |
| <img src="docs/media/home.webp" width="150" alt="First screen: Your physio's sheet, shown and spoken, with the button Try the demo"> | <img src="docs/media/counting.webp" width="150" alt="Seated knee extension, repetition 1 of 10, set 1 of 2, with the buttons Pause and I have pain"> | <img src="docs/media/pain-question.webp" width="150" alt="Okay, rest for a moment. How does it feel now? Do you feel able to go on, gently? Four answers to tap"> | <img src="docs/media/stopped.webp" width="150" alt="Stopped. Please rest, and do not continue this session. A button to call 112"> | <img src="docs/media/report.webp" width="150" alt="Show this to your physio: 0 of 3 exercises completed. Seated knee extension stopped because of pain, during set 1, repetition 1"> |

## What it does

The clips come from our film. The app's screens are real recordings. Papa is animated.

### It reads the sheet, and shows what it is unsure of

![The sheet is photographed. The app lists each exercise with its amounts. The hold, which has a question mark on the paper, is shown in yellow, and can be edited.](docs/media/read.webp)

The paper says "Hold 5 sec?", so the 5 is yellow. Each detail sits next to the words it came from. Nothing starts until you have confirmed it.

### It guides you while your hands are busy

![The app speaks the instruction, hears "start", counts the hold, and shows Papa in the camera with lines over his body.](docs/media/exercise.webp)

A 3D figure shows the movement, the voice counts, and you answer by talking. If something is hard to see, say "show me from the front" or tap the button, and the figure turns. The camera is optional. All 50 exercises are guided by voice and a 3D figure. For 15 of them, the camera can also count your repetitions. In this clip it is only a mirror. The video never leaves the phone.

### It stops when it hurts

![Papa says it is hurting. The app asks if he can go on, gently. He says no, and it stops the session.](docs/media/pain.webp)

Pain halts everything first. Then it asks. If the answer is no, or nobody answers for a minute, the session ends. A serious symptom gets no question: the 112 screen comes at once.

### It remembers the plan, day by day

Say for how many days, or let the sheet say it. The exercises are there every day, and any day ahead can be opened to see what is coming.

<table>
<tr>
<td width="68%"><img src="docs/media/calendar.webp" alt="December 2026 in the app's calendar. Days are marked all done, partly done, pain reported or planned. 30 December is open and shows three exercises coming up."></td>
<td><img src="docs/media/plan-report.webp" alt="The report for the physio: how many days were all done, partly done or had pain reported, the calendar, and how often each exercise was finished"></td>
</tr>
</table>

When the days are over, it offers a summary for the physio, as a PDF or a picture. There are no streaks: nobody should exercise through pain to keep a row of days going. The sessions in these two pictures are made up.

### It speaks eleven languages

![Name tags of eleven languages, then the same instruction spoken in Bengali, Kannada and Marathi, each on a patterned cloth.](docs/media/languages.webp)

![The first screen of the app in Hindi, English, Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Punjabi and Odia](docs/media/all-languages.webp)

<table>
<tr>
<td width="32%"><img src="docs/media/library.webp" alt="Pick from pictures: seated knee extension, straight leg raise, heel slides and squats, each as a 3D figure"></td>
<td>

**No photo? Pick or type.** There are 50 exercises drawn in 3D. Hold a picture to see it move, tap **+**, then copy the amounts from your sheet. You can also type in any exercise.

**The website** explains the idea to someone who has never seen a physio's sheet.

<img src="docs/media/landing.webp" alt="The website: Your physio can't come home with you. Their instructions can.">

</td>
</tr>
</table>

## How it works

```mermaid
flowchart LR
  subgraph Phone["📱 Phone browser"]
    UI["Screens and 3D figure<br/>React"]
    Mic["Microphone"]
    Cam["Camera<br/>pose tracking on the phone"]
    Engine["Session engine<br/>plain code, no AI"]
  end
  subgraph Server["Our server, Fastify"]
    API["Holds the key,<br/>daily limits, checks"]
  end
  subgraph Sarvam["Sarvam AI"]
    Doc["Document AI<br/>reads the sheet"]
    STT["Saaras v4<br/>hears"]
    Prism["Prism<br/>understands"]
    LLM["Sarvam 105B<br/>words in your language"]
    TTS["Bulbul v4 Flash<br/>speaks"]
  end
  Cam -- "counts, never video" --> Engine
  Engine <--> UI
  UI -- "photo of the sheet" --> API
  Mic -- "live sound" --> API
  Engine -- "what to say" --> API
  API --> Doc & STT & Prism & LLM & TTS
  API -- "text, meaning, voice" --> Engine
```

### From paper to a plan you confirmed

```mermaid
sequenceDiagram
  actor You
  participant App
  participant Server
  participant Doc as Sarvam Document AI
  You->>App: Photo or PDF of the sheet
  App->>Server: Upload
  Server->>Doc: Read it into fixed fields
  Doc-->>Server: Exercises, amounts, the words they came from
  Note over Server: Plain code checks every number<br/>against the sheet's own words
  Server-->>App: Plan, with unclear details marked
  App-->>You: Yellow where it is not sure
  You->>App: Correct it, or say it is right
  Note over App: No confirmation, no session
```

### What happens to every sentence you say

Safety words come first and need no model, so they can act before the sentence is finished.

```mermaid
flowchart TD
  A["You speak"] --> B["Saaras: live text"]
  B --> C{"Pain or stop word?<br/>word list, partial text"}
  C -- yes --> H["Halt now"]
  C -- no --> D{"A command we know?<br/>start, repeat, next"}
  D -- yes --> E["Do it"]
  D -- no --> P["Prism: what did they mean?"]
  P -- "pain or stop" --> H
  P -- "a command" --> E
  P -- "a health question" --> K["Ask your physio,<br/>and note it in the report"]
  P -- "talking to someone else" --> I["Carry on"]
  P -- "not sure" --> Q["Pause or ask again"]
  H --> F{"Serious symptom?"}
  F -- yes --> S["Stop, and show 112"]
  F -- no --> G["Ask before anything<br/>starts or ends"]
```

### What happens when it hurts

```mermaid
flowchart LR
  E["Exercising"] -- "it hurts" --> A{{"Halt, rest, and ask:<br/>can you go on, gently?"}}
  E -- "pain a second time,<br/>or a serious symptom" --> S["Stopped<br/>No command restarts it"]
  A -- "yes" --> E
  A -- "leave this one out" --> N["Next exercise"]
  A -- "longer break" --> B["Break, until<br/>you say start"]
  A -- "no, or silence<br/>for a minute" --> S
  S --> R["Report for the physio,<br/>with where it hurt"]
```

## Where AI is not trusted

The models read, hear and speak. Plain code decides, and you confirm.

| Decision | Who makes it | Code |
| --- | --- | --- |
| Is this number really on the sheet? | Code compares it with the sheet's own words | [`plan.ts`](src/shared/plan.ts), [`numbers.ts`](src/shared/numbers.ts) |
| Is the plan right? | You | [`Confirm.tsx`](src/web/Confirm.tsx) |
| What happens next in a session? | A state machine, with no model in it | [`engine.ts`](src/shared/engine.ts) |
| Did someone say "pain" or "stop"? | A word list first, then Prism for everything else | [`safety.ts`](src/shared/safety.ts), [`router.ts`](src/shared/router.ts) |
| Is this exercise safe for me? | Your physio. The app recognises questions about health and answers them with a fixed sentence | [`reply.ts`](src/shared/reply.ts) |
| May they go on after pain? | They do, and only a clear yes counts | [`asks.ts`](src/shared/asks.ts) |
| What does the report say? | Code, from the log of what happened | [`Summary.tsx`](src/web/Summary.tsx), [`days.ts`](src/web/days.ts) |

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
| `npm run tongues -- check ta-IN` | Checks the text of one of the nine added languages |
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
| `src/web/days.ts` | Works out the calendar: what was done, and what is planned |
| `src/web/` | Screens, microphone and playback |

<details>
<summary><b>In depth: safety rules, conversation, camera and teaching</b></summary>

## Safety rules in code

- A number is flagged unless the sheet's own words give it for that field, even if the model was sure. "5 second roke, 10 baar" cannot become 5 repetitions.
- Missing details stay empty. With no hold, count or rest on the sheet, the user sets the pace and says "done".
- A session cannot be created from an unconfirmed plan.
- Pain and stop words act on partial transcripts, with no model involved.
- A pain report halts everything and asks: do you feel able to go on? They can continue, more slowly, take a break, skip that exercise or finish. Pain a second time in the same exercise, a "no", or no answer for a minute ends the session. A serious symptom never gets a question: it shows 112 at once.
- After a pain stop, no command restarts guidance. Pain is always in the report, also when the user went on.
- An exercise that hurt is not offered again at the end. If the user comes back to it, it asks how it feels before it starts.
- "Enough for today" gets at most two questions: rest or finish, and why. Asking to end a second time is never argued with.
- A break can be 2 minutes to an hour. Until it is over, the app stays quiet about anything else said in the room, and hears only pain, a wish to go on, finish or skip, and a wish for more time. It says when the break is over, twice. This needs the app to stay open: there are no notifications.
- "No pain" pauses and asks. It is never ignored.
- A translated instruction that changes a number is rejected.
- The only timing the app adds is a 3-second gap around holds, and the app tells the user so.

## Talking with people

- The app asks a short question in quiet moments: "How are you feeling today?" before the first exercise is explained, and "How did that one feel?" once for each exercise, in the rest after a set. It never asks while somebody moves or speaks, in a pause, or about an exercise that hurt. Without an answer it goes on.
- A clear "it was hard" counts as that, also when the general reading takes it for a possible pain, because this question asks about pain separately. Reported pain and serious symptoms always come first.
- "Good", "hard" and "tired" get a fixed reply in all 11 languages. "Hard" also makes the app go slower. Pain in the answer halts everything, as always.
- It avoids repeating itself: "say start" is spoken twice and then only after 15 seconds of silence. A pause always says how to go on. Later sets are announced in a few words, praise has three wordings, and after a pause it goes on instead of explaining everything again. Pain, 112 and the sheet's warning are always said in full.

## Conversation (off unless `CHAT=on`)

With `CHAT=on`, people can ask the voice anything in English or Hindi: "why am I doing this one?", then "and which muscle does it work?". It knows the current exercise, the count, the last few things said, and the name, feeling and wish the user gave. If the wish is recognised as being about their health, it is left out.

1. Pain and stop words act first, on partial transcripts, with no model.
2. Prism reads every other sentence. Pain, stop and commands act as before. It also judges whether the app was being spoken to, and whether only a physio can answer.
3. Questions about health go to the physio, and so does "can I do this?": the app says so in its own words, and the report says that a question was asked. Anything that has nothing to do with the exercises gets "I can only help with your exercises". The conversation model is not asked in either case.
4. Only then does `sarvam-105b-conversations` write a reply of one or two sentences, about the exercise and the session. If Prism cannot be reached, nobody has checked the sentence for pain, so there is no reply.
5. Prism reads that reply before it is spoken. It is there to stop health advice, a permission, or saying that something is safe for them. The screen says that a computer answered.
6. `reply.ts` refuses a reply with a number that is not on the sheet, a word that would halt the session by echo, or the wrong language. After two refusals the app uses its own sentences.

The model never changes the session. It cannot speak during the pain question or after a pain stop. **Code cannot check whether advice is right, and no physio has read the replies yet.** The project owner has decided to try it on the live site (29 Dec 2026). `CHAT=off` turns it off again without a new version. See `docs/EVALUATION.md`, and give a physio the output of `npm run converse`.

## Camera (optional, off by default)

The phone's camera follows the body all through a session. It counts repetitions, shows one short word the moment something needs attention, and says it gently ("Gently. Try taking a little more time."). MediaPipe Pose Landmarker Lite (`@mediapipe/tasks-vision`, Apache-2.0) finds body points on the phone. Plain rules in `form.ts` do the rest, and no AI model writes the advice.

- All 50 exercises are guided by voice and a 3D figure. For 15 of them, the camera can also count your repetitions. For the others the figure is shown large, the voice guides, and the picture is only there to look at. The list marks the ones it can count. The reasons: a shoulder blade squeeze, a quad set and a cat camel hardly show from any side, a pelvic tilt is too small to count reliably, a heel raise, a calf raise, an ankle pump and a neck rotation are measured on a foot or a head, which drifts so much in the picture that somebody sitting still was counted, and the 27 newest have not been tested with the camera. Those last four, lunges and push-ups are followed only with `/app?debug=1`.
- On a real sheet it teaches and judges only after the user says that our figure is what their physio showed them.
- Knee to chest follows the hands, because they hide the knee: it cannot tell if the knee comes along.
- Most movements are done side-on. Hip abduction faces the camera. It asks the user to turn or move if it cannot see enough.
- Body points shake, so `smooth.ts` smooths them first (a One Euro filter, after dropping single wild pictures). Whether a repetition was too fast is judged from its whole length, when it is over. These settings are provisional: they were set on our figures with made-up shaking.
- A problem has to last about a third of a second. The voice then says two or three words while they move ("Heels down"), all from one list in `cues.ts` that the screen uses too. `coach.ts` decides what to say: the short cue, then other words, then a smaller or slower movement, then a rest, and after that nothing more about it in this set. It waits at least 4.5 seconds between cues, speaks about one thing at a time, and says so when it is better. What was never put right is said once, as a whole sentence, in the rest before the next set of the same exercise. The screen always shows it.
- `turn.ts` estimates from the points in depth how far somebody is turned. It is only used to ask them to turn, never to judge or to count.
- The points are found in a worker (`pose.worker.ts`), one picture at a time and always the newest, so the voice and the buttons never wait. If the worker cannot start or stops, the page does it as before. It times the graphics chip and the processor on the phone and remembers the faster one.
- MediaPipe tries to send how often and how fast it runs to Google. The page's Content-Security-Policy, `stayHome` in `pose.ts` and a header for the worker each block that. Pictures and points never leave the phone.
- It never speaks during a pause, the pain question or after a pain stop. It never makes a hold longer.
- **While the camera is on, only movement counts.** Time alone never counts a repetition. If nobody moves the app says there is no hurry, once for each exercise, and an exercise with a hold is paused after a minute. The seconds of a hold start when the user has reached the position. If they leave it for more than half a second the time stands still, and carries on when they are back. This is said once for each hold, and shown every time. After about 4 seconds away that hold is over. It uses up one repetition, and the report tells full and shorter holds apart. Out of the picture the time runs on, the app says so, and it waits before the next one.
- A movement too small to count is answered with "Nearly" on the screen, and with a soft sound for exercises on the floor. The voice waits for two within 20 seconds, then says that smaller is fine, then offers a rest, each once in a set and never after the coach has offered one. It never counts them.
- It says each number, and something kind halfway, with three to go and at the last one. When all are counted the set ends by itself. "Done" still works at any time.
- Without the camera, or for an exercise it cannot follow, a set with holds runs on the clock, and the app says first: "I cannot see you, so please follow my count." If the camera is on but cannot check the exercise, it says: "For this one, watch the figure and follow my count."
- Before the first exercise, and again when the next one needs another place, it shows where to put the phone (`Place.tsx`) and goes on by itself once it can see enough.
- **The limits are the team's guesses.** They were set on our own 3D figures (`test/fixtures/figure-moves.json`). No physio has reviewed them, and they have not been tested on real phones or enough real people.
- `/app?debug=1` shows the measured number and can save body points, never pictures, for tuning. They are saved before smoothing, so `replay` in `record.ts` can play the last two minutes through a later version of the rules.
- **Only with `/app?debug=1`, until a physio approves them:** a comfortable range learned from two slow repetitions made before pressing Start (`range.ts`), and proposed checks for sit to stand and bridge (`checks.ts`, for review in `docs/PROPOSED-CHECKS.md`). On our figures the learned range counted more small repetitions and also a few false ones.
- To record real people and score the rules on them, see `docs/RECORDINGS.md` and `npm run recordings`.

## Teaching the movement

Before the first repetition the app says in a sentence or two how to move and what to watch, while the figure shows it. "Repeat" gives all three points, with how to begin. The sentences are in `teach.ts` and follow the guides in `docs/MOVEMENTS.md`. They hold no amounts: those come only from the sheet. The sheet's own warning is still read last, and "start" skips the teaching but never the warning. No physio has reviewed these sentences.

</details>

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

## What we measured

Everything here was measured by the team from 26 to 29 December. **None of it is a test with patients.** Methods, misses and older runs are in [`docs/EVALUATION.md`](docs/EVALUATION.md).

| Question | Result | How |
| --- | --- | --- |
| Does it find every exercise? | 9 of 9 readings, with the warning kept | Three pages written by hand by the team, photographed on a phone |
| Are the numbers right? | One slip: an untidy "12" was read as 10 | Same pages |
| How long does a reading take? | Median 18 s, slowest 38 s | 18 readings |
| Does pain halt it? | 21 of 22 | Computer voice, 26 and 27 Dec, before later fixes |
| Does a serious symptom halt it? | 16 of 16, but 2 were taken for ordinary pain | Same test. Both phrases were then added |
| Does "stop" halt it? | 12 of 20 | Same test. The missed phrases were then added |
| How fast does it halt? | Median 0.7 s after the phrase ends | Same test |
| Does it understand new sentences? | 342 of 396 (86%) | Typed text, 11 languages. Weakest on talk meant for somebody else, 14 of 33 |
| Do the automated checks pass? | 2,843 tests, no key or network needed | `npm test`, 29 Dec |

## Limits

- **It is not a medical device.** No physio has formally reviewed our movement guides, camera limits or spoken cues. A physiotherapist told us on a call on 29 December 2026 that it looks good overall, and guided us to add more guardrails. Since that call, questions about health are sent to the physio instead of being answered, and a second check reads every reply before it is spoken, and is there to stop medical advice or a promise that something is safe. This was informal advice, not a clinical approval.
- The calendar does not know which days of the week are rest days. It says so when the sheet asks for fewer than seven.
- It has not been tested with patients or with a real patient's sheet.
- Native speakers tried the app in all 11 languages. The language numbers in our results come from typed text and a computer voice.
- All 50 exercises are guided by voice and a 3D figure. For 15 of them, the camera can also count your repetitions. It cannot tell whether a movement is right for you.
- Sheets are sent to Sarvam for reading, and Sarvam may keep them under its own policy. Use the sample if you do not want to upload a real one.

## Privacy

There are no request logs. An account is optional: with one, your name, phone number, checked exercises (with the words from your sheet), language and figure choices, and the past sessions kept on your phone are stored in a Supabase database, and you can delete them all from the account page. Photos, recordings, camera pictures and notes are never stored. On a shared phone, nothing goes into an account until the person logging in says it is theirs, and the server refuses a save or delete meant for another account. Without the two Supabase settings in `.env`, the app runs with no accounts and no database. To set it up, run `db/setup.sql` in the Supabase SQL editor and turn off "Confirm email", because the phone number is used only as a login name and is not verified. Camera pictures are read on the phone and never sent or saved. MediaPipe would send usage metrics to Google, so `index.html` has a rule that blocks connections to other websites. A plan you check and start is kept in this browser until you remove it, with your language and figure, so you can start again with one tap. That includes the words read from your sheet, but never the photo, sound, video or note. Samples are not kept. The session itself lives in the browser tab, so a reload can carry on from the same place, and it is gone when the tab is closed, unless you turn on the short history or choose for how many days to exercise. That page says so, a "no" is never undone, and "Terms and privacy" has a button that deletes it. It holds the date, the exercises and how each one ended, for the last 120 sessions at most. The server holds a finished reading in memory until the browser collects it, for 15 minutes at most. Sheets are sent to Sarvam for reading, and audio for speech recognition. The words heard are sent to Prism, to work out what was meant, with the names of the exercises on the list and which are done, so that "the one I skipped" can be found. With `CHAT=on`, a conversation also sends the exercise from the sheet, the progress so far, the last six things said, and the name, goal and feeling the user may have typed. Those three are kept only in memory, never stored, and are gone after a reload. Sarvam may retain uploaded documents and results under its data policy. Its docs disagree on how long and describe no way to delete them sooner, so we quote no period. The app says this before anyone uploads.

## Sample sheets

All are made up. Never add a real patient's sheet. `sheet-1` to `sheet-3` and `sheet-a` to `sheet-c` each have an answer key. `sheet-1-knee` is the built-in demo. Sheets A and C put frequency and warnings at the bottom for the whole sheet, and B has crossed-out words and a "reps?" that must be highlighted. Sheet 3 has a hold with its 5 crossed out ("5 ?? sec"), which must be highlighted too. `test/samples.test.ts` checks each key against the sheet's wording.

## The people on screen

The man, the woman and the older man on the welcome page are our own. The bodies start from [MakeHuman](http://www.makehumancommunity.org)'s free parts (CC0, listed in `public/LICENSE-PEOPLE.md`). The hair, sportswear, skin colours and muscle detail of the man and the woman are ours. Our code moves them. `docs/MOVEMENTS.md` lists the guide behind each movement.

The state outlines on the welcome page's map come from [DataMeet](https://github.com/datameet/maps) (CC BY 4.0, see `public/landing/india/SOURCE.md`).

## Deploy

One Docker service. It needs WebSockets, HTTPS and `SARVAM_API_KEY`. The daily limits in `.env.example` are counted per process, so run a single instance.

## Team Sisyphus

[Shambhu](https://github.com/paradoxicsys) · [Arnav](https://github.com/arnav-yadav) · [Ratnesh](https://github.com/RatneshVaibhav)
