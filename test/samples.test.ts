import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { scheduleOnSheet } from '../src/shared/numbers.ts'
import { AMOUNT_FIELDS, type ExerciseValues, type NumberField } from '../src/shared/types.ts'

// Typed from the pictures, not from the answer keys, so a mistake in a key shows up here.
// ~~words~~ are crossed out on the sheet. `numbers` holds the words that give each number, one entry per exercise.
type Sheet = { text: string; numbers: Partial<Record<NumberField, string>>[] }
const SHEETS: Record<string, Sheet> = {
  'sheet-1-knee': {
    text: `1. Seated knee extension - RIGHT leg
      Sit on a chair. Slowly straighten your knee.
      Hold 5 sec. 10 reps x 2 sets. Rest 30 sec between sets.
      2 times a day. Stop if pain increases.
      2. Heel slides - RIGHT leg
      Lie on your back. Slide your heel towards you.
      10 reps x 2 sets. 2 times a day.
      3. Seated heel raises - BOTH legs
      Sit on a chair. Lift your heels, then lower them.
      15 reps x 1 set. Once a day.`,
    numbers: [
      { hold_seconds: 'Hold 5 sec', repetitions: '10 reps', sets: '2 sets', rest_seconds: 'Rest 30 sec' },
      { repetitions: '10 reps', sets: '2 sets' },
      { repetitions: '15 reps', sets: '1 set' },
    ],
  },
  'sheet-2-back-hinglish': {
    text: `1. Pelvic tilt
      Peeth ke bal letiye. Kamar ko zameen ki taraf dabaiye.
      5 second roke. 10 baar. Din mein 2 baar.
      2. Knee to chest - dono taraf
      Ek ghutna seene ki taraf laiye.
      10 second roke. 5 baar.
      3. Cat camel
      Haath aur ghutno par aaiye. Peeth ko upar, phir neeche.
      2 sets.`,
    numbers: [
      { hold_seconds: '5 second roke', repetitions: '10 baar' },
      { hold_seconds: '10 second roke', repetitions: '5 baar' },
      { sets: '2 sets' },
    ],
  },
  'sheet-3-shoulder-handwritten': {
    text: `1) Pendulum (L) - Lean fwd, let arm swing - 1 min - 3x/day
      2) Wall walk (L) - Fingers up the wall - 10 x 2 - not above shoulder ht
      3) Scap squeeze - 10 reps, hold ~~5~~ ?? sec`,
    numbers: [{ duration_seconds: '1 min' }, { repetitions: '10 x', sets: 'x 2' }, { repetitions: '10 reps' }],
  },
  'sheet-a-knee': {
    text: `1. Seated knee extension — right leg
      Straighten the right knee slowly. Hold for 5 seconds.
      10 repetitions × 2 sets. Rest 30 seconds between sets.
      2. Heel slides — right leg
      Slide the right heel towards you and back.
      8 repetitions × 2 sets.
      3. Ankle pumps — both feet
      Move both feet up and down.
      15 repetitions × 1 set.
      Frequency: Twice daily.
      Precaution: Stop the exercise and inform the physiotherapist if pain increases.`,
    numbers: [
      { hold_seconds: 'Hold for 5 seconds', repetitions: '10 repetitions', sets: '2 sets', rest_seconds: 'Rest 30 seconds' },
      { repetitions: '8 repetitions', sets: '2 sets' },
      { repetitions: '15 repetitions', sets: '1 set' },
    ],
  },
  'sheet-b-shoulder-handwritten': {
    text: `1) Pendulum — L arm — 1 min x 2
      2) ~~Wall pu~~ Wall walk — fingers up wall — 5 times, hold 3 sec
      3) Towel stretch — 10 sec hold — reps?
      Do morning/evening
      Stop if sharp pain`,
    numbers: [{ duration_seconds: '1 min', sets: 'x 2' }, { repetitions: '5 times', hold_seconds: 'hold 3 sec' }, { hold_seconds: '10 sec hold' }],
  },
  'sheet-c-back-hinglish': {
    text: `1. Ghutna modna (knee bends) — dono pair
      10 baar, 2 set. Har baar 3 second rokiye.
      2. Seedha pair uthana — left
      6 baar × 2 set.
      3. Pet ki kasrat (abdominal bracing)
      5 second hold, 8 baar.
      Roz subah aur shaam kijiye.
      Dard badhe to exercise band karke physio ko batayein.`,
    numbers: [
      { repetitions: '10 baar', sets: '2 set', hold_seconds: '3 second rokiye' },
      { repetitions: '6 baar', sets: '2 set' },
      { hold_seconds: '5 second hold', repetitions: '8 baar' },
    ],
  },
}

const words = (s: string) => ` ${(s.toLowerCase().match(/[\p{L}\p{M}\p{N}]+|[?×]+/gu) ?? []).join(' ')} `

/** The words each exercise should carry: its own lines, then any lines written for the whole sheet. */
function linesFor(text: string): string[] {
  // A crossed-out word is dropped. The crossed-out 5 on sheet 3 stays, because "5 ??" is the doubt the app has to flag.
  const lines = text.replace('~~Wall pu~~ ', '').replaceAll('~~', '').split('\n').map((l) => l.trim())
  const shared = lines.filter((l) => /^(Frequency:|Precaution:|Do morning|Stop if sharp|Roz subah|Dard badhe)/.test(l))
  const own: string[] = []
  for (const l of lines.filter((x) => !shared.includes(x))) {
    if (/^\d[.)] /.test(l)) own.push(l.slice(3))
    else own[own.length - 1] += ` ${l}`
  }
  return own.map((o) => [o, ...shared].join(' '))
}

describe('answer keys match the sheets word for word', () => {
  it('covers every sample sheet', () => {
    expect(readdirSync('samples').filter((f) => f.endsWith('.expected.json')).map((f) => f.replace('.expected.json', '')).sort()).toEqual(Object.keys(SHEETS).sort())
  })
  it.each(Object.entries(SHEETS))('%s', (name, { text, numbers }) => {
    const { sheet, exercises } = JSON.parse(readFileSync(`samples/${name}.expected.json`, 'utf8')) as { sheet: string; exercises: (ExerciseValues & { source_text: string })[] }
    const lines = linesFor(text)
    expect(sheet).toBe(`${name}.png`)
    expect(exercises).toHaveLength(lines.length)
    exercises.forEach((e, i) => {
      expect(words(e.source_text), `${e.name}: source_text`).toBe(words(lines[i]!))
      for (const f of ['name', 'instruction_text', 'frequency_text', 'precautions_text'] as const) {
        if (e[f] !== null) expect(words(lines[i]!), `${e.name}: ${f}`).toContain(words(e[f]))
      }
      for (const f of ['times_per_day', 'for_days'] as const) expect([...scheduleOnSheet(e.source_text)[f]], `${e.name}: ${f}`).toEqual(e[f] === null ? [] : [e[f]])
      for (const f of AMOUNT_FIELDS) {
        const quote = numbers[i]![f]
        if (quote) expect(words(lines[i]!), `${e.name}: ${f} quote`).toContain(words(quote))
        const n = quote ? Number(quote.match(/\d+/)![0]) * (quote.includes('min') ? 60 : 1) : null
        expect(e[f], `${e.name}: ${f}`).toBe(n)
      }
    })
  })
})
