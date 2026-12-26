import type { Line } from './engine.ts'
import { numberIsTraceable, sideIsTraceable, textIsTraceable } from './plan.ts'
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
  return (e.source_text.match(/.+?(?:[.;,।](?=\s|$)|\s[-–—](?=\s)|\n|$)\s*/gsu) ?? []).map((text) => ({
    text,
    lit: fields.some((f) => says(e, f, text)),
    warning: !!e.precautions_text && textIsTraceable(text, e.precautions_text),
  }))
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
