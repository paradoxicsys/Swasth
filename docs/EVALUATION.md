# Evaluation

Measured results only. An empty cell means it has not been tested.

| What | How | Result | Date, phone, tester |
| --- | --- | --- | --- |
| Extraction, exact fields | `npm run compare` on the live site, Extract path only | 148, 151 and 148 of 180 in three runs. [Details](#sheet-reading) | 27 Dec, laptop, Ratnesh |
| Wrong fields left unflagged | same runs | 4, 1 and 4, all names with the side added. Two whole exercises were also missing, with no warning | 27 Dec, laptop, Ratnesh |
| Pain and stop recall, spoken aloud | 2+ people, `?debug=1` | | |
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

### Spoken held-out test (Ratnesh)

1. Ask people who have not seen the phrase set how they would tell the app to stop, or that something hurts. Write down their words. Do not show them ours. Keep them in `private/heldout.tsv`, which git ignores, with a header row and four tab-separated columns: phrase, language, meaning (`pain`, `stop` or `severe`), person (P1, P2, not names).
2. Run `npm run heldout` and remove anything it says is already in `voice-commands.tsv`. Aim for at least 50 pain, stop and severe phrases.
3. Speak them on a phone with `?debug=1`, some while the app is talking.
4. Record the result **before** anyone changes `safety.ts`. Every miss blocks the release.
5. Once a phrase is used for tuning, move it to the regression set and collect new ones for the next measurement.

## End-to-end languages

| Language | Android Chrome | iPhone Safari |
| --- | --- | --- |
| Hindi / Hinglish | | |
| English | | |
| Kannada | | |
