import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import { Download } from 'lucide-react'
import './parity.css'

type Pair = [number, number] // Measured, predicted
type Props = { points: Pair[]; kind: 'pce' | 'retention'; modelName?: string }
const count = (n: number) => n.toLocaleString('en-US')
const scale = (value: number, min: number, max: number) => (value - min) / (max - min)
const within = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v))

// Always score the whole validation set, including points outside a zoomed view.
function evaluate(all: Pair[]) {
  const n = all.length
  let mean = 0,
    m2 = 0,
    sse = 0,
    sae = 0,
    lower = 0,
    upper = 0
  for (let i = 0; i < n; i++) {
    const [x, y] = all[i]
    const dx = x - mean
    mean += dx / (i + 1)
    m2 += dx * (x - mean)
    sse += (x - y) ** 2
    sae += Math.abs(x - y)
    lower = Math.min(lower, x, y)
    upper = Math.max(upper, x, y)
  }
  const metrics = [
    { label: 'Samples', value: count(n), description: 'All held-out observations' },
    {
      label: 'R²',
      value: m2 > 0 ? (1 - sse / m2).toFixed(3) : '—',
      description: 'Coefficient of determination',
    },
    {
      label: 'MAE',
      value: (sae / n).toFixed(2),
      description: 'Mean absolute error in percentage points',
    },
    {
      label: 'RMSE',
      value: Math.sqrt(sse / n).toFixed(2),
      description: 'Root mean squared error in percentage points',
    },
  ]
  const raw = Math.max(upper - lower, 1) / 6
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = ([1, 2, 2.5, 3, 4, 5, 10].find((k) => k * mag >= raw) ?? 10) * mag
  const lo = Math.floor(lower / step) * step
  const hi = Math.max(lo + step, Math.ceil(upper / step) * step)
  return { metrics, lo, hi, step }
}

function plotSpace(width: number) {
  const left = width < 315 ? 47 : 56,
    bottom = width < 315 ? 43 : 47
  return { left, top: 12, side: width - left - 18, height: width - left - 18 + 12 + bottom }
}

type Viewport = { lo: number; hi: number; step: number; visible: Pair[] }
// Reuse the identical scale and plotted observations in the high-resolution export.
function paint(
  ctx: CanvasRenderingContext2D,
  width: number,
  view: Viewport,
  name: string,
  dark: boolean,
) {
  const { left, top, side, height } = plotSpace(width)
  const { lo, hi, step, visible } = view
  const x = (v: number) => left + side * scale(v, lo, hi)
  const y = (v: number) => top + side * (1 - scale(v, lo, hi))
  const font = width < 315 ? 10 : width > 475 ? 16 : 12
  const family = 'Inter, Arial, sans-serif'
  const ink = dark ? '#d9e0fb' : '#31405e'
  const line = dark ? '#33405b' : '#e2e8f3'
  ctx.save()
  ctx.font = font + 'px ' + family
  ctx.fillStyle = ink
  ctx.lineWidth = 1
  for (let k = 0; k <= Math.round((hi - lo) / step); k++) {
    const v = +(lo + k * step).toPrecision(8)
    ctx.strokeStyle = line
    ctx.beginPath()
    ctx.moveTo(x(v), top)
    ctx.lineTo(x(v), y(lo))
    ctx.moveTo(left, y(v))
    ctx.lineTo(x(hi), y(v))
    ctx.stroke()
    ctx.textAlign = 'right'
    ctx.fillText(String(v), left - 7, y(v) + font * 0.35)
    ctx.textAlign = 'center'
    ctx.fillText(String(v), x(v), y(lo) + font + 5)
  }
  ctx.strokeStyle = dark ? '#7989aa' : '#8c9db9'
  ctx.beginPath()
  ctx.moveTo(left, top)
  ctx.lineTo(left, top + side)
  ctx.lineTo(left + side, top + side)
  ctx.stroke()
  ctx.textAlign = 'center'
  ctx.font = '550 ' + (font + 1) + 'px ' + family
  ctx.fillText('Measured ' + name + ' (%)', left + side / 2, height - 5)
  ctx.save()
  ctx.translate(font + 1, top + side / 2)
  ctx.rotate(-Math.PI / 2)
  ctx.fillText('Predicted ' + name + ' (%)', 0, 0)
  ctx.restore()
  const dense = visible.length > 8000
  const r = (dense ? 1.45 : 2.05) * within(width / 370, 0.78, 1.4)
  ctx.fillStyle = dark ? '#aba6ff' : '#3732ce'
  ctx.globalAlpha = dense ? 0.23 : 0.52
  for (const [a, b] of visible) {
    ctx.beginPath()
    ctx.arc(x(a), y(b), r, 0, 2 * Math.PI)
    ctx.fill()
  }
  ctx.globalAlpha = 1
  ctx.beginPath()
  ctx.moveTo(left, top + side)
  ctx.lineTo(left + side, top)
  ctx.setLineDash([font * 0.55, font * 0.4])
  ctx.strokeStyle = dark ? '#151e33' : '#fff'
  ctx.lineWidth = font * 0.26
  ctx.stroke()
  ctx.strokeStyle = dark ? '#ffb177' : '#b94d0b'
  ctx.lineWidth = font * 0.145
  ctx.stroke()
  ctx.restore()
}

export function Parity({ points, kind, modelName }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [width, setWidth] = useState(340)
  const [full, setFull] = useState(false)
  const [selected, select] = useState<number | null>(null)
  const hint = useId()
  const retention = kind === 'retention'
  const name = retention ? 'retention' : 'PCE'
  const title = retention ? '150 h retention' : 'Power conversion efficiency'
  const model = modelName ?? (retention ? 'Gradient boosting' : 'Ridge regression')
  const all = useMemo(
    () =>
      points
        .filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b))
        .sort(([a, b], [c, d]) => a - c || b - d),
    [points],
  )
  const { metrics, lo, hi, step } = useMemo(() => evaluate(all), [all])
  const focus = useMemo(
    () => (retention ? all.filter(([a, b]) => a >= 0 && a <= 150 && b >= 0 && b <= 150) : all),
    [all, retention],
  )
  const outside = all.length - focus.length
  const zoomed = outside > 0 && focus.length > 0 && !full
  const view: Viewport = useMemo(
    () => (zoomed ? { lo: 0, hi: 150, step: 25, visible: focus } : { lo, hi, step, visible: all }),
    [lo, hi, step, all, focus, zoomed],
  )
  const { visible } = view
  const { height, left, top, side } = plotSpace(width)
  const pair = selected != null ? visible[selected] : undefined

  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const resize = new ResizeObserver(([box]) => {
      if (box.contentRect.width) setWidth(Math.round(box.contentRect.width))
    })
    resize.observe(el)
    return () => resize.disconnect()
  }, [!!all.length])

  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const draw = () => {
      const dpr = Math.max(2, Math.min(3, window.devicePixelRatio || 1))
      el.width = width * dpr
      el.height = height * dpr
      const context = el.getContext('2d', { willReadFrequently: true })
      if (!context) return
      context.scale(dpr, dpr)
      paint(context, width, view, name, document.documentElement.classList.contains('dark'))
    }
    draw()
    const watcher = new MutationObserver(draw)
    watcher.observe(document.documentElement, { attributeFilter: ['class'] })
    return () => watcher.disconnect()
  }, [width, height, view, name])

  if (!all.length) return <div role="status">No validation data available.</div>

  function inspect(e: PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    const sx = (((e.clientX - rect.left) * width) / rect.width - left) / side
    const sy = 1 - (((e.clientY - rect.top) * height) / rect.height - top) / side
    const a = view.lo + sx * (view.hi - view.lo),
      b = view.lo + sy * (view.hi - view.lo)
    let best = -1
    let distance = (((e.pointerType === 'touch' ? 28 : 16) * (view.hi - view.lo)) / side) ** 2
    for (let i = 0; i < visible.length; i++) {
      const q = visible[i]
      const d = (q[0] - a) ** 2 + (q[1] - b) ** 2
      if (d < distance) {
        distance = d
        best = i
      }
    }
    select(best < 0 ? null : best)
  }
  function onKey(e: KeyboardEvent<HTMLCanvasElement>) {
    const i = selected ?? Math.floor(visible.length / 2)
    const keys: Record<string, number> = {
      ArrowRight: i + 1,
      ArrowUp: i + 1,
      ArrowLeft: i - 1,
      ArrowDown: i - 1,
      PageDown: i - 100,
      PageUp: i + 100,
      Home: 0,
      End: visible.length - 1,
    }
    if (!Object.hasOwn(keys, e.key)) return
    e.preventDefault()
    select(within(keys[e.key], 0, visible.length - 1))
  }

  function exportImage() {
    const result = document.createElement('canvas')
    const size = 584
    const chartHeight = plotSpace(size).height
    result.width = 640 * 4
    result.height = (chartHeight + 180) * 4
    const ctx = result.getContext('2d', { willReadFrequently: true })!
    ctx.scale(4, 4)
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, 640, chartHeight + 180)
    ctx.fillStyle = '#162041'
    ctx.font = 'bold 21px Arial'
    ctx.fillText(title + ' · ' + model, 28, 32, 584)
    ctx.font = '15px Arial'
    ctx.fillText(
      'Held-out predictions   ·   n = ' +
        count(all.length) +
        '   ·   R² = ' +
        metrics[1].value +
        '   ·   MAE ' +
        metrics[2].value +
        ' pp   ·   RMSE ' +
        metrics[3].value +
        ' pp',
      28,
      58,
      584,
    )
    ctx.translate(28, 75)
    paint(ctx, size, view, name, false)
    ctx.fillStyle = '#364568'
    ctx.font = '14px Arial'
    ctx.fillText(
      'Dashed line shows exact agreement (y = x). ' +
        (zoomed ? count(outside) + ' pairs outside view. Scores use all pairs.' : 'All pairs shown.'),
      0,
      chartHeight + 24,
      584,
    )
    ctx.fillText(
      'Perovskite Atlas · Out-of-fold estimates from ' +
        (retention ? 'Hartono et al. (2023)' : 'Jacobsson et al. (2022)'),
      0,
      chartHeight + 50,
      584,
    )
    ctx.fillText(
      'doi:10.5281/zenodo.' +
        (retention ? '8185883' : '5837035') +
        ' · CC BY 4.0 · creativecommons.org/licenses/by/4.0/',
      0,
      chartHeight + 72,
      584,
    )
    result.toBlob((blob) => {
      if (!blob) return
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = 'atlas-' + kind + '-parity' + (zoomed ? '-zoom' : '') + '.png'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 5000)
    })
  }
  const readout = pair
    ? 'Measured ' +
      pair[0].toFixed(2) +
      '%   ·   Predicted ' +
      pair[1].toFixed(2) +
      '%   ·   Error ' +
      (pair[1] > pair[0] ? '+' : '') +
      (pair[1] - pair[0]).toFixed(2) +
      ' pp'
    : 'Hover, tap or use arrow keys to inspect a point.'
  return (
    <div className="atlas-parity">
      <div className="ap-layout">
        <div className="ap-chart">
          <canvas
            ref={canvas}
            tabIndex={0}
            role="slider"
            aria-label={'Measured versus predicted ' + title + ' by measured value'}
            aria-valuemin={1}
            aria-valuemax={visible.length}
            aria-valuenow={(selected ?? Math.floor(visible.length / 2)) + 1}
            aria-valuetext={readout}
            aria-describedby={hint}
            style={{ height }}
            onPointerDown={inspect}
            onPointerMove={(e) => {
              if (e.pointerType !== 'touch') inspect(e)
            }}
            onPointerLeave={(e) => {
              if (e.pointerType !== 'touch') select(null)
            }}
            onKeyDown={onKey}
            onFocus={() => select((i) => i ?? Math.floor(visible.length / 2))}
            onBlur={() => select(null)}
          />
          {pair && (
            <span
              className="ap-marker"
              style={{
                left: ((left + scale(pair[0], view.lo, view.hi) * side) * 100) / width + '%',
                top: top + side * (1 - scale(pair[1], view.lo, view.hi)),
              }}
            />
          )}
        </div>
        <dl className="ap-metrics">
          {metrics.map(({ label, value, description }, i) => (
            <div key={label} title={description}>
              <dt>{label}</dt>
              <dd>
                {value}
                {i >= 2 && <span> pp</span>}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="ap-readout" id={hint}>
        {readout}
      </div>
      <div className="ap-tools">
        <span className="ap-key">Perfect agreement</span>
        <span>pp = percentage points</span>
        <button onClick={exportImage} aria-label={'Download ' + title + ' parity plot as PNG'}>
          <Download size={15} /> PNG
        </button>
      </div>
      {outside > 0 && focus.length > 0 && (
        <div className="ap-notice">
          <button
            onClick={() => {
              select(null)
              setFull(!full)
            }}
          >
            {zoomed ? 'Show full range' : 'Focus on 0–150%'}
          </button>
          {count(outside)} pairs exceed 150%{zoomed ? ' and are outside this view' : ''}. Scores include
          all pairs. Extreme values can strongly influence R².
        </div>
      )}
    </div>
  )
}
