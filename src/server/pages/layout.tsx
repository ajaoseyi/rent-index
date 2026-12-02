import fs from 'node:fs'
import type { ComponentChildren } from 'preact'
import { renderToString } from 'preact-render-to-string'
import type { Zone } from '../../shared/areas.ts'
import { Icon, Logo, zoneStyle } from '../../ui/kit.tsx'
import { config } from '../config.ts'

interface Chunk { file: string; css?: string[]; imports?: string[]; assets?: string[]; dynamicImports?: string[] }
const MANIFEST = 'dist/client/.vite/manifest.json'
let manifest: Record<string, Chunk> | null = null
export function assets(entry: string) {
  if (!fs.existsSync(MANIFEST)) throw new Error('Client bundle missing: run "npm run build" (or "npm run dev")')
  if (!manifest || !config.prod) manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) as Record<string, Chunk>
  const js: string[] = [], css: string[] = [], seen = new Set<string>()
  const walk = (key: string) => {
    if (seen.has(key)) return
    seen.add(key)
    const c = manifest![key]
    ;(c.file.endsWith('.css') ? css : js).push(`/${c.file}`)
    c.css?.forEach((f) => css.push(`/${f}`))
    c.imports?.forEach(walk)
  }
  walk(entry)
  return { js, css: [...new Set(css)] }
}
const fontFile = () => fs.readdirSync('dist/client/assets').find((f) => f.includes('latin-wght-normal') && f.endsWith('.woff2'))

export interface Head { title: string; description?: string; path?: string; image?: string; noindex?: boolean; refresh?: string }

export function html(head: Head, entry: string, body: ComponentChildren, attrs: Record<string, string | undefined> = {}) {
  const a = assets(entry)
  const font = fontFile()
  return `<!doctype html>${renderToString(
    <html lang="en-NG" {...attrs}>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{head.title}</title>
        {head.description && <meta name="description" content={head.description} />}
        {head.noindex ? <meta name="robots" content="noindex" /> : head.path && <link rel="canonical" href={config.siteUrl + head.path} />}
        <meta property="og:title" content={head.title} />
        {head.description && <meta property="og:description" content={head.description} />}
        <meta property="og:site_name" content="Rentdex" />
        {head.image && <meta property="og:image" content={config.siteUrl + head.image} />}
        {head.image && <meta name="twitter:card" content="summary_large_image" />}
        <meta name="theme-color" content="#F4F0E8" />
        <link rel="icon" href="/icon.svg" type="image/svg+xml" />
        <link rel="manifest" href="/app.webmanifest" />
        {font && <link rel="preload" href={`/assets/${font}`} as="font" type="font/woff2" crossorigin="anonymous" />}
        {a.css.map((h) => <link key={h} rel="stylesheet" href={h} />)}
        {a.js.map((s) => <script key={s} type="module" src={s} />)}
      </head>
      <body>{body}</body>
    </html>,
  )}`
}

const Links = () => (
  <>
    <a href="/#explore">Explore areas</a>
    <a href="/method">Method</a>
    <a href="/business">Data for business</a>
  </>
)

export function Site({ zone, share = '/share?c=site', children }: { zone?: Zone; share?: string; children: ComponentChildren }) {
  const style = zone ? zoneStyle(zone) : undefined
  const you = zone?.colour === 'danfo' ? 'var(--color-paper)' : undefined
  return (
    <>
      <a class="skip" href="#main">Skip to the answer</a>
      {config.demo && <p class="demo">Demo data. Every figure here is made up for testing.</p>}
      <header class="site-head" style={style}>
        <div class="wrap">
          <a href="/" class="logo" aria-label="Rentdex home"><Logo size={28} you={you} /></a>
          <div class="right">
            <nav class="site-nav wide-nav" aria-label="Main"><Links /></nav>
            <a class="head-btn" href={share}>Share your rent</a>
            <details class="menu">
              <summary aria-label="Menu"><Icon name="menu" size={24} /></summary>
              <nav class="site-nav" aria-label="Main"><Links /></nav>
            </details>
          </div>
        </div>
      </header>
      {children}
      <footer class="site-foot on-ink">
        <div class="wrap">
          <div>
            <Logo size={30} />
            <p>What Lagos really pays. Built from anonymous answers, one tile at a time.</p>
          </div>
          <nav aria-label="Footer">
            <a href="/privacy">Privacy notice</a>
            <a href="/data-requests">Data requests</a>
            <a href="/contact">Contact</a>
            <a href="/business">Licensing for businesses</a>
            <a href="/method">Method</a>
          </nav>
        </div>
      </footer>
    </>
  )
}
