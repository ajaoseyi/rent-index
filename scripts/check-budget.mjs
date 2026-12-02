// Fails if the form's first load (page, JS, CSS, fonts; compressed) goes over the budget in CLAUDE.md.
import fs from 'node:fs'
import { gzipSync } from 'node:zlib'

const LIMIT = 200 * 1024
const dir = 'dist/client/'
const m = JSON.parse(fs.readFileSync(`${dir}.vite/manifest.json`, 'utf8'))
const files = new Set()
const walk = (k) => {
  const c = m[k]
  if (files.has(c.file)) return
  files.add(c.file)
  ;[...(c.css ?? []), ...(c.assets ?? [])].forEach((f) => files.add(f))
  c.imports?.forEach(walk)
}
walk('src/client/form.tsx')
fs.readdirSync(`${dir}assets`).filter((f) => f.endsWith('.woff2')).forEach((f) => files.add(`assets/${f}`))
let total = 3 * 1024 // the page itself, roughly
for (const f of files) {
  const b = fs.readFileSync(dir + f)
  const n = f.endsWith('.woff2') ? b.length : gzipSync(b).length
  total += n
  console.log(`${(n / 1024).toFixed(1).padStart(7)} KB  ${f}`)
}
console.log(`${(total / 1024).toFixed(1).padStart(7)} KB  total, limit ${LIMIT / 1024} KB`)
if (total > LIMIT) process.exit(1)
