import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { dots, point, RINGS } from '../src/landing/kolam.ts'
import { LIST } from '../src/landing/list.ts'
import { LIBRARY } from '../src/shared/library.ts'

describe('the page that introduces the app', () => {
  it('shows exactly the exercises the app has', () => {
    expect(LIST.map(({ id, side, name }) => ({ id, side, name }))).toEqual(LIBRARY.map(({ id, side, name }) => ({ id, side, name })))
    for (const m of LIST) expect(existsSync(`public/moves/${m.who}-${m.id}.webp`), m.id).toBe(true)
  })
  it('says the right number of exercises', () => {
    expect(LIST).toHaveLength(50)
    expect(readFileSync('welcome.html', 'utf8')).toContain('Fifty exercises.')
  })
  it('opens on a first visit only, and its buttons lead into the app', () => {
    const script = /<script>(.*?)<\/script>/s.exec(readFileSync('index.html', 'utf8'))![1]!
    const goes = (search: string, kept: object, tab: object = {}, pathname = '/') => {
      let to = ''
      new Function('location', 'localStorage', 'sessionStorage', script)({ pathname, search, hash: '', replace: (u: string) => { to = u } }, kept, tab)
      return to
    }
    expect(goes('', {})).toBe('/welcome.html')
    expect(goes('', { other: '1' })).toBe('/welcome.html')
    expect(goes('?app', {})).toBe('')
    expect(goes('?debug', {})).toBe('')
    expect(goes('', { 'swasth-exercises': '{}' })).toBe('')
    expect(goes('', {}, { 'swasth-now': '{}' })).toBe('')
    const page = readFileSync('welcome.html', 'utf8')
    expect(page.match(/href="\/\?app"/g)).toHaveLength(3)
    expect(page).not.toContain('href="/"')
    expect(JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')).start_url).toBe('/?app')
  })
  it('draws each ring as one closed line that goes round every dot once', () => {
    for (const ring of RINGS) {
      const [x0, y0] = point(ring, 0), [x1, y1] = point(ring, 1)
      expect(Math.hypot(x1 - x0, y1 - y0)).toBeLessThan(1e-9)
      const steps = ring.loops * 200
      for (const [dx, dy] of dots(ring)) {
        // Follow only the part of the line near this dot, and count how far round it goes.
        const near = Math.round((Math.atan2(dy, dx) / (2 * Math.PI)) * ring.loops)
        let turn = 0, before: number | null = null
        for (let i = 0; i <= 200; i++) {
          const [x, y] = point(ring, ((near - 1) * 200 + i) / steps), a = Math.atan2(y - dy, x - dx)
          if (before !== null) turn += Math.atan2(Math.sin(a - before), Math.cos(a - before))
          before = a
        }
        expect(Math.abs(turn), `${ring.loops}`).toBeGreaterThan(Math.PI)
      }
    }
  })
})
