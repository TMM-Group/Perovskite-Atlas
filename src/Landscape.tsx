import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { MouseEvent } from 'react'
import { init, use, type ECharts } from 'echarts/core'
import { ScatterChart } from 'echarts/charts'
import { GridComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { ChartScatter, ChevronDown, Download, Maximize, X } from 'lucide-react'
import { architectures, type Device } from './data'
import './landscape.css'

use([CanvasRenderer, GridComponent, ScatterChart])

const axes = {
  voc: { name: 'Voc', label: 'Open-circuit voltage (V)', unit: 'V', range: [0, 1.6] },
  gap: { name: 'bandgap', label: 'Bandgap (eV)', unit: 'eV', range: [0.8, 3] },
  jsc: {
    name: 'Jsc',
    label: 'Short-circuit current density (mA cm⁻²)',
    unit: 'mA cm⁻²',
    range: [0, 32],
  },
  t80: { name: 'T₈₀', label: 'Reported T₈₀ (h)', unit: 'h', range: [0, Infinity] },
  t95: { name: 'T₉₅', label: 'Reported T₉₅ (h)', unit: 'h', range: [0, Infinity] },
  year: { name: 'year', label: 'Publication year', unit: '', range: [-Infinity, Infinity] },
}
type Axis = keyof typeof axes
type Props = { rows: Device[]; onPick: (d: Device) => void; dark: boolean }
type Point = { row: Device; x: number; y: number; category: number }
type Hit = { x: number; y: number; points: Point[] }
const labels = architectures
const format = (n: number) => n.toLocaleString('en-US')
const palette = (dark: boolean) =>
  dark ? ['#9398ff', '#39decb', '#f8b976', '#a2afc5'] : ['#473df6', '#00bdae', '#d47828', '#8894a8']

function prepare(rows: Device[], axis: Axis) {
  const [min, max] = axes[axis].range
  const data: Point[] = []
  const focus: Point[] = []
  for (const row of rows) {
    if ((axis === 't80' || axis === 't95') && row.stability !== true) continue
    const x = row[axis],
      y = row.pce
    if (x == null || y == null || !Number.isFinite(x) || !Number.isFinite(y)) continue
    const category = labels.indexOf(row.architecture)
    const point = { row, x, y, category }
    data.push(point)
    if (x >= min && x <= max && y >= 0 && y <= 30) focus.push(point)
  }
  // Only offer a focused view when isolated outliers compress the main population.
  const cropped =
    data.length >= 100 && focus.length >= data.length * 0.95 && data.length !== focus.length
  return { data, focus: cropped ? focus : data }
}

// Use a screen-space index for point selection. This also works with ECharts' large
// batches, where a single canvas path represents many thousands of devices.
function makePicker(chart: ECharts, points: Point[]) {
  const [x0, y0] = chart.convertToPixel({ gridIndex: 0 }, [0, 0])
  const [x1, y1] = chart.convertToPixel({ gridIndex: 0 }, [1, 1])
  const dx = x1 - x0,
    dy = y1 - y0
  const bins = new Map<number, Point[]>()
  const key = (i: number, j: number) => i * 10000 + j
  for (const p of points) {
    const k = key(Math.floor((x0 + p.x * dx) / 12), Math.floor((y0 + p.y * dy) / 12))
    const bucket = bins.get(k)
    if (bucket) bucket.push(p)
    else bins.set(k, [p])
  }
  return (x: number, y: number, radius: number): Hit | null => {
    let threshold = radius * radius
    let hit: Hit | null = null
    const i = Math.floor(x / 12),
      j = Math.floor(y / 12)
    for (let u = i - 1; u <= i + 1; u++) {
      for (let v = j - 1; v <= j + 1; v++) {
        for (const p of bins.get(key(u, v)) || []) {
          const px = x0 + p.x * dx,
            py = y0 + p.y * dy
          const d = (x - px) ** 2 + (y - py) ** 2
          if (d < threshold) {
            hit = { x: px, y: py, points: [p] }
            threshold = d
          } else if (hit && px === hit.x && py === hit.y) hit.points.push(p)
        }
      }
    }
    return hit
  }
}

function savePlot(chart: ECharts, dark: boolean, axis: Axis, count: number, hidden: number) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const scale = Math.min(3, 4200 / Math.max(chart.getWidth(), chart.getHeight())),
    pad = 16
  const image = chart.renderToCanvas({ pixelRatio: scale })
  canvas.width = image.width + pad * 2 * scale
  canvas.height = image.height + 100 * scale
  ctx.scale(scale, scale)
  ctx.fillStyle = dark ? '#141b2b' : '#ffffff'
  ctx.fillRect(0, 0, canvas.width / scale, canvas.height / scale)
  ctx.fillStyle = dark ? '#ebefff' : '#19203a'
  ctx.font = 'bold 16px sans-serif'
  ctx.fillText('Perovskite Atlas · ' + format(count) + ' devices', pad, 25)
  ctx.font = chart.getWidth() < 360 ? '12px sans-serif' : '14px sans-serif'
  const dx = Math.min(85, (chart.getWidth() - 94) / 3)
  labels.forEach((label, i) => {
    ctx.beginPath()
    ctx.arc(pad + 6 + i * dx, 48, 5, 0, Math.PI * 2)
    ctx.fillStyle = palette(dark)[i]
    ctx.fill()
    ctx.fillStyle = dark ? '#ebefff' : '#19203a'
    ctx.fillText(label, pad + 18 + i * dx, 53)
  })
  ctx.drawImage(image, pad, 65, image.width / scale, image.height / scale)
  if (hidden)
    ctx.fillText(format(hidden) + ' paired records outside view', pad, canvas.height / scale - 10)
  const link = document.createElement('a')
  link.download = 'perovskite-atlas-pce-' + axis + '.png'
  canvas.toBlob((blob) => {
    if (!blob) return
    const url = URL.createObjectURL(blob)
    link.href = url
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 30000)
  }, 'image/png')
}

export default function Landscape({ rows, onPick, dark }: Props) {
  const [axis, setAxis] = useState<Axis>('voc')
  const [all, setAll] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [hover, setHover] = useState<Hit | null>(null)
  const [choices, setChoices] = useState<Point[]>([])
  const modal = useRef<HTMLDialogElement>(null)
  const picker = useRef<HTMLDialogElement>(null)
  const expandButton = useRef<HTMLButtonElement>(null)
  const openingDetail = useRef(false)
  const plot = useRef<HTMLDivElement>(null)
  const chart = useRef<ECharts | null>(null)
  const nearest = useRef<ReturnType<typeof makePicker> | null>(null)
  const { data, focus } = useMemo(() => prepare(rows, axis), [rows, axis])
  const points = all ? data : focus
  const colors = palette(dark)
  const current = axes[axis]
  const outside = data.length - focus.length

  useLayoutEffect(() => {
    if (expanded) modal.current?.showModal()
  }, [expanded])
  useLayoutEffect(() => {
    if (choices.length) picker.current?.showModal()
  }, [choices])

  useEffect(() => {
    const el = plot.current
    setHover(null)
    if (!el || !points.length) return
    const instance = init(el, undefined, { renderer: 'canvas' })
    chart.current = instance
    const ink = dark ? '#d9e2f5' : '#29334c'
    const grid = dark ? '#394357' : '#d4ddeb'
    const hues = palette(dark)
    // Interleave batches to avoid occluding one architecture with another.
    const layers = points.length > 6000 ? 6 : 1
    const buckets = Array.from({ length: layers * 2 + 2 }, () => [] as number[][])
    let ymin = 0,
      xmin = Infinity,
      xmax = -Infinity
    for (let i = 0; i < points.length; i++) {
      const { x, y, category } = points[i]
      buckets[category >= 2 ? layers * 2 + category - 2 : (i % layers) * 2 + category].push([x, y])
      ymin = Math.min(y, ymin)
      xmin = Math.min(x, xmin)
      xmax = Math.max(x, xmax)
    }
    const render = () => {
      if (!el.clientWidth || !el.clientHeight) return
      const small = el.clientWidth < 560
      const size = small ? 12 : 13
      const common = {
        type: 'value',
        splitNumber: small ? 4 : 7,
        axisLine: { show: true, onZero: false, lineStyle: { color: dark ? '#7988a1' : '#8491a6' } },
        axisTick: { show: true, length: 4 },
        axisLabel: { color: ink, fontSize: size, hideOverlap: true, margin: 8 },
        splitLine: { lineStyle: { type: 'dashed', color: grid } },
        nameTextStyle: { color: ink, fontSize: size + 1, fontWeight: 500 },
        nameLocation: 'middle',
      }
      instance.resize()
      instance.setOption(
        {
          animation: false,
          textStyle: { fontFamily: getComputedStyle(el).fontFamily },
          grid: {
            left: small ? 52 : 63,
            right: small ? 25 : 32,
            top: 16,
            bottom: 54,
            outerBoundsMode: 'none',
          },
          xAxis: {
            ...common,
            name: small && axis === 'jsc' ? 'Jsc (mA cm⁻²)' : axes[axis].label,
            nameGap: 33,
            scale: true,
            minInterval: axis === 'year' ? 1 : undefined,
            min: axis === 'year' && xmin === xmax ? xmin - 1 : undefined,
            max: axis === 'year' && xmin === xmax ? xmax + 1 : undefined,
            axisLabel: { ...common.axisLabel, formatter: (v: number) => String(v) },
          },
          yAxis: {
            ...common,
            name: 'PCE (%)',
            nameGap: small ? 33 : 38,
            splitNumber: 5,
            min: ymin < 0 ? undefined : 0,
          },
          series: buckets.map((values, index) => ({
            type: 'scatter',
            data: values,
            silent: true,
            symbol: 'circle',
            large: true,
            largeThreshold: 1,
            progressive: 0,
            symbolSize:
              points.length > 6000
                ? small
                  ? 2.3
                  : expanded
                    ? 3.9
                    : 3.1
                : points.length > 400
                  ? 4.5
                  : 7,
            itemStyle: {
              color: hues[index >= layers * 2 ? index - layers * 2 + 2 : index % 2],
              opacity: points.length > 6000 ? 0.54 : 0.77,
            },
          })),
        },
        { notMerge: true },
      )
      nearest.current = makePicker(instance, points)
    }
    let width = 0,
      height = 0
    const update = () => {
      if (width === el.clientWidth && height === el.clientHeight) return
      width = el.clientWidth
      height = el.clientHeight
      setHover(null)
      render()
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => {
      observer.disconnect()
      nearest.current = null
      chart.current = null
      instance.dispose()
    }
  }, [axis, points, dark, expanded])

  function target(event: MouseEvent<HTMLDivElement>, radius: number) {
    const box = event.currentTarget.getBoundingClientRect()
    return nearest.current?.(event.clientX - box.left, event.clientY - box.top, radius) ?? null
  }
  function pick(row: Device) {
    openingDetail.current = true
    picker.current?.close()
    modal.current?.close()
    setHover(null)
    onPick(row)
  }
  const hit = hover?.points[0]
  const side = hover && hover.x > (plot.current?.clientWidth ?? 0) / 2
  const width = plot.current?.clientWidth ?? 0
  const height = plot.current?.clientHeight ?? 0
  const panel = (
    <>
      <div className="ls-top">
        <h2>Performance landscape</h2>
        <div className="ls-legend">
          {labels.map((label, i) => (
            <span key={label}>
              <i style={{ background: colors[i] }} />
              {label}
            </span>
          ))}
        </div>
        <div className="ls-controls">
          <label className="ls-select">
            <select
              aria-label="Chart variables"
              value={axis}
              onChange={(e) => {
                setAxis(e.target.value as Axis)
                setAll(false)
              }}
            >
              {(Object.keys(axes) as Axis[]).map((key) => (
                <option key={key} value={key}>
                  PCE vs. {axes[key].name}
                </option>
              ))}
            </select>
            <ChevronDown size={16} />
          </label>
          {expanded ? (
            <>
              <button
                title="Save PNG"
                aria-label="Save PNG"
                disabled={!points.length}
                onClick={() =>
                  chart.current &&
                  savePlot(chart.current, dark, axis, points.length, data.length - points.length)
                }
              >
                <Download size={17} />
              </button>
              <button
                title="Close chart"
                aria-label="Close chart"
                onClick={() => modal.current?.close()}
              >
                <X size={19} />
              </button>
            </>
          ) : (
            <button
              ref={expandButton}
              title="Expand chart"
              aria-label="Expand chart"
              onClick={() => {
                openingDetail.current = false
                setExpanded(true)
              }}
            >
              <Maximize size={17} />
            </button>
          )}
        </div>
      </div>
      <div className="ls-body">
        {points.length ? (
          <div
            key="scatter"
            className="ls-canvas"
            ref={plot}
            role="img"
            aria-label={
              'Scatter plot of PCE against ' +
              current.label +
              ' for ' +
              format(points.length) +
              ' devices, colored by architecture'
            }
            style={{ cursor: hover ? 'pointer' : 'default' }}
            onMouseMove={(e) => setHover(target(e, 6))}
            onMouseLeave={() => setHover(null)}
            onClick={(e) => {
              const clicked = target(e, 10)
              if (!clicked) return
              setHover(null)
              if (clicked.points.length === 1) pick(clicked.points[0].row)
              else setChoices(clicked.points)
            }}
          />
        ) : (
          <div key="empty" className="ls-empty">
            <ChartScatter size={29} />
            <strong>{rows.length ? 'No paired measurements' : 'No matching devices'}</strong>
            <span>
              {rows.length
                ? 'Choose another variable or adjust the filters.'
                : 'Adjust the filters to see devices.'}
            </span>
          </div>
        )}
        {hover && hit && (
          <>
            <span
              className="ls-mark"
              style={{ left: hover.x, top: hover.y, background: colors[hit.category] }}
            />
            <div
              role="tooltip"
              className="ls-tip"
              style={{
                left: Math.max(4, Math.min(width - 240, hover.x + (side ? -250 : 14))),
                top: Math.max(2, Math.min(height - 151, hover.y - 60)),
              }}
            >
              <strong>{hit.row.composition || hit.row.id}</strong>
              <span>
                {labels[hit.category]} · {hit.row.source} {hit.row.year && '· ' + hit.row.year}
              </span>
              <div>
                <span>PCE</span>
                <b>{hit.y}%</b>
              </div>
              <div>
                <span>{current.name}</span>
                <b>
                  {hit.x} {current.unit}
                  {axis === 't80' && hit.row.t80_note ? ' · Check' : ''}
                </b>
              </div>
              <small>
                {hover.points.length > 1
                  ? 'Choose from ' + format(hover.points.length) + ' devices'
                  : 'View device ' + hit.row.id}
              </small>
            </div>
          </>
        )}
      </div>
      {(outside > 0 || expanded) && (
        <div className="ls-status">
          {expanded && (
            <span>
              {format(points.length)} of {format(rows.length)} devices plotted ·{' '}
              {format(rows.length - data.length)} missing paired values
            </span>
          )}
          {outside > 0 && (
            <button onClick={() => setAll(!all)}>
              {all ? (
                'Focus on main range'
              ) : (
                <>
                  {format(outside)} outside view · <b>Show all</b>
                </>
              )}
            </button>
          )}
        </div>
      )}
    </>
  )

  return (
    <>
      <section className="panel landscape" aria-label="Performance landscape">
        {!expanded && panel}
      </section>
      {expanded && (
        <dialog
          ref={modal}
          className="panel landscape ls-modal"
          aria-label="Expanded performance landscape"
          onClose={() => {
            setExpanded(false)
            if (!openingDetail.current) requestAnimationFrame(() => expandButton.current?.focus())
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) modal.current?.close()
          }}
        >
          {panel}
        </dialog>
      )}
      {choices.length > 0 && (
        <dialog
          className="landscape ls-choices"
          ref={picker}
          aria-label="Overlapping devices"
          onClose={() => setChoices([])}
        >
          <div className="ls-top">
            <h2>{format(choices.length)} devices at this point</h2>
            <button aria-label="Close device list" onClick={() => picker.current?.close()}>
              <X size={18} />
            </button>
          </div>
          <div className="ls-list">
            {choices.map(({ row }) => (
              <button key={row.id} onClick={() => pick(row)}>
                <b>{row.composition ?? 'Unspecified'}</b>
                <span>
                  {[row.id, row.architecture, row.year, row.source].filter(Boolean).join(' · ')}
                </span>
              </button>
            ))}
          </div>
        </dialog>
      )}
    </>
  )
}
