import { useState, type PointerEvent } from 'react'
import { Download } from 'lucide-react'
import { download } from './TracePlot'
import { csvText } from './curves'
type Point = { id: string; observed: number; predicted: number }
type Props = {
  rows: Point[]
  name: string
  unit?: string
  current: string
  onPick: (id: string) => void
}

function extent(low: number, high: number) {
  const raw = Math.max(high - low, 1) / 5
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = ([1, 2, 2.5, 3, 4, 5, 10].find((k) => k * mag >= raw) ?? 10) * mag
  const lo = Math.floor(low / step) * step,
    hi = Math.ceil(high / step) * step
  return {
    t: (x: number) => (x - lo) / (hi - lo),
    ticks: Array.from(
      { length: 1 + Math.round((hi - lo) / step) },
      (_, i) => +(lo + i * step).toPrecision(6),
    ),
  }
}

export function Diagnostics({ rows, name, current, onPick, unit = '%' }: Props) {
  const [hover, show] = useState<string>()
  const point = rows.find((x) => x.id === (hover ?? current))
  const errorUnit = unit === '%' ? 'pp' : unit
  const all = rows.flatMap((r) => [r.observed, r.predicted])
  const axis = extent(Math.min(...all), Math.max(...all))
  const peak = Math.max(...rows.map((r) => Math.abs(r.observed - r.predicted)))
  const residuals = extent(-peak, peak)
  const chart = (res: boolean) => {
    const ys = res ? residuals : axis
    const X = (v: number) => 56 + 302 * axis.t(v),
      Y = (v: number) => 316 - 302 * ys.t(v)
    const dots = rows.map((r) => ({
      id: r.id,
      x: X(res ? r.predicted : r.observed),
      y: Y(res ? r.observed - r.predicted : r.predicted),
    }))
    const highlight = dots.find((p) => p.id === point?.id)
    function inspect(e: PointerEvent<SVGSVGElement>) {
      const svg = e.currentTarget
      const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse())
      let min = e.pointerType === 'touch' ? 25 : 14,
        id
      for (const p of dots) {
        const d = Math.hypot(q.x - p.x, q.y - p.y)
        if (d < min) {
          min = d
          id = p.id
        }
      }
      show(id)
      if (e.type === 'pointerdown' && id) onPick(id)
    }
    const heading = res ? 'Residuals' : 'Measured vs. predicted'
    return (
      <div>
        <h3>{heading}</h3>
        <svg
          viewBox="0 0 378 370"
          role="img"
          tabIndex={0}
          aria-label={
            heading + ' · ' + name + ' · ' + rows.length + ' points. Arrow keys inspect, Enter selects.'
          }
          onPointerMove={inspect}
          onPointerDown={inspect}
          onPointerLeave={() => show(undefined)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && point) {
              onPick(point.id)
              return
            }
            if (!['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
            e.preventDefault()
            const delta = ['ArrowRight', 'ArrowUp'].includes(e.key) ? 1 : -1
            show(rows[(rows.indexOf(point ?? rows[0]) + delta + rows.length) % rows.length].id)
          }}
        >
          {axis.ticks.map((t) => (
            <g key={t}>
              <line x1={X(t)} x2={X(t)} y1={14} y2={316} />
              <text x={X(t)} y="335">
                {t}
              </text>
            </g>
          ))}
          {ys.ticks.map((t) => (
            <g key={t}>
              <line x1={56} x2={358} y1={Y(t)} y2={Y(t)} />
              <text x="47" textAnchor="end" y={Y(t) + 4}>
                {t}
              </text>
            </g>
          ))}
          <text x="207" y="360">
            {res ? 'Predicted' : 'Measured'} ({unit})
          </text>
          <text transform="translate(14,165) rotate(-90)">
            {res ? 'Measured − predicted (' + errorUnit + ')' : 'Predicted (' + unit + ')'}
          </text>
          <path
            d={res ? 'M56 ' + Y(0) + ' H358' : 'M56 316 L358 14'}
            fill="none"
            stroke="var(--age-accent)"
            strokeWidth="1.6"
            strokeDasharray="6 4"
          />
          {dots.map((p) => (
            <circle key={p.id} cx={p.x} cy={p.y} r="2.7" fill="var(--brand)" opacity=".58" />
          ))}
          {highlight && (
            <circle
              cx={highlight.x}
              cy={highlight.y}
              r="5.4"
              fill="var(--age-accent)"
              stroke="var(--panel)"
              strokeWidth="1.6"
            />
          )}
        </svg>
      </div>
    )
  }
  function save() {
    const credit =
      unit === '%'
        ? 'Hartono et al. · 10.5281/zenodo.10902908 and 10.5281/zenodo.21242242'
        : 'Paraskeva et al. · 10.5281/zenodo.20923161'
    download(
      'atlas-' + name.replaceAll(' ', '-') + '-validation.csv',
      '\ufeff' +
        csvText(
          [
            'ID',
            'model',
            'measured_' + unit,
            'predicted_' + unit,
            'predicted_minus_measured_' + errorUnit,
            'residual_' + errorUnit,
            'credit',
          ],
          rows.map((p) => [
            p.id,
            name,
            p.observed,
            p.predicted,
            p.predicted - p.observed,
            p.observed - p.predicted,
            credit + ' · CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ · Atlas validation',
          ]),
        ),
      'text/csv;charset=utf-8',
    )
  }
  return (
    <div className="age-diagnostics">
      <div className="ex-line">
        <h3>
          {name} · {rows.length} predictions
        </h3>
        <button type="button" className="btn" onClick={save}>
          <Download size={15} />
          Validation CSV
        </button>
      </div>
      <div className="age-plots">
        {chart(false)}
        {chart(true)}
      </div>
      <div className="age-readout" aria-live="polite">
        {point ? (
          <>
            <b>{point.id}</b>
            <span>
              Measured {point.observed.toFixed(2)}
              {unit}
            </span>
            <span>
              Predicted {point.predicted.toFixed(2)}
              {unit}
            </span>
            <span>
              Residual {(point.observed - point.predicted).toFixed(2)} {errorUnit}
            </span>
          </>
        ) : (
          'Select a validation point to load its inputs.'
        )}
      </div>
      <p>
        The dashed lines indicate perfect agreement and zero residual. Positive residuals mean the
        prediction was too low. Hover to inspect a point or select it to load the example above.
      </p>
    </div>
  )
}
