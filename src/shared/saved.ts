import { z } from 'zod'
import { planProblems } from './plan.ts'
import { AMOUNT_FIELDS, FIELDS, SCHEDULE_FIELDS, TEXT_FIELDS, type Exercise, type ScheduleField, type FieldMeta, type FieldName, type Plan } from './types.ts'

export const MAX_DAYS = 365
/** A confirmed plan, with the choices that were made for it. Never a sample, a photo, sound, video or note. */
export interface Mine { plan: Plan; figures: string[]; mic: boolean; camera: boolean; at: number
  /** When the exercises were begun, and for how many days the user wants them. Null follows the sheet. */
  span?: { from: number; days: number | null }
  /** Saved since figures are offered for every exercise we have drawn, so one that is not in `figures` was refused. */
  demos?: true
  /** The question about the camera has been answered. */
  asked?: boolean }

const words = z.string().max(4000).nullable()
const meta = z.object({ status: z.enum(['read', 'uncertain', 'missing', 'confirmed', 'edited']), confidence: z.number().nullable(), source_text: words, reason: z.string().max(400).optional() })
const each = <K extends string, V extends z.ZodType>(keys: readonly K[], v: V) => Object.fromEntries(keys.map((k) => [k, v])) as Record<K, V>
const exercise = z.object({
  ...each(TEXT_FIELDS.filter((f) => f !== 'side'), words), ...each(AMOUNT_FIELDS, z.number().nullable()),
  // Plans kept before these were read from the sheet do not have them.
  ...each(SCHEDULE_FIELDS, z.number().nullable().default(null)),
  side: z.enum(['left', 'right', 'both']).nullable(),
  id: z.string().min(1).max(60), source_text: words, confidence: z.number().nullable(), needs_confirmation: z.boolean(), excluded: z.boolean(),
  fields: z.object({ ...each<Exclude<FieldName, ScheduleField>, typeof meta>(FIELDS.filter((f): f is Exclude<FieldName, ScheduleField> => !(SCHEDULE_FIELDS as readonly string[]).includes(f)), meta), ...each(SCHEDULE_FIELDS, meta.default({ status: 'missing', confidence: null, source_text: null })) }), spoken: z.record(z.string(), z.string().max(4000)),
})
const mine = z.object({
  plan: z.object({ source: z.enum(['document', 'manual']), confirmed_at: z.number(), exercises: z.array(exercise).min(1).max(40) }),
  figures: z.array(z.string()).max(40), mic: z.boolean(), camera: z.boolean(), at: z.number(),
  // Damaged days must not cost anyone the exercises.
  span: z.object({ from: z.number().min(0), days: z.number().int().min(1).max(MAX_DAYS).nullable() }).optional().catch(undefined),
  demos: z.literal(true).optional().catch(undefined), asked: z.boolean().optional().catch(undefined),
})

/** Work kept in the browser before an update may lack details that were added since. They count as not on the sheet. */
export const withAllFields = (e: Exercise): Exercise => ({
  ...Object.fromEntries(FIELDS.map((f) => [f, null])), ...e,
  fields: { ...Object.fromEntries(FIELDS.map((f) => [f, { status: 'missing', confidence: null, source_text: null }])), ...e.fields },
} as Exercise)

/** What was kept is checked again before it is offered. Anything damaged or not fully confirmed counts as nothing. */
export function readMine(raw: unknown): Mine | null {
  const r = mine.safeParse(raw)
  if (!r.success) return null
  const m = r.data as Mine
  const ids = m.plan.exercises.map((e) => e.id)
  if (new Set(ids).size !== ids.length || planProblems(m.plan).length) return null
  // A flag that was changed by hand must not hide a doubtful value.
  return m.plan.exercises.some((e) => !e.excluded && FIELDS.some((f) => (e.fields[f] as FieldMeta).status === 'uncertain')) ? null : m
}

const SAME = ['name', 'instruction_text', 'precautions_text', 'side', 'source_text'] as const
/** "Yes, that is what my physio showed me" stands only while the exercise it was said about is unchanged. */
export const stillShown = (m: Pick<Mine, 'plan' | 'figures'> | null, exercises: Exercise[]) => exercises.filter((e) => {
  const old = m?.plan.exercises.find((x) => x.id === e.id)
  return old && m!.figures.includes(e.id) && SAME.every((k) => old[k] === e[k])
}).map((e) => e.id)
