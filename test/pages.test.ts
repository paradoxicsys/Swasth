import { expect, it } from 'vitest'
import { createSession, reduce, suspend, type Session } from '../src/shared/engine.ts'
import { confirmPlan } from '../src/shared/plan.ts'
import { samplePlan } from '../src/shared/sample.ts'
import { ended, keepNow, loadNow, loadPicks, readPage, underWay, type Now } from '../src/web/pages.ts'

const tab = () => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) }, removeItem: (k: string) => { m.delete(k) } } }
const plan = confirmPlan(samplePlan(), 1)
const does = (s: Session, ...evs: Parameters<typeof reduce>[1][]) => evs.reduce((x, e) => reduce(x, e, 5), s)
const say = (intent: 'resume' | 'pain_or_problem' | 'possible_pain' | 'stop') => ({ type: 'INTENT' as const, intent, via: 'touch' as const })
const moving = does(createSession(plan), { type: 'START' }, say('resume'), say('resume'))
const page = (at: string, more = {}) => ({ swasth: { at, index: 0, depth: 2, key: 'a', y: 0, ...more } })
const start = { mic: false, camera: false, figures: [] }

it('returns to the same page after a reload, with the work that was in the tab', () => {
  const t = tab(), now: Now = { plan, start, session: moving, notes: 'x' }
  keepNow(now, t)
  expect(loadNow(t)).toEqual(now)
  for (const at of ['confirm', 'amounts', 'ready', 'session']) expect(readPage(page(at), loadNow(t)).at).toBe(at)
  keepNow(null, t)
  expect(t.m.size).toBe(0)
})
it('fills in details that were added in an update while the page was open', () => {
  const t = tab(), old = JSON.parse(JSON.stringify({ plan, start, session: moving, approved: { plan, figures: [] } }))
  for (const x of [...old.plan.exercises, ...old.session.exercises, ...old.approved.plan.exercises]) for (const f of ['times_per_day', 'days_per_week', 'for_days']) { delete x[f]; delete x.fields[f] }
  keepNow(old, t)
  const now = loadNow(t)
  for (const e of [...now.plan!.exercises, ...now.session!.exercises, ...now.approved!.plan.exercises]) {
    expect(e).toMatchObject({ times_per_day: null, for_days: null, fields: { times_per_day: { status: 'missing' }, days_per_week: { status: 'missing' } } })
    expect([e.name, e.fields.name.status]).not.toContain(undefined)
  }
})
it('goes home when the work is gone or the entry is not ours', () => {
  for (const at of ['confirm', 'amounts', 'ready', 'session', 'summary']) expect(readPage(page(at), {})).toMatchObject({ at: 'setup', depth: 2 })
  for (const at of ['add', 'pick']) expect(readPage(page(at), {}).at).toBe(at) // a reload stays there
  for (const odd of [null, 5, {}, page('nowhere'), page('ready', { index: 'x' })]) expect(readPage(odd, { plan }).at).toBe('setup')
  expect(readPage(page('summary'), { plan, session: moving }).at).toBe('setup')
  const t = tab(); t.setItem('swasth-now', '{'); t.setItem('swasth-picks', '{"a":1}')
  expect([loadNow(t), loadPicks(t)]).toEqual([{}, []])
})
it('opens a sheet that was read before the reload, and never an older plan in its place', () => {
  expect(readPage(page('reading'), { plan, unopened: true })).toMatchObject({ at: 'confirm', depth: 2 })
  for (const now of [{}, { plan }, { plan, unopened: false }, { unopened: true }]) expect(readPage(page('reading'), now).at).toBe('reading')
})
it('takes a cut-off session up again as a pause, at the same exercise and set', () => {
  const s = suspend(moving)
  expect(moving.phase).toBe('exercising')
  expect(s).toMatchObject({ phase: 'paused', index: moving.index, set: moving.set, line: null })
  expect(does(s, say('resume')).phase).toBe('exercising')
  expect(does(s, { type: 'TICK', ms: 60_000 })).toEqual(s)
})
it('never restarts after a pain stop, and still asks an open pain question', () => {
  const hurt = does(moving, say('pain_or_problem'), say('stop'))
  expect([underWay(hurt), ended(hurt)]).toEqual([false, true])
  expect(suspend(hurt)).toEqual(hurt)
  const asked = suspend(does(moving, say('possible_pain')))
  expect(asked.asking_pain).toBe(true)
  expect(does(asked, say('resume'))).toMatchObject({ phase: 'paused', asking_pain: true, line: { kind: 'ask_pain' } })
  // The same for how it feels: taking the session up again does not answer that.
  expect(does(suspend(does(moving, say('pain_or_problem'))), say('resume'))).toMatchObject({ phase: 'paused', ask: 'feel', line: { kind: 'feel' } })
})
