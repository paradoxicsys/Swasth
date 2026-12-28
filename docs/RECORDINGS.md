# Recording real people

The camera's rules were set on drawn figures. Recordings of real people show what they get wrong. You need no technical knowledge until the last step. Allow 20 minutes for each person.

## Ask first
Say this, and go on only after a clear yes:

> We want to test how well a phone counts exercises. The phone looks at you with its camera and saves only dots: where your shoulders, hips, knees and so on are, many times a second. It saves no video, no photo and no sound. The dots do show how you move. You can stop at any time, and we delete your recordings if you ask.

- Only adults who are well. Nobody who is injured, in pain, recently operated on or told not to exercise.
- **Stop at once at any pain, dizziness or breathlessness**, or if they want to stop. Do not finish the recording.
- Write P1, P2 and so on, never a name. Keep the list of who is who somewhere else.

**What is in a file:** 33 dots for each picture (a few are the nose, eyes, ears and mouth, but there is no picture of a face), how sure the phone was of each, the time since the page was opened, the exercise, the side, and whether a set or a hold was going on. No name and no date. It stays on the phone until you save and move it.

## Set up
1. Open the app's address with `/app?debug=1` at the end. Do not log in.
2. Choose **Add my exercises**, then **Pick my exercises**, and pick **one**. Good ones to start with: sit to stand, squats, seated knee extension, bridge, standing hip abduction, forward arm raise.
3. Type 30 repetitions and 1 set, so that the app does not end the set by itself. They will do far fewer. Add a hold of 5 seconds only when you record holds.
4. Choose **Yes, use camera**, then **Start without microphone** (or **Start with buttons**). With the microphone on, voices would be sent to a speech service.
5. Stand the phone up, steady, with light from the front, 2 to 3 metres away, so that the whole body fits. They stand or lie **side-on** to it. For hip abduction they **face** it. For exercises on the floor, put it low down.

## Record
1. The person gets into place and rests for 3 seconds. **You** tap Start, so that they do not have to walk back.
2. They do one thing from the list below. You count silently and write it down.
3. Tap **Pause**, then **Save body points (no video)** at the bottom. Save before you end the session, or it is lost.
4. End the session, and start again for the next recording.

The app keeps only the last two minutes or so. Stop after a minute and a half.

| For each person | How |
| --- | --- |
| Sitting still, 1 minute | As people sit: they may breathe, blink and look around |
| Standing still, 1 minute | The same |
| Good repetitions, 8 | At their own speed, for at least two exercises |
| Small ones, 6 | About a third of the way, on purpose |
| Holds kept, 3 | They hold until the app says to come back |
| Holds left early, 3 | They come back after about 2 seconds, on purpose |
| A common mistake, 5 | Only if it is comfortable: too fast, or leaning. Never anything that strains |

For sitting and standing still, choose an exercise that starts in that position: seated knee extension, and squats. Aim for at least 10 people: some under 40, some 40 to 60, some over 60, men and women, in loose and tight clothes. Use at least one cheap Android phone, one newer Android phone and one iPhone.

## Write down the truth
Rename each file at once, for example `P1-squat-good.json`. On a computer, put the files in the folder `private/recordings` of the project, which is never uploaded with the code. In the same folder make a table in any spreadsheet program and save it as `truth.csv`:

| file | reps | small | kept | left | hold | still | mistake | note |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| P1-squat-good.json | 8 | | | | | | | age 60s, cheap Android |
| P1-squat-still.json | | | | | | yes | | |
| P1-squat-small.json | 0 | 6 | | | | | | |
| P1-bridge-holds.json | | | 3 | 0 | 5 | | | |
| P1-bridge-left.json | | | 0 | 3 | 5 | | | |
| P1-squat-fast.json | 5 | | | | | | fast | |

- `reps`: whole ones. `small`: small ones. `kept` and `left`: holds. `hold`: the seconds you typed in the app.
- `mistake`: `fast`, `lean` (squats) or `upright` (leaning in the others). Empty means it was done well.
- If a file has more than one set, add a column `set` and one line for each: 1, 2 and so on.
- Write what you **saw**, not what the app said. If you lost count, leave the file out.

## Score
In the project folder: `npx tsx scripts/score-recording.ts private/recordings`. It prints every recording next to your truth, then totals. At the end it lists what does not fit, such as a file that is missing in the table. For one file: `npx tsx scripts/score-recording.ts private/recordings/P1-squat-good.json reps=8`.

A few people show what goes wrong. They do not prove that it is right for patients.
