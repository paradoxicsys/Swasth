import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildApp } from '../src/server/app.ts'
import { join, merge, seenIn, mustChoose, nothing, pack, phoneNumber, readKept, unpack, type Kept } from '../src/shared/account.ts'
import { confirmPlan, editField, emptyExercise } from '../src/shared/plan.ts'

const mine = (name: string) => ({ plan: confirmPlan({ source: 'manual', confirmed_at: null, exercises: [editField(emptyExercise('ex1'), 'name', name)] }, 5), figures: [], mic: false, camera: false, at: 6 })
const past = (at: number) => ({ at, sample: false, rows: [{ name: 'Squats', outcome: 'completed' as const }] })
const kept = (x: Partial<Kept>): Kept => ({ ...nothing(), ...x })

it('reads Indian numbers however they are typed, and refuses the rest', () => {
  for (const t of ['९८७६५४३२१०', '\u202a98765 43210\u202c', '+91 098765 43210', '98765 43210', '098765-43210', '919876543210', '+91 98765 43210']) expect(phoneNumber(t), t).toBe('+919876543210')
  expect(phoneNumber('+44 7700 900123')).toBe('+447700900123')
  for (const t of ['', '12345', '1234567890', '98765 4321', '+91 12345 67890', 'abc9876543210', '9876543210@x']) expect(phoneNumber(t), t).toBeNull()
})
describe('putting a phone and an account together', () => {
  it('takes the exercises that changed last, also when that was a removal', () => {
    const a = kept({ mine: mine('Squats'), mineAt: 1 }), b = kept({ mine: mine('Bridge'), mineAt: 2 })
    expect(merge(a, b).mine?.plan.exercises[0]!.name).toBe('Bridge')
    expect(merge(b, a).mine?.plan.exercises[0]!.name).toBe('Bridge')
    expect(merge(kept({ mineAt: 3 }), b).mine).toBeNull()
  })
  it('keeps an exercise added on each of two phones, and brings back nothing that was removed', () => {
    const list = (...names: string[]) => { const m = mine('x'); return { ...m, plan: { ...m.plan, exercises: names.map((n) => editField(emptyExercise(`id-${n}`), 'name', n)) } } }
    const names = (k: Kept) => k.mine?.plan.exercises.map((e) => e.name)
    const seen = seenIn(list('Squats', 'Clamshell'))
    // This phone took Clamshell out and added Bridge. The other one added Heel slides a little earlier.
    const all = merge(kept({ mine: list('Squats', 'Bridge'), mineAt: 9 }), kept({ mine: list('Squats', 'Clamshell', 'Heel slides'), mineAt: 8 }), seen)
    expect(names(all)).toEqual(['Squats', 'Bridge', 'Heel slides']); expect(all.mineAt).toBeGreaterThan(9)
    // Everything removed here, and nothing new there: it stays removed.
    expect(merge(kept({ mineAt: 9 }), kept({ mine: list('Squats'), mineAt: 8 }), seen).mine).toBeNull()
    // The same id was used for two different exercises.
    const twice = merge(kept({ mine: mine('Squats'), mineAt: 2 }), kept({ mine: mine('Bridge'), mineAt: 1 }), [])
    expect(names(twice)).toEqual(['Squats', 'Bridge']); expect(new Set(twice.mine!.plan.exercises.map((e) => e.id)).size).toBe(2)
  })
  it('joins past sessions once each, and a deleted one stays deleted', () => {
    expect(merge(kept({ past: [past(3), past(1)] }), kept({ past: [past(2), past(1)], gone: [3] }))).toMatchObject({ past: [past(2), past(1)], gone: [3] })
  })
  it('asks only when both sides really differ', () => {
    expect(mustChoose(kept({ mine: mine('Squats') }), kept({ mine: mine('Bridge') }))).toBe(true)
    expect(mustChoose(kept({ mine: mine('Squats') }), kept({ mine: mine('Squats') }))).toBe(false)
    expect(mustChoose(nothing(), kept({ mine: mine('Bridge') }))).toBe(false)
  })
  it('never empties an account from an empty phone, and follows the choice at a first login', () => {
    const phone = kept({ mine: mine('Squats'), mineAt: 9 }), account = kept({ mine: mine('Bridge'), mineAt: 2 })
    const name = (k: Kept) => k.mine?.plan.exercises[0]!.name
    expect(name(join(kept({ mineAt: 50 }), account, 99))).toBe('Bridge')
    expect(join(phone, nothing(), 99).mine).toBeNull() // never without being asked
    expect(name(join(phone, nothing(), 99, 'phone'))).toBe('Squats')
    const pasts = join(kept({ past: [past(7)] }), kept({ past: [past(1)] }), 99, 'account').past
    expect(pasts.map((p) => p.at)).toEqual([1])
    expect([name(join(phone, account, 99, 'phone')), name(join(phone, account, 99, 'account'))]).toEqual(['Squats', 'Bridge'])
  })
  it('refuses odd data, and drops only damaged exercises', () => {
    expect(readKept({ past: 'x' })).toBeNull()
    expect(readKept({ ...nothing(), mine: { plan: {} }, past: [past(1)] })).toEqual(kept({ past: [past(1)] }))
  })
})

it('stores the words of the sheet once, and gives them back as they were', () => {
  const k = kept({ mine: mine('Squats'), mineAt: 1 })
  expect(unpack(JSON.parse(JSON.stringify(pack(k))))).toEqual(JSON.parse(JSON.stringify(k)))
  for (const odd of [null, 1, {}, { mine: 1 }, { mine: { plan: { exercises: [null, { fields: 1 }] } } }]) expect(() => unpack(odd)).not.toThrow()
})

describe('two people on one phone', () => {
  const A = 'aaaaaaaa-1111-4111-8111-111111111111', B = 'bbbbbbbb-1111-4111-8111-111111111111'
  let box: Map<string, string>, tab: Map<string, string>, sent: { method: string; url: string; body: any; id?: string }[], loggedIn: string
  beforeEach(() => {
    box = new Map(); sent = []; loggedIn = B; tab = new Map()
    vi.stubGlobal('sessionStorage', { getItem: (k: string) => tab.get(k) ?? null, setItem: (k: string, v: string) => void tab.set(k, v), removeItem: (k: string) => void tab.delete(k) })
    vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k) })
    vi.stubGlobal('fetch', async (url: string, init: any) => {
      sent.push({ id: init.headers['x-swasth-id'], method: init.method, url, body: init.body && JSON.parse(init.body) })
      return new Response(JSON.stringify({ id: loggedIn, name: 'B', data: nothing() }))
    })
    box.set('swasth-account', JSON.stringify({ id: A, name: 'A' }))
    box.set('swasth-exercises', JSON.stringify(mine('Squats')))
    box.set('swasth-history', JSON.stringify({ on: true, past: [past(3)] }))
  })
  afterEach(() => { vi.unstubAllGlobals() })
  const body = { phone: '9876543210', password: 'long enough' }

  it('never puts the first one\'s exercises or sessions in the account of the second', async () => {
    const { enter, settle, hasAccount } = await import('../src/web/account.ts')
    const o = await enter('login', body)
    expect([o.others, o.phone]).toEqual([true, nothing()])
    expect(box.has('swasth-exercises')).toBe(true) // nothing is taken off before they agree
    await settle(o)
    expect(sent.at(-1)).toMatchObject({ method: 'PUT', body: { mine: null, past: [] } })
    expect(box.has('swasth-exercises')).toBe(false)
    expect(box.has('swasth-history')).toBe(false) // not a choice of theirs, so the calendar may still ask
    expect(hasAccount()).toBe('B')
  })
  it('asks before anything without an owner goes into an account', async () => {
    const { enter, settle, unclaimed } = await import('../src/web/account.ts')
    box.delete('swasth-account') // used without an account, or left behind by a deleted one
    const o = await enter('login', body)
    expect(unclaimed(o)).toBe(true)
    await expect(settle(o)).rejects.toThrow()
    expect(sent.some((x) => x.method === 'PUT')).toBe(false)
    await settle(o, 'account')
    expect(sent.at(-1)).toMatchObject({ method: 'PUT', body: { mine: null, past: [] } })
    expect(box.has('swasth-exercises')).toBe(false)
  })
  it('passes the choice to keep sessions on only to the same person, a no as well as a yes', async () => {
    const { enter, settle } = await import('../src/web/account.ts')
    for (const on of [true, false]) for (const pick of ['phone', 'account'] as const) {
      box.delete('swasth-account'); box.set('swasth-exercises', JSON.stringify(mine('Squats'))); box.set('swasth-history', JSON.stringify({ on, past: [] }))
      await settle(await enter('login', body), pick)
      expect(JSON.parse(box.get('swasth-history') ?? 'null')?.on ?? 'undecided').toBe(pick === 'phone' ? on : 'undecided')
    }
  })
  it('takes everything off the phone at a log out without internet, and ends the login later', async () => {
    const { leave, finishLeaving } = await import('../src/web/account.ts')
    const online = globalThis.fetch
    vi.stubGlobal('fetch', async () => { throw new TypeError() })
    expect(await leave(true)).toBe(true)
    expect([box.has('swasth-exercises'), box.has('swasth-account'), box.has('swasth-history')]).toEqual([false, false, false])
    vi.stubGlobal('fetch', online)
    await finishLeaving()
    expect(sent.at(-1)!.url).toBe('/api/account/logout')
    sent = []; await finishLeaving(); expect(sent).toEqual([])
  })
  it('drops a waiting log out once another person has logged in here', async () => {
    const { leave, finishLeaving } = await import('../src/web/account.ts')
    vi.stubGlobal('fetch', async () => { throw new TypeError() })
    await leave(true)
    const tries: string[] = []
    vi.stubGlobal('fetch', async (_url: string, init: any) => { tries.push(init.headers['x-swasth-id']); return new Response(JSON.stringify({ message: 'Log in again.' }), { status: 401 }) })
    await finishLeaving(); await finishLeaving()
    expect(tries).toEqual([A])
  })
  it('does not sync into a login that is not theirs', async () => {
    const { sync } = await import('../src/web/account.ts')
    expect(await sync()).toEqual({ state: 'expired', changed: false })
    expect(sent.map((x) => x.method)).toEqual(['GET'])
  })
  it('says whose account each request is about', async () => {
    const { enter, settle } = await import('../src/web/account.ts')
    await settle(await enter('login', body))
    expect(sent.at(-1)).toMatchObject({ method: 'PUT', id: B })
  })
  it('takes everything off the phone when the account is deleted', async () => {
    const { deleteAccount } = await import('../src/web/account.ts')
    await deleteAccount()
    expect(sent.at(-1)).toMatchObject({ method: 'DELETE', id: A })
    expect([box.has('swasth-exercises'), box.has('swasth-history'), box.has('swasth-account')]).toEqual([false, false, false])
  })
  it('drops unfinished work in a tab whose person has changed, and keeps it for the same one', async () => {
    const { startTab, changedHands } = await import('../src/web/account.ts')
    tab.set('swasth-tab', A); tab.set('swasth-now', '{}')
    startTab()
    expect(tab.has('swasth-now')).toBe(true)
    box.set('swasth-account', JSON.stringify({ id: B, name: 'B' }))
    expect(changedHands()).toBe(true)
    startTab()
    expect([tab.has('swasth-now'), changedHands()]).toEqual([false, false])
    // Logged out elsewhere counts too.
    tab.set('swasth-now', '{}'); box.delete('swasth-account'); startTab()
    expect(tab.has('swasth-now')).toBe(false)
  })
  it('still joins the phone when the same person logs in again', async () => {
    loggedIn = A
    const { enter } = await import('../src/web/account.ts')
    const o = await enter('login', body)
    expect([o.others, o.phone.past.length, o.phone.mine?.plan.exercises[0]!.name]).toEqual([false, 1, 'Squats'])
  })
})

describe('the account server, with Supabase faked', () => {
  const ID = '11111111-1111-4111-8111-111111111111'
  const jwt = `h.${Buffer.from(JSON.stringify({ sub: ID })).toString('base64url')}.s`
  const good = { access_token: jwt, refresh_token: 'r1', expires_in: 3600 }
  let calls: { url: string; method: string; auth?: string; body: any }[]
  let answer: (url: string, method: string) => [number, unknown]
  beforeEach(() => {
    process.env.SUPABASE_URL = 'https://db.test/'; process.env.SUPABASE_API_KEY = 'sb_publishable_x'
    calls = []
    answer = (url, method) => (url.includes('/auth/') ? [200, good] : method === 'GET' ? [200, [{ id: ID, name: 'Asha', data: nothing() }]] : [200, [{}]])
    vi.stubGlobal('fetch', async (url: string, init: any) => {
      calls.push({ url: url.replace('https://db.test', ''), method: init.method, auth: init.headers.authorization, body: init.body && JSON.parse(init.body) })
      const [status, body] = answer(url, init.method)
      return new Response(JSON.stringify(body), { status })
    })
  })
  afterEach(() => { vi.unstubAllGlobals(); delete process.env.SUPABASE_URL; delete process.env.SUPABASE_API_KEY })
  const post = (url: string, payload: object, ip = '1.1.1.1') => ({ method: 'POST' as const, url: `/api/account/${url}`, payload, remoteAddress: ip })
  const asha = { name: ' Asha ', phone: '98765 43210', password: 'long enough' }
  const cookies = `swasth_a=${jwt}; swasth_r=r1`

  it('is off without keys, and the app says so', async () => {
    delete process.env.SUPABASE_API_KEY
    const app = await buildApp()
    expect((await app.inject('/api/health')).json().accounts).toBe(false)
    expect((await app.inject(post('login', asha))).statusCode).toBe(503)
  })
  it('signs up, and keeps the login where page scripts cannot read it', async () => {
    const r = await (await buildApp()).inject(post('signup', asha))
    expect(r.json()).toEqual({ id: ID, name: 'Asha', data: nothing() })
    expect(r.body).not.toContain(jwt)
    for (const c of r.headers['set-cookie'] as string[]) expect(c).toMatch(/Path=\/api\/account; HttpOnly; SameSite=Strict/)
    expect(calls[0]!.body.email).toBe('919876543210@swasth.invalid')
    expect(calls[1]).toMatchObject({ auth: `Bearer ${jwt}`, body: { id: ID, name: 'Asha' } })
  })
  it('explains what the user can fix, and never which part of a login was wrong', async () => {
    const app = await buildApp()
    expect((await app.inject(post('signup', { ...asha, phone: '123' }))).json().message).toBe('Check the phone number.')
    expect((await app.inject(post('signup', { ...asha, password: 'short' }))).statusCode).toBe(400)
    expect(calls).toHaveLength(0)
    answer = () => [422, { error_code: 'user_already_exists' }]
    expect((await app.inject(post('signup', asha))).statusCode).toBe(409)
    answer = () => [400, { error_code: 'invalid_credentials' }]
    expect((await app.inject(post('login', asha))).json().message).toBe('The number or password is not right.')
  })
  it('does not pretend to have signed up when Supabase waits for an email', async () => {
    answer = () => [200, { id: ID }]
    const r = await (await buildApp()).inject(post('signup', asha))
    expect([r.statusCode, r.headers['set-cookie']]).toEqual([502, undefined])
  })
  it('slows down guessing for one number, even from many connections', async () => {
    const app = await buildApp(), phone = '9000000001'
    answer = () => [400, {}]
    for (let i = 0; i < 8; i++) expect((await app.inject(post('login', { phone, password: 'x' }, `2.2.2.${i}`))).statusCode).toBe(401)
    expect((await app.inject(post('login', { phone: '+91 90000 00001', password: 'x' }, '3.3.3.3'))).statusCode).toBe(429)
  })
  it('renews an old login, and asks again when it cannot', async () => {
    const app = await buildApp()
    const r = await app.inject({ url: '/api/account', headers: { cookie: 'swasth_r=r1', 'x-swasth-id': ID } })
    expect([r.json().name, calls[0]!.url]).toEqual(['Asha', '/auth/v1/token?grant_type=refresh_token'])
    answer = () => [400, {}]
    expect((await app.inject({ url: '/api/account', headers: { cookie: 'swasth_r=old' } })).statusCode).toBe(401)
    answer = () => [503, {}]
    const down = await app.inject({ url: '/api/account', headers: { cookie: 'swasth_r=r1', 'x-swasth-id': ID } })
    expect([down.statusCode, down.headers['set-cookie']]).toEqual([502, undefined])
    expect((await app.inject('/api/account')).statusCode).toBe(401)
  })
  it('saves only checked data, and notices when nothing was saved', async () => {
    const app = await buildApp(), put = (payload: object) => app.inject({ method: 'PUT', url: '/api/account', headers: { cookie: cookies, 'x-swasth-id': ID }, payload })
    expect((await put({ hack: 1 })).statusCode).toBe(400)
    expect(calls).toHaveLength(0)
    expect((await put(kept({ mine: mine('Squats'), mineAt: 4 }))).statusCode).toBe(200)
    expect(calls[0]!.url).toBe(`/rest/v1/profiles?id=eq.${ID}`)
    answer = () => [200, []]
    expect((await put(nothing())).statusCode).toBe(502)
  })
  it('saves a long Hindi plan whole, in far less room than the database allows', async () => {
    const app = await buildApp(), long = 'धीरे-धीरे घुटना सीधा कीजिए और रुकिए। '.repeat(20)
    const m = mine('Squats'), one = m.plan.exercises[0]!
    const fields = Object.fromEntries(Object.entries(one.fields).map(([f, x]) => [f, { ...x, source_text: long }])) as typeof one.fields
    m.plan.exercises = Array.from({ length: 30 }, (_, i) => ({ ...one, id: `e${i}`, source_text: long, fields }))
    const data = kept({ mine: m, mineAt: 4 })
    expect(JSON.stringify(data).length).toBeGreaterThan(64 * 1024)
    expect((await app.inject({ method: 'PUT', url: '/api/account', headers: { cookie: cookies, 'x-swasth-id': ID }, payload: data })).statusCode).toBe(200)
    const stored = calls.at(-1)!.body.data
    expect(Buffer.byteLength(JSON.stringify(stored))).toBeLessThan(150_000)
    answer = (_url, method) => (method === 'GET' ? [200, [{ id: ID, name: 'Asha', data: stored }]] : [400, { code: '23514' }])
    expect((await app.inject({ url: '/api/account', headers: { cookie: cookies, 'x-swasth-id': ID } })).json().data).toEqual(JSON.parse(JSON.stringify(data)))
    const full = await app.inject({ method: 'PUT', url: '/api/account', headers: { cookie: cookies, 'x-swasth-id': ID }, payload: data })
    expect([full.statusCode, full.json().message]).toEqual([413, expect.stringContaining('too much to save')])
  })
  it('does nothing for a page that shows somebody else', async () => {
    const app = await buildApp(), other = '22222222-2222-4222-8222-222222222222'
    for (const id of [other, undefined]) for (const [method, url] of [['GET', ''], ['PUT', ''], ['DELETE', ''], ['POST', '/logout']] as const) {
      const r = await app.inject({ method, url: `/api/account${url}`, headers: { cookie: cookies, ...(id && { 'x-swasth-id': id }) }, ...(method === 'PUT' && { payload: nothing() }) })
      expect([r.statusCode, r.headers['set-cookie']], `${method} ${id}`).toEqual([401, undefined])
    }
    expect(calls).toHaveLength(0)
  })
  it('never passes on a row of somebody else, even if the database gave one', async () => {
    answer = (_url, method) => (method === 'GET' ? [200, [{ id: '22222222-2222-4222-8222-222222222222', name: 'Bela', data: kept({ past: [past(1)] }) }]] : [201, null])
    const r = await (await buildApp()).inject({ url: '/api/account', headers: { cookie: cookies, 'x-swasth-id': ID } })
    expect(r.body).not.toContain('Bela')
    expect(r.json().data.past).toEqual([])
    expect(calls[0]!.url).toContain(`id=eq.${ID}`)
  })
  it('never calls an account empty when it cannot read it', async () => {
    for (const data of [{ ...nothing(), mine: { plan: 'from a newer version' } }, { past: 1 }]) {
      answer = () => [200, [{ id: ID, name: 'Asha', data }]]
      expect((await (await buildApp()).inject({ url: '/api/account', headers: { cookie: cookies, 'x-swasth-id': ID } })).statusCode).toBe(500)
    }
  })
  it('repairs an account whose first save was cut off', async () => {
    answer = (url, method) => (url.includes('/auth/') ? [200, good] : method === 'GET' ? [200, []] : [201, null])
    const r = await (await buildApp()).inject(post('login', { phone: '9000000002', password: 'x' }))
    expect(r.json()).toEqual({ id: ID, name: 'Swasth', data: nothing() })
    expect(calls.at(-1)).toMatchObject({ method: 'POST', body: { id: ID, name: 'Swasth' } })
  })
  it('logs out and deletes, and takes the login off the phone', async () => {
    const app = await buildApp()
    for (const [method, url, last] of [['POST', '/api/account/logout', '/auth/v1/logout?scope=local'], ['DELETE', '/api/account', '/rest/v1/rpc/delete_me']] as const) {
      const r = await app.inject({ method, url, headers: { cookie: cookies, 'x-swasth-id': ID } })
      expect([r.statusCode, calls.at(-1)!.url]).toEqual([200, last])
      expect((r.headers['set-cookie'] as string[]).every((c) => c.includes('Max-Age=0'))).toBe(true)
    }
    answer = () => [500, {}]
    const failed = await app.inject({ method: 'DELETE', url: '/api/account', headers: { cookie: cookies, 'x-swasth-id': ID } })
    expect([failed.statusCode, failed.headers['set-cookie']]).toEqual([502, undefined])
  })
})
