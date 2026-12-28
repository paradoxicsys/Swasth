/**
 * Some readings stop inside Sarvam for about 90 seconds while others of the same photo take 15. So a slow one is not
 * waited for alone: another starts after each of these delays, and the first answer wins.
 */
export const START_AGAIN_MS = [20_000, 40_000]

export function firstAnswer<T>(start: () => Promise<T>, delays: number[] = START_AGAIN_MS): Promise<T> {
  return new Promise((resolve, reject) => {
    let waiting = 0
    let over = false
    const timers: NodeJS.Timeout[] = []
    const end = (tell: () => void) => { if (!over) { over = true; timers.forEach(clearTimeout); tell() } }
    const go = () => {
      waiting++
      start().then(
        (answer) => end(() => resolve(answer)),
        // A clear failure would only repeat, so nothing new starts. A reading that is still going may yet answer.
        (e) => { timers.forEach(clearTimeout); if (--waiting === 0) end(() => reject(e)) },
      )
    }
    go()
    if (!over) for (const ms of delays) timers.push(setTimeout(go, ms))
  })
}
