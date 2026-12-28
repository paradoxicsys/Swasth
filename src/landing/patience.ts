/** Says when something that failed may be tried again: after 1, 2 and 4 seconds, and then no more. */
export function patience(now: () => number = () => performance.now()) {
  const bad = new Map<string, { times: number; next: number }>()
  return {
    may(name: string) { const b = bad.get(name); return !b || now() >= b.next },
    failed(name: string) { const times = (bad.get(name)?.times ?? 0) + 1; bad.set(name, { times, next: times > 3 ? Infinity : now() + 1000 * 2 ** (times - 1) }) },
    worked(name: string) { bad.delete(name) },
    reset() { bad.clear() },
  }
}
