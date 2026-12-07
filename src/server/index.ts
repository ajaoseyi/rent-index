import { serve } from '@hono/node-server'
import { app } from './app.tsx'
import { config } from './config.ts'
import { db, purge } from './db.ts'
import { warm } from './stats.ts'

purge()
const t0 = performance.now()
warm() // before taking requests, so the first visitor never waits for the figures
console.log(`Figures ready in ${Math.round(performance.now() - t0)}ms`)
setInterval(() => purge(), 6 * 36e5).unref()

const server = serve({ fetch: app.fetch, port: config.port }, () => {
  console.log(`Rentdex on ${config.siteUrl} (${config.demo ? 'demo data' : config.dbFile})`)
})
for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => server.close(() => { db.close(); process.exit(0) }))
}
