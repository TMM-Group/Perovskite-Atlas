import { useId, useRef, useState, useEffect } from 'react'
import { Download, RotateCcw, RotateCw } from 'lucide-react'
import { projection, stackLayers } from './tandemGeometry'
import { type Tandem, pvPaper } from './expanded'
import { download } from './TracePlot'
import './tandemStack.css'

// Face highlight, top face, side face, side shadow.
const colors = {
  front: ['#edfaff', '#a2cfe8', '#69a4cc', '#4578a6'],
  top: ['#b9abff', '#8274ef', '#6350dc', '#392ca4'],
  join: ['#fff1b3', '#f9c363', '#e89840', '#a76322'],
  bottom: ['#7ce2d5', '#31b9ae', '#129a96', '#086568'],
  rear: ['#dbe7f3', '#9cacc2', '#768ba6', '#435874'],
  unknown: ['#edf1f6', '#c8d0dc', '#97a2b3', '#647084'],
}
const initialAngle = 28
export function TandemStack({ record }: { record: Tandem }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const canvas = useRef<SVGSVGElement>(null)
  const drag = useRef<{ id: number; x: number; start: number }>(null)
  const [open, expand] = useState(true)
  const [angle, rotate] = useState(initialAngle)
  const [small, compact] = useState(false)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => compact(entry.contentRect.width < 490))
    observer.observe(canvas.current!)
    return () => observer.disconnect()
  }, [])
  const layers = stackLayers(record, open)
  const { cx, visible, topMatrix, right, width, labels } = projection(angle, small)
  const ground = layers[4].y + layers[4].height + 8
  const height = 340
  const fill = (key: string) => 'url(#' + uid + key + ')'
  function save() {
    const copy = canvas.current!.cloneNode(true) as SVGSVGElement
    copy.setAttribute('width', String(width * 2))
    copy.setAttribute('height', String((height + 52) * 2))
    copy.setAttribute('viewBox', '0 0 ' + width + ' ' + (height + 52))
    copy.setAttribute('color', '#101c37')
    copy.setAttribute('font-family', 'Arial, sans-serif')
    copy.removeAttribute('tabindex')
    copy.removeAttribute('aria-describedby')
    const ns = 'http://www.w3.org/2000/svg'
    const bg = document.createElementNS(ns, 'rect')
    bg.setAttribute('width', '100%')
    bg.setAttribute('height', '100%')
    bg.setAttribute('fill', '#fff')
    copy.prepend(bg)
    const footer = [
      record.id + ' · ' + record.author + ' (' + record.year + ') · Schematic, not to scale',
      'PVData · O’Sullivan et al. · ' + pvPaper + ' · Research use',
      'Perovskite Atlas · TMM Group · ' + (record.url || 'Oxford PVData'),
    ]
    footer.forEach((line, i) => {
      const t = document.createElementNS(ns, 'text')
      t.textContent = line
      t.setAttribute('x', '12')
      t.setAttribute('y', String(height + 11 + 16 * i))
      t.setAttribute('font-size', String(Math.min(11, (1.62 * (width - 24)) / line.length)))
      t.setAttribute('fill', '#485979')
      copy.append(t)
    })
    download(record.id + '-tandem.svg', new XMLSerializer().serializeToString(copy), 'image/svg+xml')
  }
  return (
    <figure className="ex-tandem">
      <div className="ts-head">
        <h3>Tandem structure</h3>
        <div role="group" aria-label="Layer spacing">
          <button type="button" aria-pressed={open} onClick={() => expand(true)}>
            Exploded
          </button>
          <button type="button" aria-pressed={!open} onClick={() => expand(false)}>
            Stacked
          </button>
        </div>
      </div>
      <svg
        ref={canvas}
        viewBox={'0 0 ' + width + ' ' + height}
        role="img"
        aria-label={'3D tandem stack · ' + record.id}
        aria-describedby={uid + 'hint'}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Home') rotate(initialAngle)
          else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
            rotate((a) => a + (e.key === 'ArrowLeft' ? -10 : 10))
          else return
          e.preventDefault()
        }}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return
          drag.current = { id: e.pointerId, x: e.clientX, start: angle }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onLostPointerCapture={() => {
          drag.current = null
        }}
        onPointerMove={(e) => {
          const d = drag.current
          if (d?.id === e.pointerId && e.currentTarget.hasPointerCapture(e.pointerId))
            rotate(d.start + ((e.clientX - d.x) * 270) / e.currentTarget.getBoundingClientRect().width)
        }}
      >
        <title>{record.id} · Perovskite / silicon tandem</title>
        <desc>
          {layers.map((l) => l.name + ' · ' + l.value).join('. ')}. Layer thicknesses are schematic.
        </desc>
        <defs>
          {Object.entries(colors).flatMap(([key, pal]) => [
            <linearGradient key={key} id={uid + key} x1="0" y1="0" x2="1" y2=".65">
              <stop stopColor={pal[0]} />
              <stop offset=".64" stopColor={pal[1]} />
              <stop offset="1" stopColor={pal[2]} />
            </linearGradient>,
            <linearGradient key={key + 'side'} id={uid + key + 'side'} x1="0" x2=".94" y1="0" y2=".4">
              <stop stopColor={pal[2]} />
              <stop offset="1" stopColor={pal[3]} />
            </linearGradient>,
          ])}
          <linearGradient id={uid + 'shine'} x1="0" y1="0" x2="1" y2=".28">
            <stop stopColor="white" stopOpacity=".22" />
            <stop offset=".19" stopColor="white" stopOpacity=".04" />
            <stop offset=".195" stopColor="white" stopOpacity=".42" />
            <stop offset=".35" stopColor="white" stopOpacity=".12" />
            <stop offset=".355" stopColor="white" stopOpacity="0" />
            <stop offset=".8" stopColor="white" stopOpacity=".14" />
            <stop offset="1" stopColor="white" stopOpacity="0" />
          </linearGradient>
          <pattern id={uid + 'wires'} width="64" height="55" patternUnits="userSpaceOnUse">
            <path
              d="M-4 17L33 -1M22 15L57 47M20 55L39 13M0 36L51 28M45 2L59 28M31 5L4 47M46 45L72 27M3 51L19 39M4 2L36 25"
              stroke="#457caf"
              strokeWidth=".9"
              opacity=".45"
            />
          </pattern>
          <pattern id={uid + 'grid'} width="23" height="156" patternUnits="userSpaceOnUse">
            <path d="M11 0V156" stroke="#587e9e" strokeWidth="2.3" />
            <path d="M12 0V156" stroke="#f9fcff" strokeWidth="1.5" />
          </pattern>
          <radialGradient id={uid + 'shadow'}>
            <stop stopColor="#16244c" stopOpacity=".28" />
            <stop offset="1" stopColor="#16244c" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse cx={cx} cy={ground + 6} rx={cx} ry={small ? 31 : 39} fill={fill('shadow')} />
        {open &&
          [0, 1, 2, 3].map((i) => {
            const a = topMatrix[0] * (i % 2 ? 117 : -117) + topMatrix[2] * (i < 2 ? -71 : 71)
            const b = topMatrix[1] * (i % 2 ? 117 : -117) + topMatrix[3] * (i < 2 ? -71 : 71)
            return (
              <line
                key={i}
                stroke="#869bbb"
                strokeWidth="1"
                strokeDasharray="3 4"
                opacity=".52"
                x1={cx + a}
                x2={cx + a}
                y1={layers[0].y + b}
                y2={ground + b - 8}
              />
            )
          })}
        {layers
          .slice()
          .reverse()
          .filter((l) => l.height > 0)
          .map((l) => {
            const key = l.unknown ? 'unknown' : l.id
            const face = l.id === 'front'
            return (
              <g key={l.id} data-slab={l.id} transform={'translate(0 ' + l.y + ')'}>
                {visible.map(({ p, q, shade }, i) => {
                  const pts = [
                    [p.x, p.y],
                    [q.x, q.y],
                    [q.x, q.y + l.height],
                    [p.x, p.y + l.height],
                  ].join(' ')
                  return (
                    <g key={i}>
                      <polygon
                        points={pts}
                        fill={fill(key + 'side')}
                        stroke={colors[key][3]}
                        strokeLinejoin="round"
                        strokeWidth=".65"
                      />
                      <polygon points={pts} fill="#0a1333" opacity={shade} />
                      <line
                        x1={p.x}
                        x2={q.x}
                        y1={p.y + 1}
                        y2={q.y + 1}
                        stroke="#fff"
                        strokeOpacity=".28"
                      />
                    </g>
                  )
                })}
                <g transform={'matrix(' + topMatrix.join(' ') + ')'}>
                  <rect
                    x="-124"
                    y="-78"
                    width="248"
                    height="156"
                    fill={fill(key)}
                    stroke={colors[key][3]}
                    strokeWidth=".8"
                    vectorEffect="non-scaling-stroke"
                  />
                  {face && record.tco === 'AgNWs' && (
                    <rect x="-124" y="-78" width="248" height="156" fill={fill('wires')} />
                  )}
                  {face && record.info.Grid === 'Yes' && (
                    <rect x="-124" y="-78" width="248" height="156" fill={fill('grid')} />
                  )}
                  {face && <rect x="-124" y="-78" width="248" height="156" fill={fill('shine')} />}
                  <rect
                    x="-123"
                    y="-77"
                    width="246"
                    height="154"
                    fill="none"
                    stroke="white"
                    strokeOpacity=".6"
                    strokeWidth="1.4"
                  />
                </g>
              </g>
            )
          })}
        {layers.map((l) => {
          const x = right.x,
            y = right.y + l.y + l.height / 2
          const color = colors[l.unknown || !l.height ? 'unknown' : l.id][2]
          const target = labels - 14
          const available = width - labels - 8
          return (
            <g key={l.id} data-layer={l.id}>
              <path
                d={
                  'M' +
                  x +
                  ' ' +
                  y +
                  ' L' +
                  (x + 5) +
                  ' ' +
                  y +
                  ' L' +
                  (target - 7) +
                  ' ' +
                  l.labelY +
                  ' H' +
                  target
                }
                fill="none"
                stroke="#8c9eb8"
                strokeWidth="1.25"
                strokeDasharray={l.height ? undefined : '3 3'}
              />
              <circle cx={x} cy={y} r="4" fill={color} stroke="white" strokeWidth="1.6" />
              <text
                x={labels}
                y={l.labelY - 3}
                fontSize={small ? 18 : 15.5}
                fontWeight="650"
                fill="currentColor"
              >
                {l.name}
              </text>
              <text
                x={labels}
                y={l.labelY + (small ? 18 : 16)}
                fontSize={Math.min(small ? 17 : 14, (1.72 * available) / l.value.length)}
                fill="currentColor"
                opacity=".8"
              >
                {l.value}
              </text>
            </g>
          )
        })}
      </svg>
      <figcaption className="ts-controls">
        <span id={uid + 'hint'}>Drag to rotate · Not to scale</span>
        <div>
          <button
            type="button"
            aria-label="Rotate left"
            title="Rotate left"
            onClick={() => rotate((a) => a - 25)}
          >
            <RotateCcw size={16} />
          </button>
          <button
            type="button"
            aria-label="Rotate right"
            title="Rotate right"
            onClick={() => rotate((a) => a + 25)}
          >
            <RotateCw size={16} />
          </button>
          <button
            type="button"
            onClick={() => {
              rotate(initialAngle)
              expand(true)
            }}
          >
            Reset
          </button>
          <button type="button" onClick={save} aria-label="Download tandem structure as SVG">
            <Download size={14} />
            SVG
          </button>
        </div>
      </figcaption>
    </figure>
  )
}
