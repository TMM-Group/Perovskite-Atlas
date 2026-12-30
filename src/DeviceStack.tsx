import { useId, useState } from 'react'
import './device-stack.css'

type Part = 'glass' | 'front' | 'etl' | 'absorber' | 'htl' | 'rear'
type Film = {
  name: string
  short: string
  material: string
  explanation: string
  example: string
  color: string
}

function films(pin: boolean): Record<Part, Film> {
  return {
    glass: {
      name: 'Glass substrate',
      short: 'Substrate',
      material: 'Glass',
      explanation:
        'Light enters through the glass. This transparent sheet supports the thin films deposited on it.',
      example: 'A transparent conducting oxide coats the inner face of the glass.',
      color: '#d4eaf4',
    },
    front: {
      name: 'Front electrode',
      short: 'Front contact',
      material: pin ? 'ITO' : 'FTO',
      explanation: 'The front contact transmits light and conducts charge to the external circuit.',
      example: pin
        ? 'Indium tin oxide (ITO) collects holes through PEDOT:PSS.'
        : 'Fluorine-doped tin oxide (FTO) collects electrons through TiO₂.',
      color: '#aebfd9',
    },
    etl: {
      name: 'Electron transport layer',
      short: 'ETL',
      material: pin ? 'PCBM' : 'TiO₂',
      explanation:
        'The ETL extracts electrons from the absorber and limits the flow of holes to the same contact.',
      example: pin
        ? 'A fullerene derivative, PCBM, carries electrons toward the rear Al electrode.'
        : 'A compact titanium dioxide film carries electrons toward the transparent FTO electrode.',
      color: '#69d3c6',
    },
    absorber: {
      name: 'Perovskite absorber',
      short: 'Absorber',
      material: 'MAPbI₃',
      explanation:
        'The absorber converts sunlight into mobile electrons and holes. The two transport layers guide them to opposite electrodes.',
      example:
        'Methylammonium lead iodide (MAPbI₃) is the light-absorbing semiconductor in both examples.',
      color: '#ada6fc',
    },
    htl: {
      name: 'Hole transport layer',
      short: 'HTL',
      material: pin ? 'PEDOT:PSS' : 'Spiro-OMeTAD',
      explanation:
        'The HTL extracts holes from the absorber and limits the flow of electrons to the same contact.',
      example: pin
        ? 'The conducting polymer blend PEDOT:PSS carries holes toward the transparent ITO electrode.'
        : 'The organic semiconductor Spiro-OMeTAD carries holes toward the rear Au electrode.',
      color: '#f4ad91',
    },
    rear: {
      name: 'Rear electrode',
      short: 'Rear contact',
      material: pin ? 'Al' : 'Au',
      explanation:
        'The rear metal contact collects charge on the far side of the cell and connects it to the external circuit.',
      example: pin
        ? 'Aluminium (Al) collects electrons from PCBM.'
        : 'Gold (Au) collects holes from Spiro-OMeTAD.',
      color: pin ? '#b9c7d4' : '#f1c468',
    },
  }
}

// The same row centres position the SVG faces and accessible HTML controls.
const height = 326
const centres = [66, 108, 150, 201, 252, 294]
const pct = (n: number) => (n * 100) / height + '%'

export function DeviceStack() {
  const [pin, setPin] = useState(false)
  const [part, select] = useState<Part>('absorber')
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const order: Part[] = ['glass', 'front', pin ? 'htl' : 'etl', 'absorber', pin ? 'etl' : 'htl', 'rear']
  const film = films(pin)
  const selected = film[part]
  return (
    <div className="deviceStack">
      <div className="ds-layout">
        <div className="ds-mode">
          <div className="ds-toggle" role="group" aria-label="Planar device architecture">
            {[false, true].map((isPin) => (
              <button
                key={String(isPin)}
                type="button"
                aria-pressed={pin === isPin}
                onClick={() => setPin(isPin)}
              >
                {isPin ? 'p-i-n · Inverted' : 'n-i-p · Regular'}
              </button>
            ))}
          </div>
          <p>
            Read from the illuminated side. The {pin ? 'hole' : 'electron'} transport layer comes first.
            The middle <i>i</i> denotes the absorber.
          </p>
        </div>
        <div
          className="ds-drawing"
          role="group"
          aria-label="Select a layer, ordered from the illuminated side"
        >
          <svg
            aria-hidden="true"
            width="100%"
            height="100%"
            viewBox={'0 0 600 ' + height}
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id={uid + 'shine'} x2="1" y2="0">
                <stop stopColor="white" stopOpacity=".22" />
                <stop offset=".32" stopColor="white" stopOpacity=".04" />
                <stop offset="1" stopColor="#132445" stopOpacity=".07" />
              </linearGradient>
              <pattern id={uid + 'grain'} width="61" height="46" patternUnits="userSpaceOnUse">
                <path
                  d="M0 9 13 15 20 33 11 46M13 15 21 0M20 33 39 31 48 46M39 31 49 14 61 9M49 14 40 0"
                  fill="none"
                  stroke="white"
                  strokeWidth="1.3"
                  opacity=".35"
                />
              </pattern>
            </defs>
            {[62, 110, 158, 206, 254].map((x) => (
              <path
                key={x}
                d={`M${x} 4v27 m-6 -6 6 6 6 -6`}
                stroke="#dd9b21"
                strokeWidth="2.7"
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
            {order
              .map((key, i) => {
                const y = centres[i]
                const half = key === 'absorber' ? 26 : 17
                const active = part === key
                return (
                  <g key={key} fill={film[key].color} transform={`translate(0 ${y - half})`}>
                    <path d="M10 0h226l53-17H63Z" />
                    <path d="M10 0h226l53-17H63Z" fill="#fff" opacity=".38" />
                    <path d={`M236 0l53-17v${half * 2}l-53 17Z`} />
                    <path d={`M236 0l53-17v${half * 2}l-53 17Z`} fill="#18305d" opacity=".23" />
                    <rect x="10" y="0" width="226" height={half * 2} />
                    <rect x="10" y="0" width="226" height={half * 2} fill={`url(#${uid}shine)`} />
                    {key === 'absorber' && (
                      <rect x="10" y="0" width="226" height={half * 2} fill={`url(#${uid}grain)`} />
                    )}
                    <path
                      d={`M10 0H236v${half * 2}H10Z`}
                      stroke={active ? 'var(--brand)' : '#33456c'}
                      strokeOpacity={active ? 1 : 0.24}
                      strokeWidth={active ? 2 : 1}
                      fill="none"
                      vectorEffect="non-scaling-stroke"
                    />
                    <path
                      d={`M264 ${half - 8}l23 8h46`}
                      stroke={active ? 'var(--brand)' : 'var(--field)'}
                      strokeWidth={active ? 1.8 : 1.25}
                      fill="none"
                      vectorEffect="non-scaling-stroke"
                    />
                    <circle cx="264" cy={half - 8} r="3.7" fill={active ? 'var(--brand)' : '#52617c'} />
                  </g>
                )
              })
              .reverse()}
          </svg>
          <span className="ds-light">Incident light</span>
          {order.map((key, i) => (
            <button
              key={key}
              className="ds-layer"
              type="button"
              aria-pressed={part === key}
              aria-controls={uid + 'info'}
              aria-label={film[key].name + ', ' + film[key].material}
              style={{ top: pct(centres[i]), height: pct(key === 'absorber' ? 50 : 40) }}
              onClick={() => select(key)}
            >
              <span className="ds-material">{film[key].material}</span>
              <span className="ds-key">
                <span className="ds-long">{film[key].name}</span>
                <span className="ds-short">{film[key].short}</span>
              </span>
            </button>
          ))}
        </div>
        <div className="ds-description" id={uid + 'info'} aria-live="polite" aria-atomic="true">
          <strong>
            <span style={{ backgroundColor: selected.color }} />
            {selected.name}
            {(part === 'etl' || part === 'htl') && ' (' + selected.short + ')'}
          </strong>
          <p>{selected.explanation}</p>
          <p>{selected.example}</p>
        </div>
      </div>
      <div className="ds-source">
        <span>Planar examples · Schematic, not to scale</span>
        <a href="https://doi.org/10.1039/D3NA00319A" target="_blank" rel="noreferrer">
          Sharif et al., Nanoscale Advances (2023), Fig. 4b–c
        </a>
      </div>
    </div>
  )
}
