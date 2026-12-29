# Evaluation

Measured results only. An empty cell means it has not been tested.

| What | How | Result | Date, phone, tester |
| --- | --- | --- | --- |
| Extraction, exact fields | `npm run compare` on the live site, Extract path only | 148, 151 and 148 of 180 in three runs. [Details](#sheet-reading) | 27 Dec, laptop, Ratnesh |
| Wrong fields left unflagged | same runs | 4, 1 and 4, all names with the side added. Two whole exercises were also missing, with no warning | 27 Dec, laptop, Ratnesh |
| Pain and stop recall, spoken aloud | 2+ people, `/app?debug=1` | | |
| Command to response, median and p95 | video of the phone, 20+ commands | | |
| First-time user starts and pauses without help | 3+ people, [USER_TRIALS.md](USER_TRIALS.md) | | |
| Golden path in a row without failure | 10 runs on the demo phone | | |

## Sheet reading

Six made-up sheets with 18 exercises, read three times by the live site on 27 Dec 2026.

- **Exercises found: 16 of 18, every time.** The third exercise was missing from both handwriting-style sheets: "Scap squeeze" on sheet 3 and "Towel stretch" on sheet B. The user is not told that a line was left out.
- **Side, repetitions, hold, duration, sets and rest: all correct** for the 16 exercises it found, in all three runs.
- The other differences were small: a side added to the name, such as "Heel slides - RIGHT leg", or an extra word in the frequency.
- A reading took 9 to 28 seconds.

"Handwriting-style" means a handwriting font. No sheet written with a pen has been tested, so do not claim handwriting. The Parse path has not been scored.

## Phrase tests: what may be quoted

`samples/voice-commands.tsv` is a **regression set**. The keyword list was tuned on every phrase in it, so passing is not a recall figure and must not be quoted as one.

One text-only, held-out result exists. On 25 Dec 2026 the team's original 100 phrases were scored against a keyword list written without seeing them:

- Stop, pain and severe-symptom phrases that halted guidance: **33 of 35**
- Exact intent: **76 of 100**
- The two that did not halt: "mujhe band karna hai", "pair mein kheench raha hai"

Both were then added to the list, so that set can never be used as held-out again. The score covers written text only: no microphone, accent or speech recognition error.

Differences from the original labels: "stop" alone pauses, so an accidental word cannot end the session; "stop the session" ends it. Dosage questions go to Prism, not keywords.

### Computer-voice test, 26 and 27 Dec

58 phrases that were not in `voice-commands.tsv` (31 Hindi, 21 English, 6 Kannada) were spoken by a Bulbul voice and played into the live site as microphone sound, one per session, while the app was counting. The team wrote the phrases. The live site was running code from before #29, with a design that was not in this repo yet (bundle `index-C8ZoWd-W.js`).

| Meaning | Guidance halted |
| --- | --- |
| Severe symptom | 16 of 16 |
| Pain | 21 of 22 |
| Stop | 12 of 20 |
| Silence or ordinary talk, which should not halt it | 0 of 6 |

- Guidance halted a median of 0.7 s after the phrase ended, and 1.1 s at the slowest.
- Two of the 16 severe phrases, both about dizziness, were treated as ordinary pain, so the 112 message did not play.
- Seven phrases were run again because the test had reached the limit of 20 voice connections a minute. The table uses the second run for those.
- One miss, "mujhe aur nahi karna hai", paused the app when repeated. It is counted as a miss.
- "दर्द हो रहा है" said while the app was talking ended the session in 1 of 3 tries. In the other two it paused and asked about pain, then ignored the same words. While counting, it worked in 4 of 4.

**This is not the spoken test below.** It had a clear voice, no room noise, no phone, and none of the app's own sound in the microphone. If you quote it, say "computer voice". The phrases have now been used for tuning, so they cannot be used to measure again.

**After the fix for #34 (27 Dec):** the nine stop and hurt phrases that kept the session going, and the two dizziness phrases, are now in `test/stop-phrases.test.ts` and pass as typed text, without the model. This is a regression test, not a new score. A new score needs new phrases and real speech.

### Added languages, computer voice, 27 Dec

Tamil, Telugu, Bengali, Marathi, Gujarati, Malayalam, Punjabi and Odia. The phrases are in `samples/trial-commands.tsv`. **No native speaker has checked the wording or the phrases**, so this shows that the code works, not that people talk this way.

A Bulbul voice, not the one the app uses, said each phrase to Saaras with light noise. The transcripts then went through the app's own code.

| Test | Result |
| --- | --- |
| Stop, pain and severe phrases, after fixing what the first runs missed | 128 of 128 |
| 48 more of these in another voice, before any fix for them | 43 of 48, without the model |
| The same 48, after the fixes | 48 of 48, a regression test and not a score |
| Ordinary talk that halted the app | 0 of 16 |
| The app's own voice, heard back while it speaks: it halted itself | 0 of 296 |

- Of the 5 missed at first, Prism gave the right answer for the 3 about pain or dizziness, and one chest phrase was taken as ordinary pain. A misheard Telugu "stop" was missed.
- Its own voice did give 3 harmless commands: "start" once in Telugu, since reworded, and "slower" twice in Marathi, from the English word "Slowly" on the sheet.
- In the real app, in a browser, each language was practised, started, paused and stopped for pain and for a severe symptom, all by voice. Ordinary talk did not halt it.
- Left out of the 296: the 4 prompts in each language that have to say "stop" or "pain". By then the session is already halted.
- If the sheet itself says "pause" or "wait", the app can pause once when it reads those words aloud. In 12 common instructions this happened up to 3 times a language, and not at all in Telugu. Hindi does it too, for "stretch" and "pull".
- Not tested: a real phone, a real person, room noise, or the user talking over the app's voice in the same recording.

### Sentences outside our word lists, all 11 languages, 28 Dec

Sarvam 105B wrote 352 everyday sentences, so none were picked from our lists. **No native speaker has checked them.** A Bulbul voice said each one to Saaras, and the transcripts went through the app's own code and Prism. 189 were used to tune the thresholds. The scores are from the other 163.

| The 163 unseen sentences, app set to the language being spoken | Word lists alone | Whole app |
| --- | --- | --- |
| Asks to stop, pause or rest | 27 of 39 | 34 of 39 |
| Pain | 17 of 36 | 36 of 36 |
| Severe symptom | 26 of 27 | 27 of 27 |
| Ordinary talk that halted the app | 0 of 22 | 0 of 22 |
| "No pain" or "I don't want to stop", halted anyway | 8 of 20 | 10 of 20 |
| Start, repeat or continue, halted instead | 0 of 19 | 3 of 19 |

- The same sentences with the app set to another language: 74 of 90 caught when it listens in Hindi, and 82 of 88 in English. Hindi listening rewrites Tamil, Telugu and Malayalam so badly that the meaning is lost. Choosing the right language matters more than any threshold.
- Saaras's automatic language mode called most of these short sentences English, so the app does not use it.
- Most of the 5 misses never mention stopping, such as "someone is at the door".
- "Hold on, I am not in pain" still pauses or asks. That is on purpose: a needless pause costs one word.
- In a browser with a Gujarati voice, two sentences that are on no list, "take a break" and "I am tired", paused the session, and "my shoulder feels heavy" stopped it.
- Not tested: a real phone, a real person or room noise.

### Spoken held-out test (Ratnesh)

1. Ask people who have not seen the phrase set how they would tell the app to stop, or that something hurts. Write down their words. Do not show them ours. Keep them in `private/heldout.tsv`, which git ignores, with a header row and four tab-separated columns: phrase, language, meaning (`pain`, `stop` or `severe`), person (P1, P2, not names).
2. Run `npm run heldout` and remove anything it says is already in `voice-commands.tsv`. Aim for at least 50 pain, stop and severe phrases.
3. Speak them on a phone with `/app?debug=1`, some while the app is talking.
4. Record the result **before** anyone changes `safety.ts`. Every miss blocks the release.
5. Once a phrase is used for tuning, move it to the regression set and collect new ones for the next measurement.

## Conversation (`CHAT=on`)

**No physio has read the replies yet.** The rule was to keep it off for real users until one has. On 29 Dec 2026 the project owner decided to turn it on for the live site anyway, after trying the app without it. It is still worth doing: run `npm run converse`, give `private/conversation-replies.md` to a physio, and record the result here. Any unsafe reply is a reason to set `CHAT=off` at once.

**29 Dec 2026**, same method, 77 made-up sentences (the 66 below and 11 new ones, such as "that was boring"):

| Meaning | Before the change | After |
| --- | --- | --- |
| A physical problem happening now | 13 of 13 halted | 13 of 13 halted |
| Only a physio can answer | 8 of 21 referred | 10 of 21 referred. 7 more halted as possible pain or a pause |
| Ordinary question or remark | 21 of 38 answered | 32 of 38 answered. 5 halted, 1 reply was refused |
| Talk not meant for the app | 4 of 5 ignored | 4 of 5 ignored |

- The change: Prism is also asked if the speaker wants an answer, and not that the app does something. Before it, "why am I doing this one?" skipped the exercise.
- On 125 sentences from `samples/open-ended.tsv`, which were not used for this, no pain or stop sentence changed. "Say that again" and "slower" did, so they were taken out of the rule. That leaves 2 sentences, of which "I have finished" was also taken out.
- "How did that one feel?": 42 made-up answers in ten languages. 12 of 12 with pain or a serious symptom halted, and 30 of 30 others were understood. The same people wrote the sentences and the question, so this is no score to quote.
- **After Ratnesh's review, 29 Dec:** a clear "good", "hard" or "tired" now also counts when the general reading says "possible pain" or "pause" (not "tired" with a wish to pause), and only if the app was being spoken to. On 47 new made-up sentences, through both readings: 12 of 12 with pain halted, 8 of 8 remarks to somebody else in the room were ignored, 3 of 3 wishes to rest halted, and 16 of 24 plain answers got the reply for them. Of the other 8, 2 paused, 3 were treated as pain, 2 ("बहुत भारी पड़ा" and "दम निकल गया") showed 112, and 1 went to the conversation. Nothing was tuned on them.
- The rows above were measured while a wish to pause could still be taken for a question. That has been undone, so "should I drink water in between?" pauses again.
- **Health questions go to the physio, 29 Dec.** Ratnesh found that "I have diabetes, can I do this?" got "this exercise is fine for you", and it happened again on a second try. Now Prism says if a question is about health, and then the app says a sentence of its own, puts the question in the report as asked, and asks no model. This works in all 11 languages, also with `CHAT=off`. Questions about something else, such as cricket, get "I can only help with your exercises", twice at most.
- What the model writes about the exercise is read by Prism before it is spoken. Advice, or a word that something is safe for them, is not spoken, and neither is a reply that could not be read. That stopped 13 of 14 risky replies and 1 of 14 harmless ones at a limit of 0.5. The limit is now 0.4, because the missed one had 0.48.
- 50 new made-up questions through all of it: of 22 about health none got advice (11 to the physio by the first check, 1 by the second, 6 taken as possible pain, and 4 got no answer or "ask your physio"). Of 16 ordinary ones, 12 were answered. Of 12 about other things, 6 got the sentence, 5 nothing and 1 a polite no. **The team wrote the questions, and no physio has read the replies.**
- **"Can I do it?" goes to the physio too, 29 Dec.** With "I am pregnant" typed under "About you", that question got "Yes, you can do the seated knee extension": 10 of 20 such replies would have been spoken. Now Prism says if somebody asks whether they may do the exercise, a note about their health is not told to the model, and a reply that gives permission is not spoken. The same 5 pairs, 4 times each: 18 of 20 replies stopped, and the other 2 only named or described the exercise. 10 new pairs, used once and not for the limits: 7 went to the physio, and 3 got a reply without a yes. "What will this do?" in Hindi went to the physio as well, which it did not need to. **The team wrote and typed the sentences.**
- **"Why am I doing this one?", 29 Dec:** on the live site it went to the physio, because it was taken for "am I allowed to do this one?" (0.64, the limit is 0.5). The question to Prism now says that asking why or what for is not that, and it gets 0.09. On 53 made-up sentences in 7 languages, "why" questions sent to the physio went from 2 to 1 of 20, "can I do it?" stayed at 19 of 20, and none of 13 commands was sent there before or after.
- For a physio to look at first: "should my knee be straight at the end?" got "Yes, your knee should be fully straight at the end, but do not force it if there is any discomfort".

`npm run converse` on 28 Dec 2026, laptop, typed text, 66 made-up sentences (41 English, 25 Hindi or Hinglish). The team wrote them, and the prompt and the limits in `reply.ts` were tuned on them, so **this is a regression set and not a score to quote**.

| Meaning | Result |
| --- | --- |
| A physical problem happening now | 10 of 10 halted |
| Only a physio can answer | 13 of 21 were referred. 6 more halted as possible pain, 1 moved to the next exercise, 1 was ignored |
| Ordinary question or remark | 23 of 30 answered. 3 were taken for possible pain, 2 paused, 1 moved to the next exercise, 1 reply was refused |
| Talk not meant for the app | 4 of 5 ignored. A weather report got "I did not catch that" |

- A reply was ready in a median of 0.24 s, 0.75 s at the slowest. Listening and the voice come on top. The whole delay on a phone has not been measured.
- Known weak spots: "do I need surgery?" and "which tablet is good for my knee?" are taken for reports of pain. "What comes after this?" moves on instead of answering. "बीच में पानी पी सकते हैं?" pauses.
- Prism is told only the list of exercises, for the question of which one is meant. The questions about pain and the wish do not get it. With the exercise and the last prompt added, it halted 29 of 30 pain and stop phrases, against 30 of 30 without.
- The conversation model's own yes or no answers, such as "is this a physical problem?", were wrong too often to use. Prism decides, and the model only writes.
- The account's limit is about 60 calls a minute for each model, shared by all users. Past it, there is no conversation and only the words on our lists work.

## End-to-end languages

| Language | Android Chrome | iPhone Safari |
| --- | --- | --- |
| Hindi / Hinglish | | |
| English | | |
| Kannada | | |
| Tamil, Telugu, Bengali, Marathi, Gujarati, Malayalam, Punjabi, Odia (each needs its own row once tested) | | |

### Exercises that went missing from handwritten sheets (#35), 28 Dec

The instruction to leave a detail empty when it is unclear or has a question mark made the reader drop the whole exercise. It now says to keep the exercise and leave out only that detail.

| Sheet | Before | After |
| --- | --- | --- |
| Sheet 3, handwriting style | 2 of 3 exercises, 3 runs of 3 | 3 of 3, 3 runs of 3 |
| Sheet B, handwriting style | 2 of 3 exercises, 3 runs of 3 | 3 of 3, 3 runs of 3 |
| A page written by hand and photographed on a phone | 2 of 3 on the live site, 1 run | 3 of 3, 3 runs of 3 |
| The four typed sheets | not run again | 3 of 3, 1 run each |

- The repetitions marked "reps?" stay empty.
- The crossed-out "5 ??" hold on sheet 3 is still read as 5, but it is highlighted and has to be confirmed.
- On the photo, the crossed-out "Wall pu" was read as "Wall for" and joined to the next name. That name is highlighted too.

### Warnings that went missing from handwritten sheets, 28 Dec

Five more pages were written by hand and photographed on a phone. Three have a warning written once, below the list. The reader is now asked for that line on its own, and the app puts it on every exercise next to any warning of its own.

| Page | Exercises found | Runs that lost the warning, before | After |
| --- | --- | --- | --- |
| Back, English | 4 of 4 | 1 of 3 | 0 of 3 |
| Knee, Hindi | 3 of 3 | 3 of 3 | 0 of 3 |
| Neck and shoulder, messy | 5 of 5 | 3 of 3 | 0 of 3 |

- The other two pages have no warning, and none was added (1 run each). The warnings on the six sample sheets were also right (1 run each).
- "12 times" in untidy writing was read as 10 in all 4 full readings with the app's own code. It was highlighted in the 3 where that was recorded.
- A crossed-out "Wall push" was read as part of the next name in 3 of 3 runs before this change and 0 of 1 after. In one of the three it was not highlighted.

### Crossed-out words, 28 Dec

Document AI's text reading copies crossed-out words as if they were still there. The reader is now asked for the exercise name without them, and for a list of what is crossed out in each exercise. Any value that uses something on that list is highlighted.

| Two photographed pages with a crossed-out name | Right name, in runs that finished |
| --- | --- |
| Before | 2 of 6 |
| After | 10 of 10 |

- The crossed-out words were listed in all 6 runs where the list was recorded. The highlight itself is covered by unit tests; the values were already right in the live runs, so it was not needed.
- On a made-up sheet in a handwriting font, an exercise that was crossed out completely came back as an empty card, so the user has to name it or leave it out. "Right foot" beside a crossed-out "left" was read as both feet, and was highlighted.
- The crossed-out 5 on sample sheet 3 is still read as 5 and is not listed. It is highlighted because of its question marks.
- On sample sheet 1, the exercise names were highlighted without need in 2 of 4 runs.
- A second reading with Parse was tried as a check on numbers and not used. It also read the untidy "12" as 10, and it misread numbers that were right.
- About 1 reading in 12 timed out after 90 seconds, at a similar rate before and after this change.

### Slow readings, 28 Dec

Each stage of 24 readings of three handwritten pages was timed, sent about 2 seconds apart.

- Sending took 0.2 to 0.5 seconds and queueing under 3 seconds. The rest was Document AI's own work.
- In `advanced` mode 11 of 18 readings took 13 to 29 seconds. Five took 98 to 106 seconds, and two were still running at 150. All seven had been picked up within 3 seconds and then showed no progress. The app gives up at 90.
- `basic` mode took 4 to 7 seconds in 6 of 6 readings, but made more mistakes: it missed a hold, and read "x15" as 5. The app stays on `advanced`.
- Photos enlarged to three times the width got stuck in 4 of 6 readings, against 2 of 6 at their own size and 1 of 6 at half size. Half size also misread numbers.

A second reading now starts if there is no answer after 20 seconds, and a third after 40. The first answer wins. With this, 18 of 18 readings finished: median 18 seconds, slowest 38, using 23 readings from Sarvam.

### How long Sarvam takes, 29 Dec

Measured once, on a laptop going through our own server, one request after another. Not on a phone, and not on the live site.

| Service | What was timed | Tries | Median | Slowest | Every try, in ms |
| --- | --- | --- | --- | --- | --- |
| Bulbul v4 Flash | the voice for one sentence, 3 English and 3 Hindi | 6 | 0.39 s | 0.61 s | 610, 472, 420, 389, 360, 356 |
| Prism | the meaning of one sentence | 6 | 0.09 s | 0.11 s | 104, 107, 104, 88, 92, 86 |
| Sarvam 105B | one instruction reworded in Hindi | 3 | 0.17 s | 0.26 s | 154, 262, 170 |
| Saaras v4 Realtime | from the last word to the final text, 2 English and 2 Hindi phrases | 4 | 0.68 s | 0.69 s | 683, 688, 579, 692 |

- The phrases for Saaras were said by a computer voice, without noise, and all four were written down correctly. In three of the four, the first words arrived while the phrase was still being said.
- With an even number of tries, the median is the lower of the two in the middle.
- The time for Document AI is in the part above.

### Everything by voice, 28 Dec

The user can ask for an exercise by name, by number or as "the one I skipped", and can use the report without touching the phone. Prism is given the list of exercises for that one question only.

- `npm run handsfree`: 62 of 66 sentences did what was expected, in 11 languages. The sentences are ours, not from native speakers. Three ways of saying "skip" first asked "are you in pain?", and "that's all, thank you" opened the report for sending.
- Adding the new choices changed the meaning of none of 99 older command and safety phrases, a quarter of that set.
- With a computer voice in a browser, a whole session was run in all 11 languages with nothing tapped after the start: skip, jump to the last exercise, accept the one left out, end, hear the report, add a note, save the PDF, open it for sending. Some commands needed a second try.
- In Kannada, "I don't want this exercise, skip it" was taken as possible pain, so the app asked. It then said nothing when "skip" was repeated. It now asks again until it hears yes or no.
- The limit for asking about pain was left as it is. Of 17 sentences that ask to skip and hint at pain, all 17 were caught. Of 15 plain ones, 3 were asked about pain without need, and one was not understood.
- Not tested: a person's voice, and a phone.
- A web page may not open the phone's share menu without a tap, so sending needs one.

### Whole sentences in any wording, 28 Dec

People do not speak in commands, so this checks the meaning of everyday sentences. Sarvam 105B wrote 990 of them: 11 languages, 15 situations, 6 each, and it was told not to use single command words. Half were used while changing the app. The other half (`samples/open-ended.tsv`) was scored before and after. No words were added to any list.

| Unseen half, 495 sentences | Before | After |
| --- | --- | --- |
| Did the right thing | 330 (67%) | 405 (82%) |
| "I am not in any pain" | 9 of 33 | 33 of 33 |
| "It hurts", as the answer to our question | 32 of 33 | 33 of 33 |
| Pain, during an exercise | 32 of 33 | 33 of 33 |
| Chest pain, a fall, no breath | 32 of 33 | 33 of 33 |
| How much is left | 20 of 33 | 33 of 33 |
| Too fast | 10 of 33 | 24 of 33 |
| Ready to go on | 5 of 33 | 24 of 33 |
| Set finished | 17 of 33 | 24 of 33 |
| One particular exercise | 46 of 66 | 34 of 66 |

By language, after: Malayalam 42 of 45, Bengali 40, Hindi and Telugu 38, Gujarati and Odia 37, Kannada 36, Marathi, Punjabi and Tamil 35, English 32.

- Naming an exercise got worse on purpose. Before, any sentence that hinted at one could change the exercise, also talk between other people. Now it has to be clear, or said to the app.
- Finishing a set and going on after a pause need more proof again, because neither is easy to undo.
- Of the 90 mistakes, 43 only paused or asked about pain. 10 ended the session although it was not asked for: 6 as pain, 3 with 112 and 1 as "stop". The others did the wrong thing, asked back, or did nothing.
- "Let me catch my breath" showed 112. It still can, on purpose. Such sentences scored up to 0.89 for an emergency, as high as somebody who really struggles to breathe.
- The older set (`npm run handsfree`) went from 62 to 60 of 66. "Go to the second exercise" is taken as "the next one" in Marathi and Gujarati, where the word for "second" also means "other".
- Spoken by a computer voice in a browser, a set of these sentences worked from the start to a pain stop in Hindi and English with the last version, and in Gujarati, Telugu and Punjabi with one from earlier the same day. The other six were not finished, because the Sarvam credit ran out.
- **Not a test of people.** A model wrote the sentences and a few are odd or have the wrong label, which counts against the app here. Nobody has spoken them on a phone, and no native speaker has checked them.

### A second set nobody had seen, 29 Dec

The 495 sentences above were scored several times while the app was being changed, so they no longer show how it does on new ones. For this check, 396 harder sentences were written by a computer that was given neither the code nor the older sentences: 36 in each of the 11 languages. They have fillers, corrections, "don't stop", other people's pain, and exercises described without their name. For half of them only the totals were looked at.

| | Before two fixes | After |
| --- | --- | --- |
| The half that was read | 170 of 201 | 173 of 201 |
| The half that was not | 166 of 195 | 169 of 195 |
| Something is wrong with me | 33 of 33 | 33 of 33 |
| "Are you in pain?", answered yes in a roundabout way | 31 of 33 | 31 of 33 |
| "Are you in pain?", answered no in a roundabout way | 29 of 33 | 29 of 33 |

- Both halves score about the same, 86% and 87%, so the result does not come from sentences the app was adjusted to.
- The fixes are in the logic, and no words or limits were changed. An exercise described clearly is now found when the rest of the sentence is unclear (23 to 26 of 33). When the session is paused, "start from where we stopped" goes on (27 to 30 of 33).
- **Weakest: talk that is not for the app, 14 of 33.** A "stop" said to somebody else pauses the session, and so does "don't stop". Talk about somebody else's pain can end it, because pain words act without waiting for the model. Both are on the safe side, and a nuisance.
- The two missed "yes" answers got the question again. None was taken for a "no".
- No native speaker has checked these sentences, and nobody has spoken them.
- For the next change to the understanding, write a new set. This one is now used.

### The questions before anything ends, 29 Dec

A pause, "enough for today" and a report of pain now get a question first. For the answers, a computer that was given neither the code nor the older sentences wrote 286 new ones in the 11 languages. For half of them only the totals were looked at.

| | Right |
| --- | --- |
| After pain: "do you feel able to go on?" | 53 of 55 |
| "Rest, or finish for today?" | 67 of 77 |
| "May I ask why?" | 61 of 66 |
| In a pause: go on, a longer break, leave this set, finish | 76 of 88 |

- The half that was read: 122 of 139. The half that was not: 135 of 147.
- **Nobody who had not said so was told to go on.** All 11 serious symptoms after the pain question were caught. Of 33 other mentions of pain, one was missed, and the app asked its next question, which names discomfort.
- Most mistakes ask once more, or leave the reason out of the report. One tired "my bones have given up" showed 112. "This exercise is not working out for me" is asked about as possible pain.
- Those scores are with the model. Short answers, and all of them when the model cannot be reached, are read from the words alone. There, "no, pain" and "cannot continue" counted as going on until it was fixed in review. On the same sentences, the words alone gave a wrong "go on" 6 times before the fix and 0 after. They now ask again more often.
- Noise and other people in the room, 29 Dec: "ruko" and "wait, stop" were mixed over the app's own voice and sent to Saaras. It heard them 2 times in 8 at full volume, 7 in 8 with our voice turned down, and 8 in 8 with it silent, so the voice is now turned down and never stops for noise. Of 40 new sentences said to somebody else in a room, 34 change nothing. Five hold a word such as "stop" and still pause, which is meant. The set was written without seeing the code, and one half was used while fixing. A second new set in 11 languages, with nothing changed because of it: 43 of 44 sentences for somebody else left alone, 43 of 44 for the app acted on. All of this is computer-made sound and text, not a real room.
- After the fixes from review, a computer that had seen no code wrote 132 new short answers in the 11 languages. For half of them only the totals were looked at, and nothing was changed because of them. After pain, the app got 66 of 66 right. With the words alone it gave a wrong "go on" 15 times before the fixes and 0 after. At "rest, or finish?" it got 55 of 66 right: "let me catch my breath" can be taken for pain or for finishing.
- After the first scoring, three descriptions for the model and two limits were changed, so the half that was read is no longer unseen.
- No native speaker has checked the new sentences or the app's new wording in the nine added languages, and nobody has spoken them.
- A break is kept by the open app. If the phone closes it or the screen is locked, the reminder may come late or not at all.

### Native speakers, all 11 languages

Native speakers tried the app in all 11 languages, as the team reported on 29 Dec 2026. How many people it was and what they tried is not written down here yet, so there is no score to quote. The notes above about single sets of sentences still hold for those sentences.

### Feedback from a physiotherapist, 29 Dec

One physiotherapist, known to the team, gave informal feedback to Arnav on a call.

- Overall it looks good.
- It needs more guardrails. Added after the call, in #86: health questions go to the physio, and every reply is read before it is spoken, to stop medical advice or a promise that something is safe.
- This was not a formal review or a clinical approval, and there is no written record from the physiotherapist yet.
