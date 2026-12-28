import { describe, expect, it } from 'vitest'
import { byTouch, fixedPrompts } from '../src/shared/lines.ts'

describe('lines for someone without a microphone', () => {
  it.each(['en-IN', 'hi-IN'] as const)('%s: every fixed line has a version that names a button', (lang) => {
    const all = new Set(fixedPrompts(lang))
    for (const text of all) {
      expect(byTouch(text)).not.toMatch(/\bsay (start|done|end)|or end session|बोलिए, (शुरू|हो गया|बंद करो)/i)
      expect(all.has(byTouch(text))).toBe(true)
    }
  })
  it('leaves other words alone', () => {
    expect(byTouch('Hold.')).toBe('Hold.')
    expect(byTouch('Okay. Say start to go on, or end session to finish.')).toBe('Okay. Press Start to go on, or End to finish.')
  })
})
