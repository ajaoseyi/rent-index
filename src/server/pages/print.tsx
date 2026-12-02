// Share card (PNG for WhatsApp and social) and the A5 QR leaflet.
import fs from 'node:fs'
import path from 'node:path'
import { Resvg } from '@resvg/resvg-js'
import qrcode from 'qrcode-generator'
import { zoneById } from '../../shared/areas.ts'
import { MARK } from '../../shared/glyphs.gen.ts'
import { archMask, mosaic } from '../../shared/mosaic.ts'
import { naira } from '../../shared/money.ts'
import type { PropertyType } from '../../shared/options.ts'
import { Check, Logo, Mosaic, zoneStyle } from '../../ui/kit.tsx'
import { config } from '../config.ts'
import { cell, type Scope } from '../stats.ts'
import { html } from './layout.tsx'

// The renderer can't read CSS variables, so take the same tokens from the same file.
const css = fs.readFileSync('docs/tokens.css', 'utf8')
const token = (name: string) => new RegExp(`--${name}:\\s*(#\\w+)`).exec(css)![1]
const FONTS = ['500', '700'].map((w) => path.resolve('src/server/fonts', `jakarta-${w}.ttf`))
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')

function wrap(s: string, max: number) {
  const lines = ['']
  for (const w of s.split(' ')) {
    if (lines[lines.length - 1] && (lines[lines.length - 1] + w).length >= max) lines.push(w)
    else lines[lines.length - 1] += (lines[lines.length - 1] ? ' ' : '') + w
  }
  return lines
}

const cache = new Map<string, Buffer>()
export function shareCard(scope: Scope, type: PropertyType): Buffer {
  const f = cell(scope, type.id).figure
  const zone = scope.kind === 'area' ? scope.area.zone : scope.kind === 'zone' ? zoneById(scope.zone)! : undefined
  const name = scope.kind === 'area' ? scope.area.short : zone?.name ?? 'Lagos'
  const key = JSON.stringify([name, type.id, f])
  const hit = cache.get(key)
  if (hit) return hit

  const bg = token(zone ? `zone-${zone.colour}` : 'color-danfo')
  const dark = zone?.darkText ?? true
  const fg = token(dark ? 'color-ink' : 'color-paper')
  const you = token(!zone || zone.colour === 'danfo' ? 'color-paper' : 'color-danfo')
  const art = mosaic({
    cols: 18, rows: 18, cell: 23, seed: scope.kind === 'area' ? scope.area.id : 5, density: archMask, skip: [zone?.colour ?? 'danfo'], base: dark ? 'ink' : 'paper',
    paint: (n) => token(n === 'ink' || n === 'paper' ? `color-${n}` : `zone-${n}`),
  })
  const text = (x: number, y: number, size: number, weight: number, s: string, extra = '') =>
    `<text x="${x}" y="${y}" fill="${fg}" font-family="${weight === 500 ? 'Plus Jakarta Sans Medium' : 'Plus Jakarta Sans'}" font-weight="${weight}" font-size="${size}" ${extra}>${esc(s)}</text>`
  const lines = wrap(f ? `Median rent for a ${type.one} in ${name}` : `What does a ${type.one} in ${name} really cost?`, 30)
  const big = f ? naira(f.median) : 'Add yours'
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 1080 1080">
    <rect width="1080" height="1080" fill="${bg}"/>
    <g transform="translate(592 300)">${art}</g>
    ${text(74, 106, 30, 700, (zone?.name ?? 'All of Lagos').toUpperCase(), 'letter-spacing="3"')}
    ${lines.map((l, i) => text(74, 166 + i * 48, 38, 500, l)).join('')}
    ${text(70, 850, Math.min(128, 1500 / big.length), 700, big, 'letter-spacing="-5"')}
    ${text(74, 910, 33, 500, f ? `per year · ${f.n} real answers · ${f.span}` : '2 minutes · No name · No phone number')}
    <g transform="translate(74 955) scale(.19)">${MARK.replaceAll('currentColor', fg).replaceAll(/var\([^"]*\)\)/g, you)}</g>
    ${text(148, 1000, 44, 700, 'Rentdex', 'letter-spacing="-1.3"')}
    ${text(1006, 998, 32, 500, config.demo ? 'DEMO DATA' : 'Add yours, anonymously', 'text-anchor="end"')}
  </svg>`
  const png = new Resvg(svg, { font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: 'Plus Jakarta Sans' } }).render().asPng()
  if (cache.size > 300) cache.clear()
  cache.set(key, png)
  return png
}

const ASK = ['Home or business', 'Your area (not your address)', 'Type of place', 'Rent and how often you pay', 'When it started', 'Optional: power, road, flooding']
const NUM = ['island-prime', 'lagos-island-core', 'lekki-inner', 'lekki-outer', 'mainland-central', 'ikeja-north']

export function leaflet(campaign: string) {
  const url = `${config.siteUrl}/share?c=${campaign}`
  const host = config.siteUrl.replace(/^https?:\/\//, '')
  const q = qrcode(0, 'M')
  q.addData(url)
  q.make()
  return html({ title: 'QR leaflet (A5, 2 pages)', noindex: true }, 'src/styles/admin.css', (
    <div class="leaflets">
      <p class="no-print">Print on A5, both sides, no margins, with background graphics on. The QR opens <b>{url}</b></p>
      <section class="leaflet">
        <Mosaic cols={31} rows={9} cell={18} seed={17} density={(_x, y) => 1.05 - y * 1.05} />
        <div class="leaflet-body">
          <h1>Is your rent fair? Find out.</h1>
          <p>Share it in 2 minutes and see how it compares with your neighbours.</p>
          <div class="leaflet-qr">
            <div dangerouslySetInnerHTML={{ __html: q.createSvgTag({ scalable: true, margin: 0 }) }} />
            <div>
              <strong>Scan with your phone camera</strong>
              <span>or visit <b>{host}/share</b></span>
              {['No name', 'No phone number', 'No address'].map((t) => <span key={t} class="tick"><Check size={16} />{t}</span>)}
            </div>
          </div>
          <footer><Logo size={28} /><span>Lagos rent index</span></footer>
        </div>
      </section>
      <section class="leaflet back on-ink">
        <h2>Why share your rent?</h2>
        <p>Listings show what landlords ask. Rentdex shows what tenants actually pay, area by area, so everyone can negotiate with real numbers.</p>
        <div class="asks"><b>WHAT WE ASK</b>{ASK.map((t, i) => <span key={t}><i style={zoneStyle(zoneById(NUM[i])!)}>{i + 1}</i>{t}</span>)}</div>
        <div class="id-card"><strong>Our agents carry a Rentdex ID card.</strong><span>We are not from the tax office, the government or your landlord. Agents never take photos or write down addresses.</span></div>
        <footer><span>Privacy notice and data requests: {host}/privacy · Agent ID: ____________</span><Logo size={25} /></footer>
      </section>
    </div>
  ))
}
