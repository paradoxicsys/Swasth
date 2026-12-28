import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { decide, interpret, isSafetyIntent, matchKeyword, painAnswer } from '../src/shared/safety.ts'
import type { Intent } from '../src/shared/types.ts'

const phrases = readFileSync('samples/voice-commands.tsv', 'utf8').trim().split('\n').slice(1).map((l) => l.split('\t') as [string, string, Intent | 'needs_model'])

// The keyword list was tuned on every phrase here, so this is a regression test, not a recall measure.
describe('voice command set', () => {
  it.each(phrases)('%s (%s) is %s', (phrase, _lang, expected) => {
    expect(matchKeyword(phrase)?.intent ?? null).toBe(expected === 'needs_model' ? null : expected)
  })
  it('never lets a stop or pain phrase continue the session', () => {
    const missed = phrases.filter(([p, , want]) => want !== 'needs_model' && isSafetyIntent(want) && !isSafetyIntent(matchKeyword(p)?.intent ?? 'other'))
    expect(missed).toEqual([])
  })
  it('ignores ordinary talk', () => {
    for (const t of ['aaj mausam achha hai', 'turn on the fan', 'mummy chai bana do', 'the window is open', '']) expect(matchKeyword(t)).toBeNull()
  })
})

describe('echo from our own speaker', () => {
  it('drops ordinary words the app is saying', () => {
    expect(interpret('say start when you are ready', 'Seated knee extension. Say start when you are ready.')).toBe('echo')
  })
  it('acts on a real interruption while the app is speaking', () => {
    expect(interpret('ruko', 'कुर्सी पर बैठिए।')).toMatchObject({ intent: 'pause' })
    expect(interpret('dard ho raha hai', 'Sit on a chair.')).toMatchObject({ intent: 'pain_or_problem' })
  })
  it('still pauses when a pain word might be an echo', () => {
    expect(interpret('pain', 'Bend until pain starts.')).toMatchObject({ intent: 'possible_pain' })
  })
})

describe('model probabilities', () => {
  const p = { pain: 0, severe: 0, unclear: 0, intent: 0.9 }
  it('puts pain ahead of the top intent', () => {
    expect(decide({ ...p, pain: 0.7 }, 'next')).toBe('pain_or_problem')
    expect(decide({ ...p, pain: 0.3 }, 'next')).toBe('possible_pain')
    expect(decide({ ...p, severe: 0.7 }, 'resume')).toBe('severe_symptom')
  })
  it('needs confidence for an ordinary command', () => {
    expect(decide(p, 'next')).toBe('next')
    expect(decide({ ...p, intent: 0.4 }, 'next')).toBe('other')
  })
  it('pauses when "stop" and "pause" are only likely together', () => {
    expect(decide({ ...p, intent: 0.28, halt: 0.5 }, 'stop')).toBe('pause')
    expect(decide({ ...p, intent: 0.3, halt: 0.45 }, 'completed')).toBe('pause')
    expect(decide({ ...p, intent: 0.3, halt: 0.1 }, 'completed')).toBe('other')
    // A clear answer still stands.
    expect(decide({ ...p, intent: 0.62, halt: 0.36 }, 'resume')).toBe('resume')
  })
  it('does not ask about pain after "I have no problem", but does when there may be some', () => {
    expect(decide({ ...p, pain: 0.05 }, 'pain_or_problem')).toBe('other')
    expect(decide({ ...p, pain: 0.2 }, 'pain_or_problem')).toBe('possible_pain')
    expect(decide({ ...p, pain: 0.05, intent: 0.9 }, 'pain_or_problem')).toBe('other')
    // A problem that is not pain, said with a wish to stop, still halts.
    expect(decide({ ...p, pain: 0.1, intent: 0.45, halt: 0.45 }, 'pain_or_problem')).toBe('pause')
  })
})

it('reads the answer to the pain question', () => {
  for (const t of ['haan', 'yes', 'haan dard hai', 'dard ho raha hai', 'ಹೌದು', 'chest pain', "I can't bear the pain"]) expect(painAnswer(t), t).toBe('yes')
  for (const t of ['nahi', 'no', 'dard nahi hai', 'नहीं, दर्द नहीं है', 'ಇಲ್ಲ', 'no pain']) expect(painAnswer(t), t).toBe('no')
  expect(painAnswer('nahi bahut dard hai')).toBe('yes')
  expect(painAnswer('agla')).toBeNull()
})

it.each(['घुटना दुःख रहा है', 'गुडघा दुःखतोय', 'ઘૂંટણ દુઃખે છે'])('hears pain in either spelling: %s', (text) => {
  expect(matchKeyword(text)?.intent).toBe('pain_or_problem')
  expect(matchKeyword(text.replace(/[\u0903\u0a83]/g, ''))?.intent).toBe('pain_or_problem')
})
