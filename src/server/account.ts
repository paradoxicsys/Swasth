import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { z } from 'zod'
import { MIN_PASSWORD, nothing, pack, phoneNumber, readAccount, readKept, unpack, type Kept } from '../shared/account.ts'

// The browser never talks to Supabase. This server passes each person's own login on, and the database rules
// in db/setup.sql decide what that person may reach. No key here can read anyone else's row.
const config = () => {
  const url = process.env.SUPABASE_URL?.replace(/\/+$/, ''), key = process.env.SUPABASE_API_KEY
  return url && key ? { url, key } : null
}
export const accounts = () => !!config()

class AccountError extends Error { constructor(readonly status: number, message: string) { super(message) } }
const FULL = 'There is too much to save in the account. Your exercises are still on this phone.'
const DOWN = 'Accounts are not reachable now. Your exercises are still on this phone.'

async function call(path: string, init: { method: string; token?: string; body?: unknown; prefer?: string }) {
  const c = config()
  if (!c) throw new AccountError(503, 'Accounts are not set up on this server.')
  const res = await fetch(c.url + path, {
    method: init.method, signal: AbortSignal.timeout(10_000),
    headers: { apikey: c.key, 'content-type': 'application/json', ...(init.token && { authorization: `Bearer ${init.token}` }), ...(init.prefer && { prefer: init.prefer }) },
    ...(init.body !== undefined && { body: JSON.stringify(init.body) }),
  }).catch(() => { throw new AccountError(502, DOWN) })
  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null
  return { ok: res.ok, status: res.status, body, code: String(body?.error_code ?? body?.code ?? '') }
}

/** The number is only a login name here: nobody has proved it is theirs, so it is never used to find a person. */
const login = (phone: string) => `${phone.slice(1)}@swasth.invalid`

const ACCESS = 'swasth_a', REFRESH = 'swasth_r', DAYS_30 = 30 * 86_400
const cookie = (name: string, value: string, age: number) => `${name}=${value}; Path=/api/account; HttpOnly; SameSite=Strict; Max-Age=${age}${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`
const read = (req: FastifyRequest, name: string) => req.headers.cookie?.split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1)
const session = z.object({ access_token: z.string().min(1), refresh_token: z.string().min(1), expires_in: z.number() })
function remember(reply: FastifyReply, body: unknown): string {
  const s = session.parse(body)
  reply.header('set-cookie', [cookie(ACCESS, s.access_token, Math.max(0, s.expires_in - 60)), cookie(REFRESH, s.refresh_token, DAYS_30)])
  return s.access_token
}
const forget = (reply: FastifyReply) => reply.header('set-cookie', [cookie(ACCESS, '', 0), cookie(REFRESH, '', 0)])

async function token(req: FastifyRequest, reply: FastifyReply): Promise<string> {
  const now = read(req, ACCESS)
  if (now) return now
  const old = read(req, REFRESH)
  if (old) {
    const r = await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: old } })
    if (r.ok) return remember(reply, r.body)
    if (r.status >= 500 || r.status === 429) throw new AccountError(502, DOWN)
    forget(reply)
  }
  throw new AccountError(401, 'Log in again.')
}
/** Only to name the row. The database checks the signature and refuses any other id. */
const claims = z.object({ sub: z.string().uuid(), user_metadata: z.object({ name: z.string().max(60).optional() }).optional() })
const claimsIn = (jwt: string) => { try { return claims.parse(JSON.parse(Buffer.from(jwt.split('.')[1]!, 'base64url').toString())) } catch { throw new AccountError(401, 'Log in again.') } }

/**
 * The page says whose account it is showing. The cookies are shared by every tab, so another person may have logged in
 * since, and then this page may not read, change or delete what is theirs.
 */
function own(req: FastifyRequest, t: string): string {
  if (req.headers['x-swasth-id'] !== claimsIn(t).sub) throw new AccountError(401, 'Log in again.')
  return t
}

// Guessing passwords must be slow, for one number and for one connection.
const tries = new Map<string, number>()
setInterval(() => tries.clear(), 10 * 60_000).unref()
function slow(...keys: string[]) {
  for (const k of keys) {
    const n = (tries.get(k) ?? 0) + 1
    tries.set(k, n)
    if (n > (k.startsWith('ip:') ? 30 : 8)) throw new AccountError(429, 'Too many tries. Wait ten minutes and try again.')
  }
}

const who = z.object({ phone: z.string().max(30), password: z.string().max(200) })
const named = (v: string) => { const p = phoneNumber(v); if (!p) throw new AccountError(400, 'Check the phone number.'); return p }
const name = z.string().trim().min(1).max(60)

export async function accountRoutes(app: FastifyInstance) {
  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof AccountError) return reply.code(err.status).send({ message: err.message })
    if (err instanceof z.ZodError) return reply.code(400).send({ message: 'That request was not valid.' })
    if ((err as { statusCode?: number }).statusCode === 413) return reply.code(413).send({ message: FULL })
    // Never the body: it can hold a password.
    console.error(JSON.stringify({ account_failed: (err as Error).name }))
    return reply.code(500).send({ message: DOWN })
  })
  const load = async (t: string) => {
    // The database rules already return only this person's row. It is asked for by name and checked, so a mistake in them shows nobody else's.
    const id = claimsIn(t).sub
    const r = await call(`/rest/v1/profiles?select=id,name,data&id=eq.${id}`, { method: 'GET', token: t })
    if (r.status === 401) throw new AccountError(401, 'Log in again.')
    if (!r.ok) throw new AccountError(502, DOWN)
    return (r.body as unknown as { id: string; name: string; data: unknown }[] | null)?.find((row) => row.id === id) ?? null
  }
  const save = async (t: string, given: { name?: string; data: Kept }) => {
    const id = claimsIn(t).sub, row = { ...given, data: pack(given.data) }
    const r = row.name
      ? await call('/rest/v1/profiles?on_conflict=id', { method: 'POST', token: t, prefer: 'resolution=merge-duplicates,return=minimal', body: { id, ...row, updated_at: new Date().toISOString() } })
      : await call(`/rest/v1/profiles?id=eq.${id}`, { method: 'PATCH', token: t, prefer: 'return=representation', body: { data: row.data, updated_at: new Date().toISOString() } })
    if (r.status === 401) throw new AccountError(401, 'Log in again.')
    // The database has its own limit on the size of a row.
    if (r.code === '23514') throw new AccountError(413, FULL)
    // An update that touched no row looks like success, and would lose the user's changes silently.
    if (!r.ok || (!row.name && !(r.body as unknown as unknown[] | null)?.length)) throw new AccountError(502, DOWN)
  }

  const open = async (t: string) => {
    const row = await load(t)
    const id = claimsIn(t).sub
    if (row) {
      const data = readAccount(unpack(row.data))
      // Called empty, it would be written over at the next save.
      if (!data) throw new AccountError(500, 'Your account could not be read. Nothing in it was changed.')
      return { id, name: row.name, data }
    }
    // The sign-up was cut off before its row was written.
    const name = claimsIn(t).user_metadata?.name?.trim() || 'Swasth'
    await save(t, { name, data: nothing() })
    return { id, name, data: nothing() }
  }

  app.post('/api/account/signup', async (req, reply) => {
    const b = who.extend({ name }).parse(req.body), phone = named(b.phone)
    if (b.password.length < MIN_PASSWORD) throw new AccountError(400, `Use at least ${MIN_PASSWORD} characters for the password.`)
    slow(`ip:${req.ip}`)
    const r = await call('/auth/v1/signup', { method: 'POST', body: { email: login(phone), password: b.password, data: { name: b.name } } })
    if (r.code === 'user_already_exists' || r.code === 'email_exists') throw new AccountError(409, 'This number already has an account. Log in instead.')
    if (r.code === 'weak_password') throw new AccountError(400, 'That password is too easy to guess. Try a longer one.')
    if (r.status === 429) throw new AccountError(429, 'Too many tries. Wait ten minutes and try again.')
    if (!r.ok || !r.body?.access_token) {
      console.warn(JSON.stringify({ signup_refused: r.status, code: r.code || 'no session: is "Confirm email" still on?' }))
      throw new AccountError(502, DOWN)
    }
    const t = remember(reply, r.body)
    await save(t, { name: b.name, data: nothing() })
    return { id: claimsIn(t).sub, name: b.name, data: nothing() }
  })
  app.post('/api/account/login', async (req, reply) => {
    const b = who.parse(req.body), phone = named(b.phone)
    slow(`ip:${req.ip}`, `n:${phone}`)
    const r = await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email: login(phone), password: b.password } })
    if (r.status === 429) throw new AccountError(429, 'Too many tries. Wait ten minutes and try again.')
    // The same words for a wrong number and a wrong password.
    if (r.status >= 400 && r.status < 500) throw new AccountError(401, 'The number or password is not right.')
    if (!r.ok) throw new AccountError(502, DOWN)
    // Only wrong tries count, or a clinic on one connection would be shut out.
    tries.delete(`n:${phone}`)
    tries.set(`ip:${req.ip}`, (tries.get(`ip:${req.ip}`) ?? 1) - 1)
    return open(remember(reply, r.body))
  })
  app.get('/api/account', async (req, reply) => open(own(req, await token(req, reply))))
  // Forty exercises with long Hindi instructions are far more than the 64 KB that other requests may have.
  app.put('/api/account', { bodyLimit: 2 * 1024 * 1024 }, async (req, reply) => {
    const data = readKept(req.body)
    if (!data) throw new AccountError(400, 'That request was not valid.')
    await save(own(req, await token(req, reply)), { data })
    return { ok: true }
  })
  app.post('/api/account/logout', async (req, reply) => {
    const t = await token(req, reply).catch(() => null)
    if (t) own(req, t)
    if (t) await call('/auth/v1/logout?scope=local', { method: 'POST', token: t }).catch(() => {})
    forget(reply)
    return { ok: true }
  })
  app.delete('/api/account', async (req, reply) => {
    const r = await call('/rest/v1/rpc/delete_me', { method: 'POST', token: own(req, await token(req, reply)), body: {} })
    if (!r.ok) throw new AccountError(502, 'The account could not be deleted. Try again.')
    forget(reply)
    return { ok: true }
  })
}
