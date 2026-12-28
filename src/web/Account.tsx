import { useEffect, useRef, useState, type FormEvent } from 'react'
import { MIN_PASSWORD, mustChoose, phoneNumber, type Kept } from '../shared/account.ts'
import type { Lang } from '../shared/types.ts'
import { deleteAccount, enter, giveUp, hasAccount, leave, Refused, settle, unclaimed, type Opened, type Synced } from './account.ts'
import { agreedName } from '../shared/library.ts'
import { amounts } from './Mine.tsx'
import { Top } from './Top.tsx'
import { words } from './words.ts'

export function AccountPage({ lang, fresh: start, name, synced, onRetry, onChange }: { lang: Lang; /** They asked to make an account, not to log in. */ fresh: boolean; name: string | null; synced: Synced; onRetry: () => void; /** `cleared`: what was on this phone belonged to someone else, or has been taken off. */ onChange: (name: string | null, cleared?: boolean) => void }) {
  const w = words(lang)
  const [how, setHow] = useState<'signup' | 'login'>(start && !hasAccount() ? 'signup' : 'login')
  const [f, setF] = useState({ name: '', phone: '', password: '' })
  const [seen, setSeen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [bad, setBad] = useState<string | null>(null)
  const [opened, setOpened] = useState<Opened | null>(null)
  const [sure, setSure] = useState<'unsaved' | 'delete' | 'here' | null>(null)

  const run = async (what: () => Promise<void>) => {
    setBusy(true); setBad(null)
    try { await what() } catch (e) { setBad(e instanceof Refused ? e.message : 'Accounts are not reachable now. Your exercises are still on this phone.') } finally { setBusy(false) }
  }
  const finish = (o: Opened, pick?: 'phone' | 'account') => run(async () => { await settle(o, pick); asked.current = null; onChange(o.name, !o.own && pick !== 'phone') })
  // Leaving the question unanswered must not leave the new login behind.
  const asked = useRef<string | null>(null)
  const left = useRef(false)
  useEffect(() => { left.current = false; return () => { left.current = true; if (asked.current) void giveUp({ id: asked.current }).catch(() => {}) } }, [])
  const submit = (ev: FormEvent) => {
    ev.preventDefault()
    if (!phoneNumber(f.phone)) return setBad('Check the phone number.')
    if (how === 'signup' && f.password.length < MIN_PASSWORD) return setBad('Use at least 8 characters for the password.')
    void run(async () => {
      const o = await enter(how, { phone: f.phone, password: f.password, ...(how === 'signup' && { name: f.name }) })
      // Back was pressed while waiting: they no longer want this login.
      if (left.current) return void (await giveUp(o))
      if (o.others || unclaimed(o)) { asked.current = o.id; return setOpened(o) }
      await settle(o)
      onChange(o.name, !o.own)
    })
  }
  const saved = synced === 'ok', saving = synced === 'waiting', unsaved = sure === 'unsaved'
  const list = (k: Kept) => <ul>{k.mine!.plan.exercises.filter((e) => !e.excluded).map((e) => <li key={e.id}><span><b>{agreedName(e, lang, k.mine!.figures) ?? e.name}</b><small>{amounts(e, w, lang)}</small></span></li>)}</ul>
  const error = bad && <p className="notice bad" role="alert">{w(bad)}</p>

  if (opened?.others) {
    return (
      <main className="account">
        <h1>{w('This phone has another person’s exercises')}</h1>
        <section className="card sure">
          <p>{w('They belong to another account. If you go on, they are taken off this phone. Changes not yet saved to that account are lost.')}</p>
          <div className="yesno"><button disabled={busy} onClick={() => void run(async () => { await giveUp(opened); asked.current = null; setOpened(null) })}>{w('Cancel')}</button><button className="danger" disabled={busy} onClick={() => void finish(opened)}>{w('Take them off and log in')}</button></div>
        </section>
        {error}
      </main>
    )
  }
  if (opened && !mustChoose(opened.phone, opened.account)) {
    const { mine, past } = opened.phone
    return (
      <main className="account">
        <h1>{w('Are these yours?')}</h1>
        <p className="lead">{w('Somebody used this phone without an account. Only your own exercises should go into your account.')}</p>
        <section className="card mine">
          <h2>{w('On this phone')}</h2>
          {mine && list(opened.phone)}
          {past.length > 0 && <p>{w('Past sessions: {n}', { n: past.length })}</p>}
          <button disabled={busy} onClick={() => void finish(opened, 'phone')}>{w('Yes, add them to my account')}</button>
        </section>
        <button disabled={busy} onClick={() => void finish(opened, 'account')}>{w('No, take them off this phone')}</button>
        {error}
      </main>
    )
  }
  if (opened) {
    return (
      <main className="account">
        <h1>{w('Which exercises do you want to keep?')}</h1>
        <p className="lead">{w('This phone and your account have different ones. The others will be removed.')}</p>
        {([['phone', 'On this phone'], ['account', 'In your account']] as const).map(([side, title]) => (
          <section key={side} className="card mine"><h2>{w(title)}</h2>{list(opened[side])}{side === 'phone' && opened.phone.past.length > 0 && <p>{w('Past sessions: {n}', { n: opened.phone.past.length })}</p>}<button disabled={busy} onClick={() => void finish(opened, side)} aria-label={`${w('Keep these')}: ${w(title)}`}>{w('Keep these')}</button></section>
        ))}
        {error}
      </main>
    )
  }
  if (name) {
    return (
      <main className="account">
        <Top><h1>{name}</h1></Top>
        <section className="card">
          <p role="status">{w(saved ? 'Saved to your account.' : saving ? 'Saving' : 'Not saved to your account yet. It is safe on this phone.')}</p>
          {synced === 'failed' && <button onClick={onRetry}>{w('Try again')}</button>}
        </section>
        {error}
        {sure === 'delete' ? (
          <section className="card sure">
            <p>{w('Delete the account and everything in it? This cannot be undone. Your exercises are taken off this phone too.')}</p>
            <div className="yesno"><button disabled={busy} onClick={() => setSure(null)}>{w('Keep my account')}</button><button className="danger" disabled={busy} onClick={() => void run(async () => { await deleteAccount(); onChange(null, true) })}>{w('Yes, delete it')}</button></div>
          </section>
        ) : (
          <div className="stack">
            <p className="small">{w(unsaved ? 'The latest changes could not be saved to your account. If you log out now, they are lost.' : 'Logging out takes your exercises off this phone. They stay in your account.')}</p>
            <button disabled={busy} onClick={() => void run(async () => { if (await leave(unsaved)) onChange(null, true); else setSure('unsaved') })}>{w(unsaved ? 'Log out anyway' : 'Log out')}</button>
            <button className="link erase" disabled={busy} onClick={() => setSure('delete')}>{w('Delete my account')}</button>
          </div>
        )}
      </main>
    )
  }
  const fresh = how === 'signup'
  return (
    <main className="account">
      <Top>
        <h1>{w(fresh ? 'Make an account' : 'Log in')}</h1>
        <p className="lead">{w(fresh ? 'See your exercises on any phone. You can also use the app without an account.' : 'Your exercises are saved in your account.')}</p>
      </Top>
      <form className="card" onSubmit={submit}>
        {fresh && <label>{w('Your name')}<input required maxLength={60} autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>}
        <label>{w('Phone number')}<input required type="tel" inputMode="tel" maxLength={20} autoComplete="username" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
        <label>{w('Password')}
          <span className="secret">
            <input required type={seen ? 'text' : 'password'} maxLength={200} autoComplete={fresh ? 'new-password' : 'current-password'} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
            <button type="button" aria-pressed={seen} onClick={() => setSeen(!seen)}>{w(seen ? 'Hide' : 'Show')}</button>
          </span>
        </label>
        {fresh && <p className="small">{w('At least {n} characters. Write it down somewhere safe: it cannot be reset yet.', { n: MIN_PASSWORD })}</p>}
        {error}
        <button className="primary" disabled={busy}>{w(busy ? 'One moment' : fresh ? 'Make an account' : 'Log in')}</button>
      </form>
      <button onClick={() => { setHow(fresh ? 'login' : 'signup'); setBad(null) }}>{fresh ? w('I already have an account') : `${w('New here?')} ${w('Make an account')}`}</button>
      {!name && hasAccount() && (sure === 'here' ? (
        <section className="card sure">
          <p>{w('Changes not yet saved to your account are lost. What is in your account stays there.')}</p>
          <div className="yesno"><button onClick={() => setSure(null)}>{w('Keep them')}</button><button className="danger" disabled={busy} onClick={() => void run(async () => { await leave(true); onChange(null, true) })}>{w('Yes, remove')}</button></div>
        </section>
      ) : <button onClick={() => setSure('here')}>{w('Take my exercises off this phone')}</button>)}
      {fresh && <p className="small">{w('We keep your name, number, exercises (with the words from your sheet) and the past sessions you chose to keep. Never your photo, voice, video or notes. You can delete it all at any time.')}</p>}
    </main>
  )
}
