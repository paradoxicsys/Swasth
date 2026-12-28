import { SCHEDULE_FIELDS, type AmountField, type NumberField, type ScheduleField } from './types.ts'

// Finds which number on a sheet belongs to which field, from the words beside it: "10 baar", "5 second roke",
// "Hold for 5 seconds", "10 x 2". Where the words could mean two things it gives no answer, so the user is asked.

/** Malayalam letters that already contain a vowel-killer. Transcripts write them both ways. */
const CHILLU: Record<string, string> = { 'ൺ': 'ണ്', 'ൻ': 'ന്', 'ർ': 'ര്', 'ൽ': 'ല്', 'ൾ': 'ള്', 'ൿ': 'ക്' }

/** One spelling for characters that real sheets and transcripts write in several ways. Digits become ASCII. */
export function foldScript(s: string): string {
  return s
    .normalize('NFC')
    .replace(/[\u200b-\u200d]/g, '') // invisible joiners, which transcripts leave out
    .replace(/[\u093c\u09bc\u0a3c\u0abc\u0b3c]/g, '') // nukta, and chandrabindu below: spelled both ways in real transcripts
    .replace(/\u0901/g, '\u0902')
    .replace(/(?<=[\p{L}\p{M}])[\u0903\u0a83](?=\p{L})/gu, '') // दुःख and दुख are one word
    .replace(/[ൺ-ൿ]/g, (c) => CHILLU[c]!)
    // Every Indian script has its own block of 128 characters, with the digits in the same place.
    .replace(/[\u0966-\u0d6f]/g, (d) => (/\p{Nd}/u.test(d) ? String((d.charCodeAt(0) - 0x0966) % 0x80) : d))
}

type Kind = 'reps' | 'times' | 'sets' | 'sec' | 'min' | 'hold' | 'rest' | 'x' | 'of' | 'day' | 'filler' | 'other'
type Token = { n: number | null; kind: Kind }

const KINDS: [Kind, RegExp][] = [
  ['reps', /^(reps?|repetitions?)$/],
  ['times', /^(times?|baar|bar|बार|ಬಾರಿ)$/],
  ['sets', /^(sets?|सेट|ಸೆಟ್)$/],
  ['sec', /^(s|secs?|seconds?|सेक.*|ಸೆಕೆಂಡ.*)$/],
  ['min', /^(mins?|minutes?|मिनट|ನಿಮಿಷ.*)$/],
  ['hold', /^(holds?|holding|rok\w*|ruk\w*|रोक.*|रुक.*|होल्ड|ಹಿಡಿ.*)$/],
  ['rest', /^(rest|gap|relax|break|between|aaram|aram|आराम|विश्राम|ವಿಶ್ರಾಂತಿ)$/],
  ['x', /^x$/],
  ['of', /^of$/],
  ['day', /^(day|daily|days|week|weekly|morning|evening|night|din|roz|rozana|subah|shaam|hafte|दिन|रोज|रोजाना|सुबह|शाम|हफ्ते|ದಿನ.*)$/],
  ['filler', /^(for|a|an|per|each|every|in|mein|me|में|to|the|about)$/],
]
const WORDS: Record<string, number> = {
  one: 1, ek: 1, एक: 1, two: 2, do: 2, दो: 2, three: 3, teen: 3, तीन: 3, four: 4, char: 4, चार: 4,
  five: 5, paanch: 5, पांच: 5, six: 6, chhe: 6, छह: 6, eight: 8, aath: 8, आठ: 8, ten: 10, das: 10, दस: 10,
  twelve: 12, barah: 12, बारह: 12, fifteen: 15, pandrah: 15, पंद्रह: 15, twenty: 20, bees: 20, बीस: 20, thirty: 30, tees: 30, तीस: 30,
}
const N_TIMES: Record<string, number> = { once: 1, twice: 2, thrice: 3 }
/** "Do 10 times", "each one": numbers only when a unit comes straight after. */
const ORDINARY = new Set(['do', 'one', 'ek', 'एक', 'दो'])
const UNIT = new Set<Kind>(['reps', 'times', 'sets', 'sec', 'min'])

const kindOf = (w: string): Kind => KINDS.find(([, re]) => re.test(w))?.[0] ?? 'other'

function clauses(source: string): Token[][] {
  return foldScript(source)
    .replace(/×|(?<=\d\s*)\*(?=\s*\d)/g, 'x')
    // "Reps - 10": the dash joins a label to its number.
    .replace(/\b(reps?|repetitions?|sets?|hold|rest)\s*[-–—]\s*(?=\d)/giu, '$1 ')
    // "10-12 reps" and "2.5 kg" are not one whole number, so neither half may stand for the field.
    .replace(/\d+(?:\s*(?:-|–|—|\/|\bto\b|\bor\b|\bse\b|से|या)\s*\d+|\.\d+)+/giu, ' unclear ')
    // "5 sec. hold" is one phrase; "5 sec. Hold the rail" is two.
    .split(/[,;|।\n—–]|\s-\s|\.(?!\s*[a-z])/u)
    .map((part) => {
      const words = part.toLowerCase().match(/\d+|[\p{L}\p{M}]+/gu) ?? []
      return words.flatMap((w, i): Token[] => {
        if (/^\d/.test(w)) return [{ n: Number(w), kind: 'other' }]
        if (Object.hasOwn(N_TIMES, w)) return [{ n: N_TIMES[w]!, kind: 'other' }, { n: null, kind: 'times' }]
        if (Object.hasOwn(WORDS, w) && (!ORDINARY.has(w) || UNIT.has(kindOf(words[i + 1] ?? '')))) return [{ n: WORDS[w]!, kind: 'other' }]
        return [{ n: null, kind: kindOf(w) }]
      })
    })
}

/** Every number the words give for each field. */
export function numbersOnSheet(source: string): Record<AmountField, Set<number>> {
  const found: Record<AmountField, Set<number>> = { repetitions: new Set(), duration_seconds: new Set(), hold_seconds: new Set(), sets: new Set(), rest_seconds: new Set() }
  for (const t of clauses(source)) readClause(t, found)
  return found
}

function readClause(t: Token[], found: Record<AmountField, Set<number>>) {
  const used = new Set<number>()
  const unclear = new Set<number>()
  const kind = (i: number) => t[i]?.kind
  const isNumber = (i: number) => t[i] !== undefined && t[i]!.n !== null
  const isTime = (i: number) => isNumber(i) && (kind(i + 1) === 'sec' || kind(i + 1) === 'min')
  /** The nearest matching word on one side, not looking past another number. */
  const look = (from: number, step: 1 | -1, kinds: Kind[]) => {
    for (let i = from; i >= 0 && i < t.length && !isNumber(i); i += step) if (kinds.includes(t[i]!.kind) && !used.has(i)) return i
    return -1
  }
  const nextNumber = (from: number) => { let i = from; while (i < t.length && !isNumber(i)) i++; return i }
  const perDay = (i: number) => {
    let after = i
    while (kind(after) === 'filler' && !isNumber(after)) after++
    return kind(after) === 'day'
  }
  /** What the number before "x" or "of" was read as. */
  let before: AmountField | null = null

  for (let i = 0; i < t.length; i++) {
    if (!isNumber(i)) continue
    const n = t[i]!.n!
    const last = before
    before = null
    const put = (f: AmountField, value = n) => { found[f].add(value); before = f }

    if (isTime(i)) {
      let value = kind(i + 1) === 'min' ? n * 60 : n
      let end = i + 2
      if (kind(i + 1) === 'min' && isNumber(end) && kind(end + 1) === 'sec') { value += t[end]!.n!; end += 2 }
      const left = look(i - 1, -1, ['hold', 'rest'])
      const right = look(end, 1, ['hold', 'rest'])
      if (left >= 0) {
        used.add(left)
        if (!unclear.has(left)) put(kind(left) === 'hold' ? 'hold_seconds' : 'rest_seconds', value)
      } else if (right >= 0 && isTime(nextNumber(right))) unclear.add(right) // "10 sec hold 5 sec": whose hold is it?
      else if (right >= 0) { used.add(right); put(kind(right) === 'hold' ? 'hold_seconds' : 'rest_seconds', value) }
      else put('duration_seconds', value)
      i = end - 1
      continue
    }

    // "Reps: 10 Sets: 3" puts the unit first, so an unused unit on the left wins over the one on the right.
    const label = i - 1
    if ((kind(label) === 'reps' || kind(label) === 'sets') && !used.has(label)) {
      used.add(label)
      put(kind(label) === 'reps' ? 'repetitions' : 'sets')
      continue
    }
    const unit = kind(i + 1) === 'other' && !isNumber(i + 1) && (kind(i + 2) === 'reps' || kind(i + 2) === 'sets') ? i + 2 : i + 1 // "10 slow reps"
    if (kind(unit) === 'reps' || kind(unit) === 'sets') { used.add(unit); put(kind(unit) === 'reps' ? 'repetitions' : 'sets'); continue }
    if (kind(unit) === 'times') {
      used.add(unit)
      const dayBefore = kind(i - 1) === 'day' || (kind(i - 1) === 'filler' && kind(i - 2) === 'day')
      if (!dayBefore && !perDay(unit + 1)) put('repetitions')
      continue
    }

    if (kind(i + 1) === 'x') {
      if (!isNumber(i + 2)) { if (!perDay(i + 2)) put('repetitions'); continue } // "10x", but not "3x/day"
      const second = kind(i + 3)
      if (second === 'sets' || isTime(i + 2)) put('repetitions')
      else if (second === 'reps' || second === 'times') put('sets')
      else if (n >= t[i + 2]!.n!) { put('repetitions'); found.sets.add(t[i + 2]!.n!); i += 2 } // "10 x 2"
      else i += 2 // "3 x 10" is read both ways
      continue
    }
    if (kind(i - 1) === 'x' || kind(i - 1) === 'of') {
      if (perDay(i + 1)) continue // "10 reps x 2/day"
      if (last === 'sets' || last === 'hold_seconds') put('repetitions')
      else if (kind(i - 1) === 'x') put(last === 'repetitions' || last === 'duration_seconds' ? 'sets' : 'repetitions')
      continue
    }
    const word = kind(i - 1) === 'filler' ? i - 2 : i - 1 // "hold 5", "hold for 5"
    if ((kind(word) === 'hold' || kind(word) === 'rest') && !used.has(word)) { used.add(word); put(kind(word) === 'hold' ? 'hold_seconds' : 'rest_seconds') }
  }
}

// Which words say how often, and for how long. This only decides if a number the reader gave needs the user's check,
// so a wording it does not know costs one tap and never a wrong plan.
const DAY = '(?:day|daily|din|roz|rozana|दिन|रोज|रोजाना|ದಿನ\\S*)', WEEK = '(?:week|weekly|wk|hafte|hafta|हफ्ते|हफ्ता|सप्ताह|ವಾರ\\S*)'
const TIMES = '(?:times?|x|baar|bar|बार|ಬಾರಿ|sessions?)', JOIN = '(?:(?:a|an|per|each|every|in|the|mein|me|में|har|हर) )*'
const PARTS = [/^(morning|subah|सुबह|am)$/, /^(afternoon|noon|dopahar|दोपहर)$/, /^(evening|shaam|sham|शाम|pm)$/, /^(night|bedtime|raat|रात)$/]
/** As physios write them after "x": 6/52 is six weeks, 5/7 five days, 3/12 three months. */
const PER: Record<string, number> = { 52: 7, 7: 1, 12: 30 }
const SHORT: Record<string, number> = { od: 1, bd: 2, bid: 2, tds: 3, tid: 3, qds: 4, qid: 4 }

/** The words of each sentence apart, with numbers as digits. A number belongs to its own sentence: "10 baar. Din mein 2 baar" is not ten times a day. */
const scheduleParts = (source: string) => foldScript(source).toLowerCase()
    .replace(/(\d+)\s*\/\s*(52|7|12)(?!\d)/g, (_, n: string, d: string) => ` lasting ${Number(n) * PER[d]!} `)
    .replace(/\d+(?:\s*(?:-|–|—|\bto\b|\bor\b|\bse\b|से|या)\s*\d+|\.\d+)+/gu, ' unclear ')
    .replace(/(?<=\d|x)\s*\/\s*(?=day|week|wk)/g, ' per ')
    .split(/[,;:|।\n—–()]|\s-\s|\.(?=\s|$)/u)
    .map((c) => ` ${c.replace(/(\d)\s*[x×]/g, '$1 x').replace(/(?<=\d)(?=\p{L})/gu, ' ').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()} `
      .replace(/ (once|twice|thrice) /g, (_, w: string) => ` ${N_TIMES[w]} times `)
      .replace(/ (\S+)(?= )/g, (all, w: string) => (Object.hasOwn(WORDS, w) ? ` ${WORDS[w]}` : all)))

/** Every number the words give for how often and for how long. */
export function scheduleOnSheet(source: string): Record<ScheduleField, Set<number>> {
  const found: Record<ScheduleField, Set<number>> = { times_per_day: new Set(), days_per_week: new Set(), for_days: new Set() }
  const parts = scheduleParts(source)
  for (const s of parts) readTimes(s, found)
  const s = parts.join('')
  const said = s.split(' ')
  for (const w of said) if (Object.hasOwn(SHORT, w)) found.times_per_day.add(SHORT[w]!)
  const times = PARTS.filter((re) => said.some((w) => re.test(w))).length
  if (times && !found.times_per_day.size) found.times_per_day.add(times)
  const gaps = / (alternate|every other|chhod\S*|chhor\S*|छोड\S*|every \d+ days?) /u.test(s)
  if (!found.days_per_week.size && !gaps && (found.times_per_day.size || / (daily|every ?day|each day|roz|rozana|रोज|रोजाना|har din|हर दिन) /u.test(s))) found.days_per_week.add(7)
  return found
}

function readTimes(s: string, found: Record<ScheduleField, Set<number>>) {
  const each = (re: string, put: (n: number, at: number) => void) => { for (const m of s.matchAll(new RegExp(`(?<= )${re}(?= )`, 'gu'))) put(Number(m[1]), m.index) }

  each(`(\\d+) (?:${TIMES} )?${JOIN}${DAY}`, (n, at) => { if (!/^\d+ (din|दिन)/u.test(s.slice(at)) && !/^\d+ day /.test(s.slice(at))) found.times_per_day.add(n) })
  each(`${DAY} ${JOIN}(\\d+) ${TIMES}`, (n) => found.times_per_day.add(n))
  each(`(\\d+) (?:(?:${TIMES}|days?|din|दिन) )?${JOIN}${WEEK}`, (n, at) => { if (!new RegExp(`^\\d+ ${WEEK}`, 'u').test(s.slice(at))) found.days_per_week.add(n) })
  each(`${WEEK} ${JOIN}(\\d+) (?:${TIMES}|days?|din|दिन)`, (n) => found.days_per_week.add(n))

  // "Review after 2 weeks" is the next visit, and "every 2 days" is how often.
  const lasts = (n: number, at: number) => { if (!/ (after|within|review|every|baad|visit) (in )?$/.test(s.slice(0, at)) && !/^\d+ \S+ (baad|बाद|later|after) /u.test(s.slice(at))) found.for_days.add(n) }
  each('lasting (\\d+)', (n) => found.for_days.add(n))
  each('(\\d+) (?:weeks?|wks?|hafte|hafton|हफ्ते|हफ्तों|सप्ताह)', (n, at) => lasts(n * 7, at))
  each('(\\d+) (?:months?|mahine|महीने|महीना)', (n, at) => lasts(n * 30, at))
  each('(\\d+) (?:days?|din|दिन)', (n, at) => { if (!new RegExp(`^\\d+ \\S+ ${JOIN}${WEEK} `, 'u').test(s.slice(at)) && !new RegExp(` ${WEEK} ${JOIN}$`, 'u').test(s.slice(0, at))) lasts(n, at) })
}

const PLAIN = new RegExp(`^(?:\\d+|${DAY}|${WEEK}|${TIMES}|a|an|per|each|every|in|the|mein|me|में|har|हर|days|weeks|wks|hafton|हफ्तों|months?|mahine|महीने|महीना|lasting|for|and|aur|और|tak|तक|ke|के|liye|लिए|all|exercises?|these|this|repeat|karo|karein|करें|करो)$`, 'u')
/**
 * Do these numbers say everything the words say? Any word that is not plainly part of them, such as "alternate", "not", "Sunday" or "then", means no.
 * So a wording nobody thought of is shown to the user and never dropped.
 */
export function scheduleIsWhole(words: string, values: Record<ScheduleField, number | null>): boolean {
  const said = scheduleParts(words).join('').split(' ').filter(Boolean)
  if (said.some((w, i) => !(PLAIN.test(w) || Object.hasOwn(SHORT, w) || PARTS.some((re) => re.test(w))) || (/^(every|each|har|हर)$/u.test(w) && /^\d+$/.test(said[i + 1] ?? '')))) return false
  const found = scheduleOnSheet(words)
  return SCHEDULE_FIELDS.every((f) => values[f] !== null || !found[f].size || (f === 'days_per_week' && found[f].has(7)))
}

const isSchedule = (f: NumberField): f is ScheduleField => (SCHEDULE_FIELDS as readonly string[]).includes(f)
/** Do the sheet's own words give this field this number, and no other? */
export function numberIsTraceable(field: NumberField, value: number, source: string): boolean {
  const seen = isSchedule(field) ? scheduleOnSheet(source)[field] : numbersOnSheet(source)[field]
  return seen.size === 1 && seen.has(value)
}
