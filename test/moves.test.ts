import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { demo, ease, MOVE_WORDS, moveFor } from '../src/shared/moves.ts'
import { buildExercise } from '../src/shared/plan.ts'
import { samplePlan } from '../src/shared/sample.ts'
import type { Exercise } from '../src/shared/types.ts'

const [knee, slide, raise] = samplePlan().exercises as [Exercise, Exercise, Exercise]
const as = (e: Exercise, change: Partial<Exercise>) => moveFor({ ...e, source_text: null, ...change })

describe('which exercises get a moving figure', () => {
  it('has all three on the sample sheet, on the side the sheet names', () => {
    expect([knee, slide, raise].map(moveFor)).toEqual([
      { id: 'knee_extension', side: 'right' }, { id: 'heel_slide', side: 'right' }, { id: 'heel_raise', side: 'both' },
    ])
    expect(as(knee, { side: 'left' })).toEqual({ id: 'knee_extension', side: 'left' })
  })

  it('never guesses which leg', () => {
    expect(as(knee, { side: null })).toBeNull()
    expect(as(slide, { side: null })).toBeNull()
    expect(as(knee, { side: 'both' })).toBeNull()
    expect(as(raise, { side: 'left' })).toBeNull()
  })

  it.each([
    ['a name that only looks similar', knee, { name: 'Knee extension' }],
    ['a different exercise', knee, { name: 'Seated knee flexion' }],
    ['heel raises that may be done standing', raise, { name: 'Heel raises' }],
    ['a resistance band', knee, { instruction_text: 'Sit on a chair. Straighten your knee against the band.' }],
    ['an ankle weight', knee, { instruction_text: 'Straighten your knee with 1 kg weight.' }],
    ['standing', raise, { instruction_text: 'Stand and lift your heels.' }],
    ['standing, in Hindi', raise, { instruction_text: 'खड़े होकर एड़ियाँ उठाइए।' }],
    ['standing, in Hinglish', raise, { instruction_text: 'Khade hokar edi uthaiye' }],
    ['heel slides done on a chair', slide, { instruction_text: 'Sit on a chair and slide your heel back.' }],
    ['a warning that changes the exercise', slide, { precautions_text: 'Use the strap' }],
    ['no name', knee, { name: null }],
  ])('shows words instead for %s', (_, e, change) => { expect(as(e, change)).toBeNull() })

  const squat = { ...raise, name: 'Squats', side: null, instruction_text: 'Stand with your feet apart. Bend your knees, then stand up.', precautions_text: null, source_text: null }
  it('shows a plain squat, which usually names no side', () => {
    for (const change of [{}, { side: 'both' as const }, { name: 'Bodyweight squat' }, { name: 'Body weight squats' }, { name: 'स्क्वाट', instruction_text: 'पैर खोलकर खड़े होइए। घुटने मोड़िए।' }]) {
      expect(moveFor({ ...squat, ...change })).toEqual({ id: 'squat', side: 'both' })
    }
  })
  it.each([
    ['a wall squat', { name: 'Wall squat' }], ['mini squats', { name: 'Mini squats' }], ['one leg', { side: 'left' as const }],
    ['one leg, in words', { instruction_text: 'Stand on one leg and bend.' }],
    ['a wall in the instruction', { instruction_text: 'Lean on the wall and bend your knees.' }],
    ['a support', { instruction_text: 'Hold on to a table and bend your knees.' }], ['a chair, in Hindi', { instruction_text: 'कुर्सी पकड़कर घुटने मोड़िए।' }],
    ['a smaller bend', { instruction_text: 'Bend your knees half way.' }], ['weights', { instruction_text: 'Hold weights and bend.' }],
    ['a warning that changes it', { precautions_text: 'Use a support' }],
  ])('shows words for %s', (_, change) => { expect(moveFor({ ...squat, ...change })).toBeNull() })

  const back = { ...slide, instruction_text: null, precautions_text: null, source_text: null }
  it('shows ankle pumps, the straight leg raise and knee to chest, on the side the sheet names', () => {
    expect(moveFor({ ...back, name: 'Ankle pumps', side: 'both', instruction_text: 'Move both feet up and down.', source_text: 'Ankle pumps - BOTH legs. Move both feet up and down.' })).toEqual({ id: 'ankle_pump', side: 'both' })
    expect(moveFor({ ...back, name: 'Ankle pumps', side: 'left' })).toEqual({ id: 'ankle_pump', side: 'left' })
    expect(moveFor({ ...back, name: 'Straight leg raise', instruction_text: 'Lie on your back. Keep your left knee straight and lift the leg.', side: 'left' })).toEqual({ id: 'leg_raise', side: 'left' })
    expect(moveFor({ ...back, name: 'Seedha pair uthana', side: 'left' })).toEqual({ id: 'leg_raise', side: 'left' })
    expect(moveFor({ ...back, name: 'Knee to chest', instruction_text: 'Ek ghutna seene ki taraf laiye.', side: 'right' })).toEqual({ id: 'knee_to_chest', side: 'right' })
  })
  it.each([
    ['leg raises on both sides', { name: 'Straight leg raise', side: 'both' as const }], ['knee to chest on both sides', { name: 'Knee to chest', side: 'both' as const }],
    ['no side', { name: 'Straight leg raise', side: null }], ['ankle pumps with no side', { name: 'Ankle pumps', side: null }],
    ['both knees', { name: 'Double knee to chest' }], ['both knees, in words', { name: 'Knee to chest', instruction_text: 'Bring both knees to your chest.' }],
    ['a side-lying raise', { name: 'Straight leg raise', instruction_text: 'Lie on your side and lift.' }], ['a raise on the stomach', { name: 'Straight leg raise', instruction_text: 'पेट के बल लेटिए।' }],
    ['a seated raise', { name: 'Straight leg raise', instruction_text: 'Sit on a chair and lift.' }], ['an ankle weight', { name: 'Straight leg raise', instruction_text: 'Use a 1 kg weight.' }],
    ['ankle circles', { name: 'Ankle pumps', instruction_text: 'Move your feet in circles.' }], ['a pillow', { name: 'Ankle pumps', instruction_text: 'Rest your leg on a pillow.' }],
    ['a band, in Hinglish', { name: 'Straight leg raise', instruction_text: 'Band ke saath pair uthaiye.' }],
    ['a towel', { name: 'Knee to chest', instruction_text: 'Pull with a towel.' }],
  ])('shows words for %s', (_, change) => { expect(moveFor({ ...back, ...change })).toBeNull() })

  it('reads the source text too, in case a detail did not reach the other fields', () => {
    expect(moveFor({ ...knee, source_text: `${knee.source_text} Use red theraband.` })).toBeNull()
  })

  it('gives no other exercise on our sample sheets a figure', () => {
    const got = readdirSync('samples').filter((f) => f.endsWith('.json')).flatMap((f) =>
      (JSON.parse(readFileSync(`samples/${f}`, 'utf8')) as { exercises: Parameters<typeof buildExercise>[0][] }).exercises
        .map((raw, i) => buildExercise(raw, `x${i}`, {})).filter(moveFor).map((e) => e.name))
    expect([...new Set(got)].sort()).toEqual(['Ankle pumps', 'Heel slides', 'Seated heel raises', 'Seated knee extension', 'Seedha pair uthana'])
  })
})

describe('the movement', () => {
  it('stays within range and starts and ends at rest', () => {
    for (let ms = 0; ms <= 16_000; ms += 50) { expect(demo(ms)).toBeGreaterThanOrEqual(0); expect(demo(ms)).toBeLessThanOrEqual(1) }
    expect([demo(0), demo(3500), demo(7999), ease(-1), ease(2)]).toEqual([0, 1, 0, 0, 1])
  })
  it('leaves Kannada words out until a native speaker has checked them', () => {
    for (const w of Object.values(MOVE_WORDS)) expect(w['kn-IN']).toBeUndefined()
  })
})
