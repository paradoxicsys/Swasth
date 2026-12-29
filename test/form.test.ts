import { describe, expect, it } from 'vitest'
import { createSession, reduce, summarise, type Session, type SessionEvent } from '../src/shared/engine.ts'
import { cameraMove, FormTracker, moveOf, ViewCheck, type Cue, type Move, type Point } from '../src/shared/form.ts'
import { LIBRARY } from '../src/shared/library.ts'
import { moveFor } from '../src/shared/moves.ts'
import { Coach } from '../src/shared/coach.ts'
import { confirmPlan } from '../src/shared/plan.ts'
import { samplePlan, workoutPlan } from '../src/shared/sample.ts'
import drawn from './fixtures/figure-moves.json' with { type: 'json' }
import real from './fixtures/real-moves.json' with { type: 'json' }

const rad = (d: number) => (d * Math.PI) / 180
const blank = (): Point[] => Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.95 }))
const put = (ps: Point[], left: number, x: number, y: number) => { for (const i of [left, left + 1]) ps[i] = { x, y, visibility: 0.95 } }

interface Pose { knee?: number; lean?: number; heel?: number }
/** A side-on stick figure, feet on the floor. `heel` is lift as a share of the shin. */
function standing({ knee = 175, lean = 5, heel = 0 }: Pose): Point[] {
  const ps = blank()
  const shin = 0.22, thigh = 0.22, trunk = 0.28
  const bend = 180 - knee
  const ankle = { x: 0.5, y: 0.9 - heel * shin }
  const k = { x: ankle.x + shin * Math.sin(rad(bend * 0.4)), y: ankle.y - shin * Math.cos(rad(bend * 0.4)) }
  const hip = { x: k.x - thigh * Math.sin(rad(bend * 0.6)), y: k.y - thigh * Math.cos(rad(bend * 0.6)) }
  put(ps, 27, ankle.x, ankle.y); put(ps, 25, k.x, k.y); put(ps, 23, hip.x, hip.y)
  put(ps, 11, hip.x + trunk * Math.sin(rad(lean)), hip.y - trunk * Math.cos(rad(lean)))
  put(ps, 29, 0.48, 0.92 - heel * shin); put(ps, 31, 0.58, 0.93)
  return ps
}
function plank({ elbow = 170, hips = 0 }: { elbow?: number; hips?: number }): Point[] {
  const ps = blank()
  const arm = 0.13, half = rad((180 - elbow) / 2)
  const shoulder = { x: 0.3, y: 0.8 - 2 * arm * Math.cos(half) }
  put(ps, 15, 0.3, 0.8); put(ps, 13, 0.3 + arm * Math.sin(half), 0.8 - arm * Math.cos(half)); put(ps, 11, shoulder.x, shoulder.y)
  put(ps, 25, 0.7, 0.75); put(ps, 23, 0.52, (shoulder.y + 0.75) / 2 + 0.02 + hips * 0.42)
  return ps
}
/** 12 pictures a second, as a phone would manage. Runs `n` repetitions and stands still between them. */
function reps(tr: FormTracker, n: number, pose: (depth: number) => Point[], { ms = 2600, from = 0, mayCue = true } = {}) {
  let t = from, count = 0
  const cues: Cue[] = [], step = 80
  const feed = (depth: number) => { const r = tr.frame(pose(depth), 1, t, mayCue); if (r.rep) count++; if (r.cue) cues.push(r.cue); t += step }
  for (let i = 0; i < 8; i++) feed(0)
  for (let r = 0; r < n; r++) {
    for (let at = 0; at < ms; at += step) feed(Math.sin((at / ms) * Math.PI))
    for (let i = 0; i < 8; i++) feed(0)
  }
  return { count, cues, t }
}
const squat = (over: { depth?: number; lean?: number; heel?: number } = {}) => (d: number) =>
  standing({ knee: 175 - (over.depth ?? 85) * d, lean: 5 + (over.lean ?? 35) * d, heel: (over.heel ?? 0) * d })

describe('which exercises the camera is offered for', () => {
  it.each([['Squats', 'squat'], ['Bodyweight squat', 'squat'], ['स्क्वाट', 'squat'], ['स्क्वाट्स', 'squat'], ['Reverse lunges', 'lunge'], ['Push-ups', 'pushup'], ['Knee push up', 'pushup'],
    ['Wall squat', null], ['Single-leg squat', null], ['Squat jumps', null], ['Side lunges', null], ['Wall push-ups', null], ['Heel slides', null], ['', null]])('%s', (name, move) => expect(moveOf(name)).toBe(move))
  it('is offered for our own drawings, with holds too, and lunges only with ?debug=1', () => {
    expect(samplePlan().exercises.map((e) => cameraMove(e))).toEqual(['knee_extension', 'heel_slide', null])
    const [sq, lu] = workoutPlan().exercises
    expect([cameraMove(sq!), cameraMove(lu!), cameraMove(lu!, true), cameraMove({ ...sq!, hold_seconds: 5 })]).toEqual(['squat', null, 'lunge', 'squat'])
  })
  it('does not judge by our drawing when the user said it is not their exercise', () => {
    expect(samplePlan().exercises.map((e) => cameraMove(e, false, false))).toEqual([null, null, null])
  })
  it.each([['Quad set', 'right'], ['Cat camel', 'both'], ['Pelvic tilt', 'both']] as const)('%s hardly shows, or not reliably, so the camera is only a mirror', (name, side) => {
    const e = { ...samplePlan().exercises[0]!, name, side, instruction_text: null, precautions_text: null, source_text: null }
    expect(moveFor(e)).not.toBeNull()
    expect(cameraMove(e)).toBeNull()
  })
  it.each([['Seated heel raises', 'both', 'heel_raise'], ['Standing calf raises', 'both', 'calf_raise'], ['Ankle pumps', 'both', 'ankle_pump'], ['Neck rotation', null, 'neck_turn']] as const)('%s drifts too much in the picture: a mirror, and followed only with ?debug=1', (name, side, move) => {
    const e = { ...samplePlan().exercises[0]!, name, side, instruction_text: null, precautions_text: null, source_text: null }
    expect([cameraMove(e), cameraMove(e, true)]).toEqual([null, move])
  })
  it('follows 15 of the drawn exercises', () => {
    const all = LIBRARY.filter((m) => cameraMove({ ...samplePlan().exercises[0]!, name: m.name, side: m.side, instruction_text: null, precautions_text: null, source_text: null }))
    expect(all).toHaveLength(15)
  })
  it('is not offered where body points show too little: shoulder blade squeeze', () => {
    const name = 'Shoulder blade squeeze'
    for (const side of ['left', 'both', null] as const) expect(cameraMove({ ...samplePlan().exercises[0]!, name, side, instruction_text: null, precautions_text: null, source_text: null })).toBeNull()
  })
})

describe('squats', () => {
  it('counts good ones and says nothing', () => expect(reps(new FormTracker('squat'), 10, squat())).toMatchObject({ count: 10, cues: [] }))
  it('does not count small dips', () => expect(reps(new FormTracker('squat'), 5, squat({ depth: 30 })).count).toBe(0))
  it.each([['heels', squat({ heel: 0.45 }), 2600], ['lean', squat({ lean: 70 }), 2600], ['fast', squat(), 900]] as const)('notices %s', (cue, pose, ms) => {
    const r = reps(new FormTracker('squat'), 5, pose, { ms })
    expect(new Set(r.cues)).toEqual(new Set([cue]))
    expect(r.count).toBe(5)
  })
  it('compares depth only with the user’s own first ones', () => {
    const tr = new FormTracker('squat')
    const a = reps(tr, 4, squat({ depth: 95 }))
    expect(reps(tr, 3, squat({ depth: 60 }), { from: a.t }).cues).toEqual(['shallow'])
    expect(reps(new FormTracker('squat'), 8, squat({ depth: 60 })).cues).toEqual([])
  })
  it('says it while the first wrong repetition is still going on, then changes the advice, and then leaves it', () => {
    const coach = new Coach(), tr = new FormTracker('squat', null, undefined, coach), bad = squat({ heel: 0.45 })
    let t = 0
    for (; t < 640; t += 80) tr.frame(bad(0), 1, t)
    const seen = Array.from({ length: 32 }, (_, i) => tr.frame(bad(Math.sin((i / 32) * Math.PI)), 1, (t += 80)))
    const at = seen.findIndex((s) => s.cue === 'heels')
    expect(at).toBeGreaterThan(0)
    expect(at).toBeLessThan(20) // before standing up again
    expect(seen[at]!.live).toBe('heels')
    const steps = [seen[at]!.step]
    // Twelve more, all with the same mistake.
    for (let i = 0; i < 12 * 40; i++) { const r = tr.frame(bad(Math.max(0, Math.sin((i / 40) * 2 * Math.PI))), 1, (t += 80)); if (r.cue) { expect(r.cue).toBe('heels'); steps.push(r.step) } }
    expect(steps).toEqual(['short', 'again', 'easier', 'rest'])
    expect([coach.between(), coach.between()]).toEqual(['heels', null])
  })
  it('thanks the user once when it has been put right', () => {
    const tr = new FormTracker('squat')
    const a = reps(tr, 2, squat({ heel: 0.45 }))
    expect(reps(tr, 4, squat(), { from: a.t }).cues).toEqual(['better'])
  })
  it('one wild picture is not a mistake', () => {
    const tr = new FormTracker('squat')
    const out = Array.from({ length: 40 }, (_, i) => tr.frame(i === 20 ? squat({ lean: 80 })(1) : squat()(0), 1, i * 80))
    expect(out.some((s) => s.cue || s.live || s.rep)).toBe(false)
  })
  it('shows it on the screen even while someone is speaking', () => {
    const tr = new FormTracker('squat'), lives = new Set<unknown>()
    for (let i = 0; i < 48; i++) lives.add(tr.frame(squat({ heel: 0.45 })(i < 8 ? 0 : Math.max(0, Math.sin((i - 8) / 10))), 1, i * 80, false).live)
    expect(lives.has('heels')).toBe(true)
  })
  it('judges nothing it cannot see, and asks once to be shown more', () => {
    const hide = (d: number) => squat({ heel: 0.3, lean: 80 })(d).map((p, i) => (i >= 27 ? { ...p, visibility: 0.2 } : p))
    expect(reps(new FormTracker('squat'), 5, hide)).toMatchObject({ count: 0, cues: ['not_seen'] })
    const tr = new FormTracker('squat')
    expect(Array.from({ length: 60 }, (_, i) => tr.frame(null, 1, i * 100).cue).filter(Boolean)).toEqual(['not_seen'])
  })
  it('asks a user facing the camera to turn', () => {
    const front = (d: number) => squat()(d).map((p, i) => (i === 11 ? { ...p, x: p.x - 0.12 } : i === 12 ? { ...p, x: p.x + 0.12 } : p))
    expect(reps(new FormTracker('squat'), 3, front)).toMatchObject({ count: 0, cues: ['sideways'] })
  })
  it('does not join two halves of a repetition across a gap', () => {
    const tr = new FormTracker('squat')
    for (let i = 0; i < 5; i++) tr.frame(squat()(0), 1, i * 80)
    for (let i = 5; i < 10; i++) tr.frame(squat()(1), 1, i * 80)
    expect([0, 1, 2].some((i) => tr.frame(squat()(0), 1, 5000 + i * 80).rep)).toBe(false)
  })
})

// Body points MediaPipe found in two public-domain videos, "Muscle Strengthening at Home" on Wikimedia Commons. No pictures.
describe('a real person', () => {
  const replay = (move: 'squat' | 'pushup') => {
    const { aspect, joints, frames } = real[move], tr = new FormTracker(move)
    let count = 0
    const cues: Cue[] = []
    for (const [t, ...v] of frames) {
      const ps = blank()
      joints.forEach((j, i) => { ps[j] = { x: v[i * 3]!, y: v[i * 3 + 1]!, visibility: v[i * 3 + 2]! } })
      const r = tr.frame(ps, aspect, t!)
      if (r.rep) count++
      if (r.cue) cues.push(r.cue)
    }
    return { count, cues: [...new Set(cues)] }
  }
  it('half squats at an angle to the camera: counted, asked to turn, form not judged', () => expect(replay('squat')).toEqual({ count: 5, cues: ['sideways'] }))
  it('knee push-ups: counted, nothing to say', () => expect(replay('pushup')).toEqual({ count: 3, cues: [] }))
})

// The same rules, on what MediaPipe saw in our figures doing each movement correctly.
describe.each(Object.entries(drawn.moves))('%s', (name, frames) => {
  const [, move, side] = name.split(' ') as [string, Move, 'right' | 'both']
  type Change = (p: Point[], share: number) => void
  /** `step` is the time between frames: 160 ms is slow and correct. */
  const play = (step: number, change: Change = () => {}, cycles = 4) => {
    const tr = new FormTracker(move, side), cues: Cue[] = [], views = new Set<string>()
    let count = 0, t = 0
    // They stand still for a moment first, as people do.
    const all = [...Array<(typeof frames)[number]>(Math.ceil(1700 / step)).fill(frames[0]!), ...Array.from({ length: cycles }, () => frames).flat()]
    all.forEach((v, n) => {
      const i = (n - (all.length - cycles * frames.length) + frames.length) % frames.length
      const ps = blank()
      drawn.joints.forEach((j, k) => { ps[j] = { x: v[k * 3]!, y: v[k * 3 + 1]!, visibility: v[k * 3 + 2]! } })
      change(ps, i / frames.length)
      const r = tr.frame(ps, drawn.aspect, (t += step))
      if (r.rep) count++
      if (r.cue) cues.push(r.cue)
      views.add(r.view)
    })
    return { count, cues: [...new Set(cues)], views: [...views] }
  }
  it('slow and correct: counted, nothing to say', () => expect(play(160)).toEqual({ count: 4, cues: [], views: ['ok'] }))
  it('hurried: asked at once to take more time', () => expect(play(36, undefined, 8).cues).toContain('fast'))
  it('one wild picture is not a repetition', () => {
    const tr = new FormTracker(move, side)
    const out = Array.from({ length: 40 }, (_, i) => {
      const v = frames[i === 20 ? 15 : 0]!, ps = blank()
      drawn.joints.forEach((j, k) => { ps[j] = { x: v[k * 3]!, y: v[k * 3 + 1]!, visibility: 1 } })
      return tr.frame(ps, drawn.aspect, i * 150)
    })
    expect(out.some((s) => s.rep || s.cue)).toBe(false)
  })
  it('a minute of somebody sitting or standing still counts nothing, however much the reading shakes', () => {
    // Shaking of about half a percent of the picture, slow swaying, and now and then one wild picture.
    let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5 }
    for (const wild of [false, true]) {
      const tr = new FormTracker(move, side), cues = new Set<unknown>()
      let count = 0
      for (let n = 0; n < 750; n++) {
        const v = frames[wild && n % 90 === 45 ? 15 : 0]!, ps = blank(), sway = 0.004 * Math.sin(n / 25)
        const put = (x: number, y: number) => ({ x: x + sway + 0.01 * rnd(), y: y + 0.01 * rnd(), visibility: 0.95 })
        drawn.joints.forEach((j, k) => { ps[j] = put(v[k * 3]!, v[k * 3 + 1]!) })
        const r = tr.frame(ps, drawn.aspect, n * 80)
        if (r.rep) count++
        if (r.cue) cues.add(r.cue)
      }
      expect([wild, count]).toEqual([wild, 0])
    }
  })
  it('walking into place is not a repetition', () => {
    const tr = new FormTracker(move, side)
    let count = 0
    // Comes in half way through the movement, passes rest without staying, and only then settles.
    ;[...Array.from({ length: 6 }, () => 15), 1, 0, ...Array.from({ length: 4 }, () => 15), ...Array.from({ length: 12 }, () => 0)].forEach((f, n) => {
      const v = frames[f]!, ps = blank()
      drawn.joints.forEach((j, k) => { ps[j] = { x: v[k * 3]!, y: v[k * 3 + 1]!, visibility: 0.95 } })
      if (tr.frame(ps, drawn.aspect, n * 90).rep) count++
    })
    expect(count).toBe(0)
  })
  it('standing still is not a repetition', () => expect(new Set(Array.from({ length: 50 }, (_, i) => {
    const ps = blank(); drawn.joints.forEach((j, k) => { ps[j] = { x: frames[0]![k * 3]!, y: frames[0]![k * 3 + 1]!, visibility: 1 } })
    const r = tracker.frame(ps, drawn.aspect, i * 80); return `${r.rep} ${r.cue}`
  }))).toEqual(new Set(['false null'])))
  const tracker = new FormTracker(move, side)
  /** Bends the upper body over by moving everything above the hips. */
  const lean = (by: number): Change => (ps, s) => { if (s > 0.2 && s < 0.6) for (let i = 0; i <= 16; i++) ps[i]!.x += by }
  if (['knee_raise', 'hip_extension', 'hip_abduction', 'hamstring_curl', 'arm_raise', 'calf_raise'].includes(move)) {
    it('leaning: asked to stay tall', () => expect(play(160, lean(move === 'hip_abduction' ? 0.08 : 0.12)).cues).toContain('upright'))
  }
  if (move === 'neck_turn') {
    it('shoulders turning too: asked to turn only the head', () => expect(play(160, (ps, s) => {
      if (s < 0.25 || s > 0.55) return
      const mid = (ps[11]!.x + ps[12]!.x) / 2
      for (const i of [11, 12]) ps[i]!.x = mid + (ps[i]!.x - mid) * 0.6
    }).cues).toContain('shoulders'))
    it('side-on: asked to face the camera', () => expect(play(160, (ps) => { for (const i of [11, 12]) ps[i]!.x = ps[0]!.x + (ps[i]!.x - ps[0]!.x) * 0.15 }).cues).toEqual(['face_me']))
    it('needs only the head and shoulders', () => expect(play(160, (ps) => { for (let i = 13; i < 33; i++) ps[i]!.visibility = 0 }).count).toBe(4))
  }
  if (move === 'arm_raise') it('bent elbow is noticed', () => expect(play(160, (ps, s) => { if (s > 0.2 && s < 0.6) for (const [e, w] of [[13, 15], [14, 16]] as const) { ps[w]!.x = ps[e]!.x + 0.07; ps[w]!.y = ps[e]!.y } }).cues).toContain('elbow'))
})

describe('lunges and push-ups', () => {
  it('lunge: counts when both knees bend, not a step', () => {
    expect(reps(new FormTracker('lunge'), 5, squat({ lean: 10 }))).toMatchObject({ count: 5, cues: [] })
    const step = (d: number) => { const p = squat({ lean: 5 })(d), s = standing({}); for (const i of [25, 27]) p[i] = { ...s[i]!, x: s[i]!.x + p[23]!.x - s[23]!.x }; return p }
    expect(reps(new FormTracker('lunge'), 5, step).count).toBe(0)
  })
  it.each([[0, []], [0.16, ['hips_low']], [-0.24, ['hips_high']]] as const)('push-up with hips off by %s', (hips, cues) => {
    const r = reps(new FormTracker('pushup'), 4, (d) => plank({ elbow: 170 - 85 * d, hips }))
    expect(r.count).toBe(4)
    expect([...new Set(r.cues)]).toEqual(cues)
  })
  it('push-up: standing with bent arms is not one', () => {
    const arms = (d: number) => { const p = standing({}), q = plank({ elbow: 170 - 85 * d }); for (const i of [13, 14, 15, 16]) p[i] = { ...q[i]!, x: q[i]!.x - q[11]!.x + p[11]!.x, y: q[i]!.y - q[11]!.y + p[11]!.y }; return p }
    expect(reps(new FormTracker('pushup'), 4, arms).count).toBe(0)
  })
})

describe('the camera inside a session', () => {
  const run = (s: Session, ...evs: SessionEvent[]) => evs.reduce((x, e) => reduce(x, e, 0), s)
  const say = (intent: 'resume' | 'pause' | 'pain_or_problem' | 'possible_pain' | 'completed' | 'stop'): SessionEvent => ({ type: 'INTENT', intent, via: 'voice' })
  const rep: SessionEvent = { type: 'CAMERA_REP' }, heels: SessionEvent = { type: 'CAMERA_CUE', cue: 'heels' }
  const begin = () => run(createSession(confirmPlan(workoutPlan(), 1)), { type: 'START' })
  const working = () => run(begin(), say('resume'))

  it('comments on form while exercising', () => {
    expect(run(working(), rep, heels)).toMatchObject({ phase: 'exercising', set: 1, seen: 1, line: { kind: 'cue', cue: 'heels' } })
  })
  it('speaks during a hold only when there is time, and never makes it longer', () => {
    const plan = workoutPlan(); Object.assign(plan.exercises[0]!, { hold_seconds: 10 })
    let s = run(createSession(confirmPlan(plan, 1)), { type: 'START' }, say('resume'))
    s = run(s, { type: 'SPEECH_DONE', seq: s.seq }, { type: 'TICK', ms: 2000 })
    expect(s).toMatchObject({ phase: 'exercising', remaining_ms: 1000 })
    expect(run(s, heels)).toMatchObject({ phase: 'exercising', remaining_ms: 3000, line: { kind: 'cue', cue: 'heels' } })
    s = run(s, { type: 'TICK', ms: 1000 }, { type: 'TICK', ms: 4000 })
    expect(run(s, heels)).toMatchObject({ phase: 'holding', remaining_ms: 6000, line: { kind: 'cue' } })
    const late = run(s, { type: 'TICK', ms: 4000 })
    expect(run(late, heels)).toBe(late)
  })
  it('thanks are not written down as a mistake', () => {
    const s = run(working(), rep, { type: 'CAMERA_CUE', cue: 'better' })
    expect(s.line).toEqual({ kind: 'cue', cue: 'better' })
    expect(summarise(s)[0]!.camera).toEqual({ reps: 1, cues: [] })
  })
  it.each(['pause', 'possible_pain', 'pain_or_problem', 'stop', 'completed'] as const)('does nothing after %s', (i) => {
    const s = run(working(), say(i))
    expect(run(s, rep, heels, { type: 'CAMERA_CUE', cue: 'not_seen' })).toBe(s)
  })
  it('says once in the rest what was never put right, if there is time for it, and makes no rest longer', () => {
    const between: SessionEvent = { type: 'CAMERA_CUE', cue: 'heels', between: true }, rest = (sec: number | null) => { const p = workoutPlan(); p.exercises[0]!.rest_seconds = sec; return run(createSession(confirmPlan(p, 1)), { type: 'START' }, say('resume'), say('completed')) }
    const s = run(rest(30), between)
    expect(s).toMatchObject({ phase: 'resting', remaining_ms: 30_000, line: { kind: 'cue', cue: 'heels' } })
    expect(s.line).not.toHaveProperty('step')
    expect(run(rest(null), between).line).toEqual({ kind: 'cue', cue: 'heels' })
    for (const x of [rest(5), working(), run(rest(30), say('pause')), run(rest(30), say('pain_or_problem')), run(rest(30), say('possible_pain'))]) expect(run(x, between)).toBe(x)
  })
  it('may help with framing before the start, but not judge', () => {
    const s = run(begin(), { type: 'SPEECH_DONE', seq: 1 })
    expect(s.phase).toBe('ready')
    expect(run(s, heels, rep)).toBe(s)
    expect(run(s, { type: 'CAMERA_CUE', cue: 'sideways' })).toMatchObject({ phase: 'ready', line: { kind: 'cue' } })
  })
  it('reports what it counted, apart from what the user reported', () => {
    const s = run(working(), rep, rep, heels, rep, heels, say('pain_or_problem'), say('stop'))
    expect(summarise(s)[0]).toMatchObject({ outcome: 'stopped_pain', camera: { reps: 3, cues: [['heels', 2]] } })
    expect(summarise(s)[1]!.camera).toBeNull()
  })
})

describe('camera check before the counting starts', () => {
  const wide = (ps: Point[]) => ps.map((p, i) => (i === 12 ? { ...p, x: p.x + 0.25 } : p))
  const cut = (ps: Point[]) => ps.map((p, i) => (i >= 27 ? { ...p, y: 1.2 } : p))
  const after = (v: ViewCheck, pose: Point[] | null, from: number, ms = 1000) => { let out = null; for (let t = from; t <= from + ms; t += 80) out = v.frame(pose, 1, t); return out }
  it('says what to put right, then ready', () => {
    const v = new ViewCheck('squat')
    expect(after(v, null, 0)).toBe('not_seen')
    expect(after(v, cut(standing({})), 2000)).toBe('not_seen')
    expect(after(v, wide(standing({})), 4000)).toBe('sideways')
    expect(after(v, standing({}), 6000, 2000)).toBe('ok')
  })
  it('asks to turn when only the depth shows it, and never by a small difference', () => {
    const say = (move: Move, turn: number | null) => { const v = new ViewCheck(move); let out = null; for (let t = 0; t <= 1000; t += 80) out = v.frame(standing({}), 1, t, turn); return out }
    expect([null, 80, 50, 35, 20, 0].map((d) => say('squat', d))).toEqual(['ok', 'ok', 'ok', 'ok', 'sideways', 'sideways'])
  })
  it('the depth never changes what is counted', () => {
    const tr = new FormTracker('squat')
    let t = 0, count = 0
    const feed = (d: number) => { if (tr.frame(squat()(d), 1, (t += 80), true, false, true, 0).rep) count++ }
    for (let i = 0; i < 10; i++) feed(0)
    for (let r = 0; r < 3; r++) { for (let i = 0; i < 33; i++) feed(Math.sin((i / 33) * Math.PI)); for (let i = 0; i < 8; i++) feed(0) }
    expect(count).toBe(3)
  })
  it('does not flicker on one bad picture', () => {
    const v = new ViewCheck('squat')
    after(v, standing({}), 0)
    expect(v.frame(null, 1, 1100)).toBe('ok')
    expect(v.frame(standing({}), 1, 1180)).toBe('ok')
  })
  it('still notices turning while the person is bent', () => {
    const v = new ViewCheck('squat')
    after(v, standing({}), 0)
    after(v, standing({ knee: 100 }), 1100)
    expect(after(v, wide(standing({ knee: 100 })), 2200)).toBe('sideways')
  })
})
