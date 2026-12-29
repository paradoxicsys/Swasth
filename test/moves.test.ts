import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { demo, ease, MOVE_WORDS, moveFor } from '../src/shared/moves.ts'
import { buildExercise, emptyExercise } from '../src/shared/plan.ts'
import { LIBRARY } from '../src/shared/library.ts'
import { teaching } from '../src/shared/teach.ts'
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
    ['a wall squat', { name: 'Wall squat' }], ['one leg', { side: 'left' as const }],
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

  const bare = { ...slide, side: null, instruction_text: null, precautions_text: null, source_text: null }
  it('shows the back and shoulder movements', () => {
    expect(moveFor({ ...bare, name: 'Pelvic tilt', instruction_text: 'Peeth ke bal letiye. Kamar ko zameen ki taraf dabaiye.' })).toEqual({ id: 'pelvic_tilt', side: 'both' })
    expect(moveFor({ ...bare, name: 'Glute bridge', instruction_text: 'Lie on your back, knees bent. Lift your hips.' })).toEqual({ id: 'bridge', side: 'both' })
    expect(moveFor({ ...bare, name: 'Cat-cow' })).toEqual({ id: 'cat_camel', side: 'both' })
    expect(moveFor({ ...bare, name: 'Pendulum', side: 'left', instruction_text: 'Stand and lean forward on a table. Let the arm swing.' })).toEqual({ id: 'pendulum', side: 'left' })
    expect(moveFor({ ...bare, name: 'Wall walk', side: 'right', instruction_text: 'Fingers up the wall' })).toEqual({ id: 'wall_walk', side: 'right' })
    expect(moveFor({ ...bare, name: 'Scap squeeze' })).toEqual({ id: 'blade_squeeze', side: 'both' })
  })
  it.each([
    ['a seated pelvic tilt', { name: 'Pelvic tilt', instruction_text: 'Sit on a chair and tilt.' }], ['a one-leg bridge', { name: 'Bridge', instruction_text: 'Lift your hips on one leg.' }],
    ['a bridge on one side', { name: 'Bridge', side: 'left' as const }], ['a bridge with a ball', { name: 'Bridge', instruction_text: 'Squeeze a ball.' }], ['a side bridge', { name: 'Side bridge' }],
    ['a seated cat cow', { name: 'Cat cow', instruction_text: 'Baithkar kijiye.' }],
    ['pendulum circles', { name: 'Pendulum', side: 'left' as const, instruction_text: 'Make small circles.' }], ['a side to side pendulum', { name: 'Pendulum', side: 'left' as const, instruction_text: 'Swing side to side.' }],
    ['a pendulum with a weight', { name: 'Pendulum', side: 'left' as const, instruction_text: 'Hold a 1 kg weight.' }], ['a pendulum with no side', { name: 'Pendulum' }], ['a pendulum with both arms', { name: 'Pendulum', side: 'both' as const }],
    ['a sideways wall walk', { name: 'Wall walk', side: 'left' as const, instruction_text: 'Stand side on to the wall.' }], ['a wall walk with no side', { name: 'Wall walk' }],
    ['a squeeze with a band', { name: 'Scapular squeeze', instruction_text: 'Pull the band.' }], ['a squeeze lying down', { name: 'Scapular retraction', instruction_text: 'Lie on your stomach.' }],
  ])('shows words, not a figure, for %s', (_, change) => { expect(moveFor({ ...bare, ...change })).toBeNull() })

  it.each([
    ['Sit to stand', null, 'Sit on a chair. Stand up slowly, then sit down.', 'sit_to_stand', 'both'], ['Heel raises', 'both', 'Stand and hold a chair. Lift both heels.', 'calf_raise', 'both'],
    ['Standing calf raises', null, null, 'calf_raise', 'both'], ['Hamstring curl', 'left', 'Stand holding a chair. Bend your left knee.', 'hamstring_curl', 'left'],
    ['Quad sets', 'right', 'Lie on your back. Tighten your thigh.', 'quad_set', 'right'], ['Static quads', 'both', null, 'quad_set', 'both'],
    ['Standing knee raise', 'right', 'Hold a chair. Lift your knee.', 'knee_raise', 'right'], ['Hip abduction', 'left', 'Khade hokar pair bahar le jaiye.', 'hip_abduction', 'left'],
    ['Standing hip extension', 'right', null, 'hip_extension', 'right'], ['Bird-dog', null, 'On hands and knees, reach one arm and the opposite leg.', 'bird_dog', 'both'],
    ['Shoulder flexion', 'left', 'Stand. Lift your arm up in front.', 'arm_raise', 'left'], ['Neck rotation', null, 'Turn your head slowly to each side.', 'neck_turn', 'both'], ['Neck rotation', 'left', null, 'neck_turn', 'left'],
  ] as const)('shows %s (%s)', (name, side, instruction_text, id, drawn) => { expect(moveFor({ ...bare, name, side, instruction_text })).toEqual({ id, side: drawn }) })
  it.each([
    ['Sit to stand', null, 'Stand up on one leg.'], ['Sit to stand', null, 'Push up with your hands on the armrests.'], ['Heel raises', 'both', null], ['Heel raises', 'both', 'Sit on a chair and lift your heels.'],
    ['Standing heel raise', 'left', null], ['Standing calf raises', null, 'Stand on a step.'], ['Hamstring curl', 'left', null], ['Hamstring curl', 'left', 'Lie on your stomach. Bend your knee.'], ['Standing hamstring curl', null, null],
    ['Standing hamstring curl', 'left', 'Use a 1 kg weight.'], ['Quad set', null, null], ['Quad set', 'left', 'Press down on a rolled towel.'], ['Quad set', 'left', 'Sit on a chair.'],
    ['Knee raise', 'left', 'Sit on a chair and lift your knee.'], ['Standing knee raise', null, 'March on the spot.'], ['Hip abduction', 'left', null], ['Hip abduction', 'left', 'Lie on your side, one leg on the standing one.'],
    ['Hip extension', 'left', 'Pet ke bal letiye.'], ['Standing hip extension', 'left', 'Use a band.'], ['Bird dog', null, 'Lift the leg only.'], ['Shoulder flexion', null, 'Stand.'], ['Shoulder flexion', 'left', 'Lie down and lift with the other arm.'],
    ['Shoulder flexion', 'left', 'Hold a stick.'], ['Neck rotation', null, 'Turn against your hand.'], ['Neck rotation', null, 'Roll your head in a circle.'], ['Neck rotation', null, 'Lie on your back.'],
  ] as const)('shows words for %s (%s): %s', (name, side, instruction_text) => { expect(moveFor({ ...bare, name, side, instruction_text })).toBeNull() })

  it('reads the source text too, in case a detail did not reach the other fields', () => {
    expect(moveFor({ ...knee, source_text: `${knee.source_text} Use red theraband.` })).toBeNull()
  })

  it('gives no other exercise on our sample sheets a figure', () => {
    const got = readdirSync('samples').filter((f) => f.endsWith('.json')).flatMap((f) =>
      (JSON.parse(readFileSync(`samples/${f}`, 'utf8')) as { exercises: Parameters<typeof buildExercise>[0][] }).exercises
        .map((raw, i) => buildExercise(raw, `x${i}`, {})).filter(moveFor).map((e) => e.name))
    expect([...new Set(got)].sort()).toEqual(['Ankle pumps', 'Cat camel', 'Heel slides', 'Pelvic tilt', 'Pendulum', 'Scap squeeze', 'Seated heel raises', 'Seated knee extension', 'Seedha pair uthana', 'Wall walk'])
  })
})

describe('the movement', () => {
  it('stays within range and starts and ends at rest', () => {
    for (let ms = 0; ms <= 16_000; ms += 50) { expect(demo(ms)).toBeGreaterThanOrEqual(0); expect(demo(ms)).toBeLessThanOrEqual(1) }
    expect([demo(0), demo(3500), demo(7999), ease(-1), ease(2)]).toEqual([0, 1, 0, 0, 1])
  })
  it('takes the Kannada words from its own language file, not from this list', () => {
    for (const w of Object.values(MOVE_WORDS)) expect(w['kn-IN']).toBeUndefined()
  })
})

describe('sit to stand with the hands is not the version we draw or teach', () => {
  const sts = (instruction_text: string) => moveFor({ ...emptyExercise('a'), name: 'Sit to stand', instruction_text })
  it.each(['Stand up from the chair using your hands.', 'Use your arms to stand up.', 'Haath ka sahara lekar uthein.', 'Haath se uthein.', 'Haathon se kursi pakdein.'])('%s', (t) => expect(sts(t)).toBeNull())
  it('still knows the plain one', () => expect(sts('Sit on a chair. Stand up slowly, then sit down.')?.id).toBe('sit_to_stand'))
})

describe('the movements added later', () => {
  const said = (name: string, side: Exercise['side'], instruction_text: string | null = null) => moveFor({ ...emptyExercise('a'), name, side, instruction_text })
  it.each(LIBRARY.map((m) => [m.name, m] as const))('%s: the name in our own list is recognised, has a picture of both people, and is taught in both languages', (_, m) => {
    expect(said(m.name, m.side)).toEqual({ id: m.id, side: m.side })
    for (const who of ['man', 'woman']) expect(readFileSync(`public/moves/${who}-${m.id}.webp`).length).toBeGreaterThan(1000)
    for (const lang of ['en-IN', 'hi-IN'] as const) { expect(teaching(m.id, lang)).toHaveLength(3); expect(MOVE_WORDS[m.id][lang]).toHaveLength(2) }
  })
  it('lists every movement once', () => expect(new Set(LIBRARY.map((m) => m.id)).size).toBe(LIBRARY.length))
  // The plain words of the guides themselves.
  it.each([
    ['Seated marching', null, 'Sit upright. Hold on to the sides of the chair. Lift your left leg with your knee bent.', 'seated_march'], ['Mini squats', null, 'Rest your hands on the back of a chair. Slowly bend your knees.', 'mini_squat'],
    ['Wall push ups', null, "Stand arm's length from the wall. Bend your elbows slowly, then push back.", 'wall_pushup'], ['Knee roll', null, 'Lie on your back with your knees together and bent. Roll your knees to one side.', 'knee_rolls'],
    ['Short arc quads', 'left', 'Lie on your back with a rolled towel under the knee. Straighten the knee.', 'short_arc'], ['Clamshell', 'left', 'Lie on your side with your knees bent. Keep your feet together and lift your top knee.', 'clamshell'],
    ['Side lying hip abduction', 'right', 'Lie on your side with the bottom leg bent. Raise your top leg.', 'side_leg_raise'], ['Prone hip extension', 'left', 'Lie on your stomach with a pillow under your hips. Bend your knee and lift.', 'prone_hip_extension'],
    ['Calf stretch', 'right', 'Stand facing the wall. Keep your back leg straight and your heels down.', 'calf_stretch'], ['Double knee to chest', null, 'Peeth ke bal letiye. Dono ghutne seene ki taraf laiye.', 'both_knees'],
    ['Kneeling back extension', null, 'Begin on your hands and knees. Sit back on your heels.', 'kneel_back'], ['One leg stand', null, 'Stand near a wall. Lift one leg.', 'one_leg_stand'], ['Shoulder external rotation', 'both', 'Sit with your elbows at your sides and turn your hands outwards.', 'rotate_out'],
  ] as const)('knows %s (%s): %s', (name, side, text, id) => expect(said(name, side, text)?.id).toBe(id))
  it.each([
    ['One leg stand', 'left', null], ['Calf stretch', null, null], ['Calf stretch', 'left', 'Sit and pull your foot with a towel.'], ['Calf stretch', 'left', 'Stand on a step and drop your heel.'], ['Lying hamstring stretch', 'left', 'Loop a strap around your foot.'],
    ['Hamstring stretch', 'left', null], ['Seated marching', null, 'March on the spot, standing.'], ['Neck side bend', null, 'Pull gently with your hand.'], ['Neck flexion', null, 'Push against your hand.'], ['Upper body twist', null, 'Stand and turn.'],
    ['Shoulder abduction', 'left', 'Lift your arm all the way above your head.'], ['Shoulder external rotation', 'left', 'Use a band.'], ['Shoulder external rotation', 'left', 'Stand in a doorway.'], ['Shoulder extension', 'left', 'Lie on your stomach.'],
    ['Elbow flexion', 'left', 'Hold a 1 kg weight.'], ['Mini squats', null, 'Lean against the wall.'], ['Mini squats', 'left', null], ['Wall push ups', null, 'Use one arm.'], ['Side bends', null, 'Reach your arm over your head.'], ['Side plank', null, null],
    ['Double knee to chest', 'left', null], ['Supine hip abduction', 'left', 'Bend both knees.'], ['Knee rolls', null, 'Lift your feet up and roll.'], ['Short arc quads', null, null], ['Short arc quads', 'left', 'Use a 2 kg weight.'],
    ['Assisted shoulder flexion', 'left', 'Hold a stick.'], ['Prone leg raise', 'left', 'Lift both legs.'], ['Prone hip extension', 'left', 'Keep your knee straight.'], ['Prone press up', null, 'Rest on your elbows.'], ['Reverse clamshell', 'left', null],
    ['Clamshell', 'left', 'Keep your feet up.'], ['Clamshell', 'left', 'Put a band above your knees.'], ['Clamshell', null, null], ['Side lying leg raise', 'left', 'Lift the bottom leg.'], ['Seated ankle stretch', 'left', 'Make circles.'],
  ] as const)('shows words for %s (%s): %s', (name, side, text) => expect(said(name, side, text)).toBeNull())
})
