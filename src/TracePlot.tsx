import { useRef, useEffect, useState, useId } from 'react'
import { Download } from 'lucide-react'

type Mark = { x: number; y: number; label: string; align?: 'left' | 'right'; bottom?: boolean }
type Props = {
  x: number[]
  y: number[]
  title: string
  xTitle: string
  yTitle: string
  unit: string
  xUnit: string
  start?: number
  markers?: Mark[]
  threshold?: number
  rect?: { x: number; y: number }
  second?: number[]
  labels?: string[]
  filename: string
  creditText?: string
  gap?: number
}
function ticks(lo: number, hi: number, n: number) {
  const raw = (hi - lo) / n,
    p = 10 ** Math.floor(Math.log10(raw) || 0)
  const step = ([1, 2, 2.5, 5, 10].find((a) => p * a >= raw) ?? 10) * p
  const out = []
  for (let i = Math.ceil(lo / step); i <= Math.floor(hi / step); i++)
    out.push(+(i * step).toPrecision(8))
  return out
}
export function download(filename: string, content: string, mime: string) {
  const a = document.createElement('a')
  const url = URL.createObjectURL(new Blob([content], { type: mime }))
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
export function TracePlot({
  x,
  y,
  title,
  xTitle,
  yTitle,
  xUnit,
  unit,
  start,
  markers = [],
  threshold,
  rect,
  second,
  labels,
  filename,
  creditText,
  gap,
}: Props) {
  const id = useId()
  const ref = useRef<SVGSVGElement>(null)
  const [w, resize] = useState(640),
    [cursor, select] = useState(start ?? 0)
  useEffect(() => {
    const el = ref.current!
    const observer = new ResizeObserver((e) =>
      resize(Math.max(240, Math.floor(e[0].contentRect.width))),
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const sm = w < 440,
    h = sm ? 294 : 338,
    l = sm ? 43 : 58,
    r = w - (sm ? 16 : 25),
    t = 37,
    b = h - 49
  const ys = [...y, ...(second || []), ...(threshold != null ? [threshold] : [])]
  const ymax = Math.max(...ys),
    ymin = Math.min(...ys),
    span = ymax - ymin || 1
  const hi = ymax + 0.13 * span,
    lo = ymin - 0.1 * span
  const from = Math.min(...x),
    to = Math.max(...x) === from ? from + 1 : Math.max(...x)
  const X = (a: number) => l + ((a - from) / (to - from)) * (r - l)
  const Y = (a: number) => b - ((a - lo) / (hi - lo)) * (b - t)
  const i = Math.min(cursor, x.length - 1)
  // Scans can run in reverse and field samples need not be uniformly spaced.
  const nearest = (e: React.PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left
    const py = e.clientY - e.currentTarget.getBoundingClientRect().top
    let best = Infinity,
      at = 0
    x.forEach((v, k) => {
      const dist = Math.abs(X(v) - px) + 0.0001 * Math.abs(Y(y[k]) - py)
      if (dist < best) {
        best = dist
        at = k
      }
    })
    select(at)
  }
  const reading =
    +x[i].toFixed(2) +
    ' ' +
    xUnit +
    '  ·  ' +
    (labels ? labels[0] + ' ' : '') +
    y[i].toFixed(2) +
    ' ' +
    unit +
    (second ? '  ·  ' + labels?.[1] + ' ' + second[i].toFixed(2) + ' ' + unit : '')
  const exportChart = () => {
    const original = ref.current!,
      clone = original.cloneNode(true) as SVGSVGElement
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    clone.setAttribute('width', String(w))
    clone.setAttribute('height', String(h + 66))
    clone.setAttribute('viewBox', '0 -27 ' + w + ' ' + (h + 66))
    const style = getComputedStyle(document.documentElement)
    clone.setAttribute(
      'style',
      'font: 12px Arial, sans-serif;background:' + style.getPropertyValue('--panel'),
    )
    clone.querySelector('.cv-cursor')?.remove()
    const svgNS = 'http://www.w3.org/2000/svg'
    const credit =
      creditText ??
      (filename.startsWith('cam-')
        ? 'Kim et al. · 10.17863/CAM.120938 · CC BY-NC 4.0'
        : filename.startsWith('mppt-')
          ? 'Hartono et al. · 10.5281/zenodo.8185883 · CC BY 4.0'
          : 'PERLA Extract v2 · 10.1021/acsaem.9b01928')
    for (const [text, y] of [
      [title, -7],
      [credit, h + 10],
      [
        'Perovskite Atlas · replotted · ' +
          filename +
          (creditText
            ? ''
            : filename.startsWith('cam-')
              ? ' · creativecommons.org/licenses/by-nc/4.0/'
              : filename.startsWith('mppt-')
                ? ' · creativecommons.org/licenses/by/4.0/'
                : ' · Shabih et al.'),
        h + 25,
      ],
    ] as const) {
      const tag = document.createElementNS(svgNS, 'text')
      tag.setAttribute('x', '5')
      tag.setAttribute('y', String(y))
      tag.setAttribute('fill', 'var(--ink)')
      tag.setAttribute('font-size', String(Math.min(12, (1.58 * w) / text.length)))
      tag.textContent = text
      clone.appendChild(tag)
    }
    const xml = new XMLSerializer()
      .serializeToString(clone)
      .replace(/var\((--[\w-]+)\)/g, (_, k) => style.getPropertyValue(k).trim())
    download(filename + '.svg', xml, 'image/svg+xml')
  }
  return (
    <div className="cv-plot">
      <svg
        ref={ref}
        viewBox={'0 0 ' + w + ' ' + h}
        height={h}
        width="100%"
        aria-label={title}
        role="img"
        onPointerMove={(e) => {
          if (e.pointerType !== 'touch') nearest(e)
        }}
        onPointerDown={nearest}
      >
        <title>{title}</title>
        <g fill="var(--muted)" fontSize={sm ? 10.5 : 12}>
          <text x={l} y="17" fontWeight="600">
            {yTitle}
          </text>
          <text x={(l + r) / 2} y={h - 5} textAnchor="middle" fontWeight="600">
            {xTitle}
          </text>
          {ticks(lo, hi, 6).map((v) => (
            <g key={v}>
              <line
                x1={l}
                x2={r}
                y1={Y(v)}
                y2={Y(v)}
                stroke={v === 0 ? 'var(--muted)' : 'var(--line)'}
                strokeDasharray={v === 0 ? '' : '3 4'}
              />
              <text x={l - 7} y={Y(v) + 4} textAnchor="end">
                {v}
              </text>
            </g>
          ))}
          {ticks(from, to, sm ? 5 : 8).map((v) => (
            <g key={v}>
              <line
                x1={X(v)}
                x2={X(v)}
                y1={b + 4}
                y2={v === 0 ? t : b}
                stroke={v === 0 ? 'var(--field)' : 'var(--muted)'}
              />
              <text x={X(v)} y={b + 20} textAnchor="middle">
                {v}
              </text>
            </g>
          ))}
          <path d={'M' + l + ',' + t + 'V' + b + 'H' + r} stroke="var(--field)" fill="none" />
        </g>
        {rect && (
          <rect
            x={X(0)}
            width={X(rect.x) - X(0)}
            y={Y(0)}
            height={Y(rect.y) - Y(0)}
            fill="var(--cv-alt)"
            fillOpacity=".09"
            stroke="var(--cv-alt)"
            strokeDasharray="4 4"
          />
        )}
        {threshold != null && (
          <line
            x1={l}
            x2={r}
            y1={Y(threshold)}
            y2={Y(threshold)}
            stroke="var(--cv-warm)"
            strokeWidth="1.6"
            strokeDasharray="6 4"
          />
        )}
        {[y, second].map(
          (s, j) =>
            s && (
              <g key={j} color={j === 0 ? 'var(--brand)' : 'var(--cv-alt)'}>
                <path
                  d={s
                    .map(
                      (v, i) =>
                        (!i || (gap && x[i] - x[i - 1] >= gap) ? 'M' : 'L') +
                        X(x[i]).toFixed(2) +
                        ',' +
                        Y(v).toFixed(2),
                    )
                    .join(' ')}
                  stroke="currentColor"
                  strokeWidth={x.length > 150 ? 1.6 : 2.2}
                  strokeLinejoin="round"
                  fill="none"
                />
                {x.length <= 80 &&
                  s.map((v, k) => (
                    <circle
                      key={k}
                      cx={X(x[k])}
                      cy={Y(v)}
                      r={x.length > 50 ? 1.7 : 2.7}
                      fill="currentColor"
                    />
                  ))}
              </g>
            ),
        )}
        <g className="cv-cursor">
          <line x1={X(x[i])} x2={X(x[i])} y1={t} y2={b} stroke="var(--muted)" strokeDasharray="2 4" />
          {[y, second].map(
            (s, j) =>
              s && (
                <circle
                  key={j}
                  cx={X(x[i])}
                  cy={Y(s[i])}
                  r={5}
                  strokeWidth={2}
                  stroke="var(--panel)"
                  fill={j === 0 ? 'var(--brand)' : 'var(--cv-alt)'}
                />
              ),
          )}
        </g>
        {markers.map((m) => {
          const left = m.align ? m.align === 'left' : X(m.x) > (r + l) / 2
          return (
            <g key={m.label} fill="var(--cv-warm)">
              <circle cx={X(m.x)} cy={Y(m.y)} r="4.8" stroke="var(--panel)" strokeWidth={1.5} />
              <text
                x={X(m.x) + (left ? -7 : 7)}
                y={Y(m.y) + (m.bottom ? 17 : -10)}
                textAnchor={left ? 'end' : 'start'}
                fontSize={sm ? 11 : 13}
                fontWeight="700"
                stroke="var(--panel)"
                paintOrder="stroke"
                strokeWidth="4"
              >
                {m.label === 'Voc' || m.label === 'Jsc' ? (
                  <>
                    {m.label[0]}
                    <tspan dy="3" fontSize="80%">
                      {m.label.slice(1)}
                    </tspan>
                  </>
                ) : (
                  m.label
                )}
              </text>
            </g>
          )
        })}
      </svg>
      <div className="cv-readout">
        <output htmlFor={id}>{reading}</output>
        <button className="link" onClick={exportChart} aria-label="Download SVG chart">
          <Download size={15} /> SVG
        </button>
      </div>
      <input
        id={id}
        aria-label="Inspect sample"
        aria-valuetext={reading}
        type="range"
        min="0"
        max={x.length - 1}
        value={i}
        onChange={(e) => select(+e.target.value)}
      />
    </div>
  )
}
