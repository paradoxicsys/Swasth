import type { Feeling, Profile } from '../shared/context.ts'
import { matchKeyword } from '../shared/safety.ts'
import type { Words } from './words.ts'

const FEELINGS: [Feeling, string][] = [['good', 'Good'], ['tired', 'Tired'], ['sore', 'Sore']]

/** Someone who types "chest pain" here may be having it now. */
export const alarming = (p: Profile) => [p.name, p.goal].some((t) => matchKeyword(t)?.intent === 'severe_symptom')

/** A few things the voice may use when it talks. All optional, and never saved. */
export function About({ profile, setProfile, w }: { profile: Profile; setProfile: (p: Profile) => void; w: Words }) {
  return (
    <section className="who about">
      <h2>{w('About you (optional)')}</h2>
      <p className="small">{w('This helps the voice talk with you. It is sent to Sarvam when you talk, and this app does not save it.')}</p>
      <label>{w('What should it call you?')}
        <input value={profile.name} maxLength={40} autoComplete="off" onChange={(e) => setProfile({ ...profile, name: e.target.value })} />
      </label>
      <label>{w('What do you want to be able to do?')}
        <input value={profile.goal} maxLength={120} autoComplete="off" placeholder={w('For example, climb the stairs at home')} onChange={(e) => setProfile({ ...profile, goal: e.target.value })} />
      </label>
      <p id="feeling">{w('How do you feel today?')}</p>
      <div className="yesno three-ways" role="group" aria-labelledby="feeling">
        {FEELINGS.map(([id, name]) => <button key={id} aria-pressed={profile.feeling === id} onClick={() => setProfile({ ...profile, feeling: profile.feeling === id ? null : id })}>{w(name)}</button>)}
      </div>
      {alarming(profile) && (
        <div className="notice bad" role="alert">
          <p>{w('What you wrote can be an emergency. If you have it now, do not exercise. Get medical help.')}</p>
          <a className="button danger" href="tel:112">{w('Call 112')}</a>
          <p className="small">{w('If you do not have it now, take it out to carry on.')}</p>
        </div>
      )}
    </section>
  )
}
