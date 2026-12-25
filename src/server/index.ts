import { buildApp } from './app.ts'
import { apiKey } from './sarvam.ts'

const app = await buildApp()
const port = Number(process.env.PORT) || 8080
await app.listen({ port, host: '0.0.0.0' })
console.log(`Listening on ${port}. Sarvam key ${apiKey() ? 'found' : 'MISSING: only the built-in sample will work'}.`)
for (const sig of ['SIGTERM', 'SIGINT'] as const) process.once(sig, () => app.close().then(() => process.exit(0)))
