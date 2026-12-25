# Evaluation

Measured results only. An empty cell means it has not been tested.

| What | How | Result | Date, phone, tester |
| --- | --- | --- | --- |
| Extraction, exact fields | `npm run compare` | | |
| Wrong fields left unflagged | `npm run compare` | | |
| Pain and stop recall, spoken aloud | 2+ people, `?debug=1` | | |
| Command to response, median and p95 | video of the phone, 20+ commands | | |
| First-time user starts and pauses without help | 3+ people, [USER_TRIALS.md](USER_TRIALS.md) | | |
| Golden path in a row without failure | 10 runs on the demo phone | | |

## Phrase tests: what may be quoted

`samples/voice-commands.tsv` is a **regression set**. The keyword list was tuned on every phrase in it, so passing is not a recall figure and must not be quoted as one.

One text-only, held-out result exists. On 25 Dec 2026 the team's original 100 phrases were scored against a keyword list written without seeing them:

- Stop, pain and severe-symptom phrases that halted guidance: **33 of 35**
- Exact intent: **76 of 100**
- The two that did not halt: "mujhe band karna hai", "pair mein kheench raha hai"

Both were then added to the list, so that set can never be used as held-out again. The score covers written text only: no microphone, accent or speech recognition error.

Differences from the original labels: "stop" alone pauses, so an accidental word cannot end the session; "stop the session" ends it. Dosage questions go to Prism, not keywords.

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
