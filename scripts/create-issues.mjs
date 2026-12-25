// Prints the issue board. With --create it makes the issues on GitHub; with --assign it retries assignment.
// REPO=owner/name SHAMBHU=login node scripts/create-issues.mjs [--create | --assign]
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const { REPO, SHAMBHU } = process.env
const mode = process.argv[2]
const people = { shambhu: [SHAMBHU], member2: ['arnav-yadav'], member3: ['RatneshVaibhav'], 'shambhu+member2': [SHAMBHU, 'arnav-yadav'], all: [SHAMBHU, 'arnav-yadav', 'RatneshVaibhav'] }
const role = { shambhu: 'Shambhu', member2: 'Member 2', member3: 'Member 3', 'shambhu+member2': 'Shambhu and Member 2', all: 'All' }
const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8' }).trim()
const issues = JSON.parse(readFileSync(new URL('../docs/issues.json', import.meta.url), 'utf8'))
const body = (i) => [i.body, `**Owner:** ${role[i.lane]}\n**Due:** ${i.due} IST`, `### Acceptance criteria\n${i.accept.map((a) => `- [ ] ${a}`).join('\n')}`, '### Definition of done\n- [ ] Merged to main and deployed\n- [ ] Checked on a real phone, if it changes the app'].filter(Boolean).join('\n\n')

if (!mode) {
  for (const i of issues) console.log(`${i.due.padEnd(15)} ${role[i.lane].padEnd(22)} ${i.title}`)
  process.exit()
}
if (!REPO || !SHAMBHU) throw new Error('Set REPO=owner/name and SHAMBHU=your GitHub login')
const existing = new Map(JSON.parse(gh('issue', 'list', '-R', REPO, '--state', 'all', '--limit', '200', '--json', 'number,title')).map((i) => [i.title, i.number]))
if (mode === '--create') {
  for (const lane of ['shambhu', 'member2', 'member3']) gh('label', 'create', `lane:${lane}`, '-R', REPO, '--force')
  for (const day of new Set(issues.map((i) => i.due.slice(0, 6)))) gh('label', 'create', `due:${day}`, '-R', REPO, '--force')
}
for (const i of issues) {
  if (mode === '--create' && !existing.has(i.title)) {
    const lanes = i.lane === 'all' ? ['shambhu', 'member2', 'member3'] : i.lane.split('+')
    const url = gh('issue', 'create', '-R', REPO, '--title', i.title, '--body', body(i), ...lanes.flatMap((l) => ['--label', `lane:${l}`]), '--label', `due:${i.due.slice(0, 6)}`)
    existing.set(i.title, Number(url.split('/').pop()))
    console.log(url)
  }
  for (const who of people[i.lane]) {
    try { gh('issue', 'edit', String(existing.get(i.title)), '-R', REPO, '--add-assignee', who) }
    catch { console.log(`NOT ASSIGNED: "${i.title}" to ${who}. They must accept the repo invitation; then run --assign.`) }
  }
}
