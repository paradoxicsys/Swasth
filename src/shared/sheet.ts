import type { Line } from './engine.ts'
import { normalise, numberIsTraceable, sideIsTraceable, textIsTraceable } from './plan.ts'
import type { Exercise, FieldName } from './types.ts'

// Shows the user which of the sheet's own words the app is speaking from.

const SPOKEN: Partial<Record<Line['kind'], FieldName[]>> = {
  instruction: ['name', 'side', 'instruction_text', 'repetitions', 'duration_seconds', 'hold_seconds', 'sets'],
  count: ['repetitions'], do_reps: ['repetitions'], hold: ['hold_seconds'], timed_start: ['duration_seconds'],
  rest_timed: ['rest_seconds'], side: ['side'], left: ['repetitions', 'duration_seconds', 'sets'],
}

export interface SheetPart { text: string; lit: boolean; warning: boolean }

/** The sheet's words in order. Joined together, the parts are exactly the source text. */
export function sheetParts(e: Exercise, line: Line | null): SheetPart[] {
  if (!e.source_text) return []
  const fields = (line && SPOKEN[line.kind]) ?? []
  const parts = (e.source_text.match(/.+?(?:[.;,।](?=\s|$)|\s[-–—](?=\s)|\n|$)\s*/gsu) ?? []).map((text) => ({
    text,
    lit: fields.some((f) => says(e, f, text)),
    warning: !!e.precautions_text && textIsTraceable(text, e.precautions_text),
  }))
  // The screen drops its own warning line when the strip shows one, so the strip must hold every word of it.
  const shown = new Set(normalise(parts.filter((p) => p.warning).map((p) => p.text).join(' ')).split(' '))
  const whole = normalise(e.precautions_text ?? '').split(' ').every((w) => shown.has(w))
  return whole ? parts : parts.map((p) => ({ ...p, warning: false }))
}

function says(e: Exercise, f: FieldName, text: string): boolean {
  const v = e[f]
  if (v === null) return false
  if (f === 'side') return sideIsTraceable(e.side!, text)
  if (typeof v === 'string') return textIsTraceable(text, v)
  // "Rest 5 sec" also has seconds in it, but it is not the hold.
  if (f !== 'rest_seconds' && numberIsTraceable('rest_seconds', v, text)) return false
  return numberIsTraceable(f as 'repetitions', v, text)
}
