import { useState } from 'preact/hooks'
import { GLYPHS } from '../shared/glyphs.gen.ts'
import { naira } from '../shared/money.ts'
import { MIN_ANSWERS, typeById } from '../shared/options.ts'
import type { Area } from '../shared/areas.ts'
import type { ResultPayload } from '../shared/submission.ts'
import { Icon, TileCount } from '../ui/kit.tsx'

type Comparison = NonNullable<ResultPayload['comparison']>

/** Answers as tiles, cheapest on the left. You in Danfo, the middle half in Ink. */
function Histogram({ c, type }: { c: Comparison; type: string }) {
  const COL = 26.2, ROW = 22, TOP = 34, MAX = 7
  const each = Math.max(1, Math.ceil(Math.max(...c.bins) / MAX))
  const heights = c.bins.map((n) => Math.ceil(n / each))
  const rows = Math.max(3, ...heights)
  const H = TOP + rows * ROW
  const art = GLYPHS[typeById(type)!.glyph]
  const x = (i: number) => 4 + i * COL + COL / 2
  const youTop = H - heights[c.youBin] * ROW
  const summary = c.payLessThan >= c.payMoreThan ? `Your rent is below ${c.payLessThan}% of answers` : `Your rent is above ${c.payMoreThan}% of answers`
  // Keep the two labels apart: Median sits on the side away from You.
  const flip = c.youBin > c.medianBin || c.medianBin > 8
  return (
    <div class="hist">
      <svg viewBox={`0 0 322 ${H + 4}`} role="img" aria-label={`${summary}. The median is ${naira(c.median)} a year.`}>
        {heights.map((h, i) =>
          Array.from({ length: h }, (_, j) => {
            const you = i === c.youBin && j === h - 1
            const mid = i >= c.midLow && i <= c.midHigh
            return (
              <svg key={`${i}-${j}`} x={x(i) - 11} y={H - (j + 1) * ROW} width="22" height="22" viewBox="0 0 48 48"
                style={{ color: you ? 'var(--color-danfo)' : mid ? 'var(--color-ink)' : 'var(--color-stone-dark)' }} dangerouslySetInnerHTML={{ __html: art }} />
            )
          }),
        )}
        <path d={`M${x(c.medianBin)} 18V${H}`} stroke="var(--color-ink)" stroke-width="2" stroke-dasharray="4 4" />
        <text x={x(c.medianBin) + (flip ? -6 : 6)} y="28" text-anchor={flip ? 'end' : 'start'}>Median</text>
        <path d={`M${x(c.youBin)} 16V${Math.max(22, youTop - 2)}`} stroke="var(--color-ink)" stroke-width="2" />
        <text x={x(c.youBin)} y="12" text-anchor="middle" style={{ fontWeight: 700 }}>You</text>
      </svg>
      <div class="axis"><span>Lower</span><span>Middle half in black</span><span>Higher</span></div>
      {each > 1 && <div class="axis"><span>Each tile is up to {each} answers</span></div>}
    </div>
  )
}

export function Receipt({ code }: { code: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
    } catch {
      // Older in-app browsers have no clipboard API.
      const t = document.createElement('textarea')
      t.value = code
      document.body.append(t)
      t.select()
      document.execCommand('copy')
      t.remove()
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 2500)
  }
  return (
    <>
      <div class="receipt">
        <span>Receipt code <b>{code}</b></span>
        <button type="button" onClick={copy}><Icon name="copy" size={16} /><span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span></button>
      </div>
      <p class="receipt-note">Keep it to ask us to delete your answer at any time. <a href="/data-requests">How</a></p>
    </>
  )
}

export function ResultBody({ result, area, type, receipt, agent }: { result: ResultPayload; area: Area; type: string; receipt: string; agent: boolean }) {
  const t = typeById(type)!
  const c = result.comparison
  const who = t.kind === 'business' ? 'businesses' : 'renters'
  const left = MIN_ANSWERS - result.n
  if (c) {
    const near = c.payLessThan < 55 && c.payMoreThan < 55
    const less = c.payLessThan > c.payMoreThan
    return (
      <>
        <span class="muted" style={{ fontSize: '14px' }}>{t.label} · {area.short} · per year</span>
        <h1 tabIndex={-1}>
          {near ? <>You pay <span class="you-mark">about the same</span> as {who} like you in {area.short}.</> : (
            <>You pay {less ? 'less' : 'more'} than <span class="you-mark">{less ? c.payLessThan : c.payMoreThan}%</span> of {who} like you in {area.short}.</>
          )}
        </h1>
        <Histogram c={c} type={type} />
        <div class="split"><span>Median <b class="num">{naira(c.median)}</b></span><span>{result.n} answers · {c.span}</span></div>
        <Receipt code={receipt} />
      </>
    )
  }
  return (
    <>
      <span class="muted" style={{ fontSize: '14px' }}>{t.label} · {area.name}</span>
      <h1 tabIndex={-1}>{result.n <= 1 ? `You’re the first from ${area.short}. Thank you.` : `You’re one of the first ${result.n} from ${area.short}.`}</h1>
      <div class="card">
        <TileCount n={result.n} type={type} you />
        {result.n <= 1 ? (
          <p>Your tile starts the picture for {area.short}. {left} more answers and we can publish a typical rent here.</p>
        ) : left > 0 ? (
          <p>We show a comparison once <b>{MIN_ANSWERS} people</b> like you have shared. {agent ? `${left} to go.` : 'Share Rentdex to unlock yours sooner.'}</p>
        ) : (
          <p>We’re checking the latest answers. The comparison for {area.short} comes next.</p>
        )}
      </div>
      {result.zone && (
        <p>
          Meanwhile, the typical {t.one} across <b>{area.zone.name}</b> is <b class="num">{naira(result.zone.median)}</b> a year.{' '}
          <span class="muted" style={{ fontSize: '14px' }}>{result.zone.n} answers · {result.zone.span}</span>
        </p>
      )}
      <Receipt code={receipt} />
    </>
  )
}
