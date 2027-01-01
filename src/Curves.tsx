import { ExtraView, totalJV, totalSeries } from './SourceNav'
import counts from './collectionCounts.json'
import { File } from './CollectionFile'
import { CopyButton, Pager } from './ui'
import { useState, useEffect, type ReactNode } from 'react'
import {
  ArrowUpRight,
  Download,
  ChevronLeft,
  ChevronRight,
  Layers,
  Activity,
  Clock3,
  Rainbow,
  ChartLine,
} from 'lucide-react'
import { DeviceStack } from './DeviceStack'
import { Forecast } from './Forecast'
import { TracePlot, download } from './TracePlot'
import {
  type Mode,
  type Curve,
  type Test,
  type Index,
  metrics,
  retention,
  crossing,
  elapsed,
  agePath,
  csvText,
  camCredit,
  ageCredit,
  lifeCredit,
} from './curves'
import './curves.css'

const tabs = {
  structure: ['Device structure', Layers],
  jv: ['J–V curve', Activity],
  eqe: ['EQE spectrum', Rainbow],
  mppt: ['MPPT & T₈₀', Clock3],
  lifetime: ['Degradation', ChartLine],
} as const
type Tab = keyof typeof tabs
const cam = 'https://doi.org/10.17863/CAM.120938'
const age = 'https://doi.org/10.5281/zenodo.8185883'
const by = 'https://creativecommons.org/licenses/by/4.0/'
const nc = 'https://creativecommons.org/licenses/by-nc/4.0/'
const pv = 'https://www.pveducation.org/pvcdrom/solar-cell-operation/'
const isos = 'https://doi.org/10.1038/s41560-019-0529-5'
function Ref({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  )
}
function DOI({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Ref href={href}>
      {children} <ArrowUpRight size={13} style={{ verticalAlign: 'middle' }} />
    </Ref>
  )
}
function Csv({ get, name }: { get: () => string; name: string }) {
  return (
    <button
      className="btn small"
      onClick={() => download(name + '.csv', '\ufeff' + get(), 'text/csv;charset=utf-8')}
    >
      <Download size={16} /> CSV
    </button>
  )
}
function Row({ name, value, children }: { name: ReactNode; value: ReactNode; children: ReactNode }) {
  return (
    <div className="cv-item">
      <div>
        <strong>{name}</strong>
        <b>{value}</b>
      </div>
      <p>{children}</p>
    </div>
  )
}
type Spectrum = Curve & {
  doi: string
  authors: string
  license: string
  licenseUrl: string
  credit: string
  url: string
  warning?: string
}
type SpectrumNotice = {
  sources: {
    group: string
    doi: string
    title: string
    authors: string[]
    year: number
    publisher: string
    download: string
    filename: string
    curves: string[]
    license: string
    licenseUrl: string
  }[]
}
const openEQE = './expanded/eqe.json'
const eqeNotice = './expanded/eqe-notice.json'
const camEQE = 9
const hasOrigin = (c: Curve): c is Spectrum => 'doi' in c
const origin = (c: Curve | Spectrum) => ('doi' in c ? c.group! : 'Cambridge · Kim et al.')
function Measurement({
  data,
  mode,
  initial,
  guide,
}: {
  data: (Curve | Spectrum)[]
  mode: 'jv' | 'eqe'
  initial?: string
  guide: boolean
}) {
  const curves = data.filter((c) => c.kind === mode)
  const c = initial ? curves.find((x) => x.id === initial) : curves[0]
  if (!c)
    return (
      <p>
        Series not found. <a href={'#curves/' + mode}>View this collection</a>
      </p>
    )
  const isJV = mode === 'jv'
  const spec = hasOrigin(c) ? c : undefined
  const groups = Array.from(new Set(curves.map(origin)))
  const { x, y } = c
  const m = isJV ? metrics(x, y) : null
  const top = y.indexOf(Math.max(...y))
  const other = !spec && c.group && data.find((z) => z.group === c.group && z.kind !== mode)
  return (
    <>
      <div className="cv-tools">
        <h3>{isJV ? 'Current density vs voltage' : 'External quantum efficiency'}</h3>
        <div>
          {guide ? (
            <span>{c.label}</span>
          ) : (
            <>
              {!isJV && (
                <select
                  aria-label="EQE source"
                  value={origin(c)}
                  onChange={(e) =>
                    (location.hash =
                      'curves/eqe/' + curves.find((z) => origin(z) === e.target.value)!.id)
                  }
                >
                  {groups.map((g) => (
                    <option key={g} value={g}>
                      {g} · {curves.filter((z) => origin(z) === g).length}
                    </option>
                  ))}
                </select>
              )}
              <select
                aria-label="Measurement series"
                value={c.id}
                onChange={(e) => (location.hash = 'curves/' + mode + '/' + e.target.value)}
              >
                {curves
                  .filter((z) => isJV || origin(z) === origin(c))
                  .map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.label}
                      {'warning' in z && z.warning ? ' · flagged' : ''}
                    </option>
                  ))}
              </select>
            </>
          )}
          {!guide && (
            <Csv
              name={c.id}
              get={() =>
                csvText(
                  [
                    isJV ? 'Voltage_V' : 'Wavelength_nm',
                    isJV ? 'Current_density_mA_cm2' : 'EQE_percent',
                    'series',
                    'source_columns',
                    'credit',
                  ],
                  x.map((v, i) => [
                    v,
                    y[i],
                    c.label,
                    c.source,
                    spec ? spec.credit + (spec.warning ? ' ' + spec.warning : '') : camCredit,
                  ]),
                )
              }
            />
          )}
        </div>
      </div>
      {!isJV && !guide && (
        <div className="cv-preset">
          <span>
            {counts.openEQE + camEQE} measured spectra · {counts.openEQE} CC BY 4.0 · {camEQE} CC BY-NC
            4.0
          </span>
          <a href={spec ? '#sources/eqe' : '#sources/credits'}>Data &amp; credits →</a>
        </div>
      )}
      {spec?.warning && (
        <p role="note" className="cv-warning">
          {spec.warning}
        </p>
      )}
      <div className="cv-grid">
        <div>
          <TracePlot
            key={c.id}
            title={tabs[mode][0] + ' · ' + c.label}
            creditText={
              spec
                ? spec.authors.split(',')[0] +
                  (spec.authors.includes(';') ? ' et al.' : '') +
                  ' · ' +
                  spec.doi +
                  ' · ' +
                  spec.license +
                  ' · ' +
                  spec.licenseUrl
                : undefined
            }
            x={x}
            y={y}
            start={m ? m.i : top}
            filename={c.id}
            xTitle={isJV ? 'Voltage (V)' : 'Wavelength (nm)'}
            yTitle={isJV ? 'Current density (mA/cm²)' : 'EQE (%)'}
            unit={c.yUnit}
            xUnit={c.xUnit}
            rect={m ? { x: m.vm, y: m.jm } : undefined}
            markers={
              m
                ? [
                    { x: 0, y: m.j, label: 'Jsc' },
                    { x: m.voc, y: 0, label: 'Voc' },
                    { x: m.vm, y: m.jm, label: 'MPP' },
                  ]
                : [{ x: x[top], y: y[top], label: 'Peak' }]
            }
          />
          <div className="cv-note">
            {m
              ? 'The shaded rectangle shows the largest sampled output power density. The deposited current is negative when the cell supplies power.'
              : 'Each point is a wavelength in the source worksheet. Small negative signals near the noise floor are retained.'}
          </div>
        </div>
        <div className="cv-info">
          {m ? (
            <>
              <Row
                name={
                  <>
                    Short circuit · J<sub>sc</sub>
                  </>
                }
                value={m.jsc.toFixed(2) + ' mA/cm²'}
              >
                At zero voltage, the magnitude of the current per unit area is the short-circuit current
                density.
              </Row>
              <Row
                name={
                  <>
                    Open circuit · V<sub>oc</sub>
                  </>
                }
                value={m.voc.toFixed(3) + ' V'}
              >
                At zero current, the voltage is found by interpolation between adjacent readings.
              </Row>
              <Row name="Maximum power · MPP" value={m.max.toFixed(2) + ' mW/cm²'}>
                {m.vm.toFixed(2)} V × {Math.abs(m.jm).toFixed(2)} mA/cm² gives the largest sampled power
                density.
              </Row>
              <Row name="Fill factor · FF" value={m.ff.toFixed(2) + '%'}>
                Maximum power density divided by V<sub>oc</sub> × |J<sub>sc</sub>| measures the
                squareness of the curve.
              </Row>
              <Row name="Efficiency · PCE" value={m.pce.toFixed(2) + '%'}>
                Output at MPP divided by the incident 100 mW/cm² under simulated AM 1.5G illumination.
              </Row>
            </>
          ) : (
            <>
              <Row
                name={spec?.warning ? 'Reported maximum' : 'Peak EQE'}
                value={y[top].toFixed(2) + '%'}
              >
                {spec?.warning ? (
                  'Flagged source values are preserved for inspection.'
                ) : (
                  <>
                    At {x[top]} nm, about {Math.round(y[top])} electrons reach the circuit for every 100
                    photons incident on the cell.
                  </>
                )}
              </Row>
              <Row name="Spectral response" value={x[0] + '–' + x.at(-1) + ' nm'}>
                EQE is the fraction of incident photons collected as charge at each wavelength. Move the
                slider to compare wavelengths.
              </Row>
              <Row
                name={
                  <>
                    How EQE relates to J<sub>sc</sub>
                  </>
                }
                value=""
              >
                Weight EQE by the incident photon flux, integrate over wavelength and multiply by the
                elementary charge. An EQE peak alone cannot give the current.
              </Row>
              <Row name="Measurement" value={x.length + ' points'}>
                {c.notes}
              </Row>
            </>
          )}
        </div>
      </div>
      <div className="cv-foot">
        <span>
          {spec ? (
            <>
              {c.source} · <DOI href={spec.url}>{spec.doi}</DOI> ·{' '}
              <Ref href={spec.licenseUrl}>{spec.license}</Ref>. Source values replotted without
              smoothing.
            </>
          ) : (
            <>
              {c.source} · Kim et al. (2025) · <DOI href={cam}>Cambridge data</DOI> ·{' '}
              <Ref href={nc}>CC BY-NC 4.0</Ref>. Worksheet values replotted by Atlas.{' '}
              {m ? 'Metrics calculated from the scan in N₂.' : 'No smoothing.'}
            </>
          )}
        </span>
        <span>
          {spec ? (
            <CopyButton key={spec.id} label="Copy citation" text={spec.credit} />
          ) : (
            <>
              <DOI href="https://doi.org/10.1021/acsenergylett.5c02004">Study</DOI> ·{' '}
            </>
          )}
          <DOI href={pv + (m ? 'fill-factor' : 'quantum-efficiency')}>PV Education</DOI>
          {m && (
            <>
              {' '}
              · <DOI href={pv + 'solar-cell-efficiency'}>Efficiency</DOI>
            </>
          )}
        </span>
      </div>
      {!guide && other && (
        <div className="cv-next">
          <a href={'#curves/' + other.kind + '/' + other.id}>
            View {other.kind === 'eqe' ? 'EQE' : 'J–V'} for {c.group} →
          </a>{' '}
          The group label alone cannot establish a shared device.
        </div>
      )}
    </>
  )
}
function AgeSelect({ id, max, navigate }: { id: number; max: number; navigate: (id: number) => void }) {
  const [entry, change] = useState(String(id))
  const go = (v: number) => {
    if (v >= 0 && v <= max && Number.isInteger(v)) navigate(v)
  }
  return (
    <form
      className="cv-pick"
      onSubmit={(e) => {
        e.preventDefault()
        if (entry) go(+entry)
      }}
    >
      <button
        type="button"
        className="icon"
        aria-label="Previous trace"
        onClick={() => go(id - 1)}
        disabled={id === 0}
      >
        <ChevronLeft />
      </button>
      <label>
        Trace{' '}
        <input
          aria-label="Trace ID"
          type="number"
          min={0}
          max={max}
          required
          value={entry}
          onChange={(e) => change(e.target.value)}
        />
      </label>
      <button className="btn small" type="submit">
        Go
      </button>
      <button
        type="button"
        className="icon"
        aria-label="Next trace"
        onClick={() => go(id + 1)}
        disabled={id === max}
      >
        <ChevronRight />
      </button>
    </form>
  )
}
function Aging({
  values: y,
  index,
  id,
  guide,
}: {
  values: number[]
  index: Index
  id: number
  guide: boolean
}) {
  const [relative, toggle] = useState(true)
  const [level, set] = useState(80)
  const stats = index.rows[id]
  const x = y.map((_, i) => elapsed(i)),
    norm = retention(y)!
  const hit = crossing(y, level)!
  const h = hit < 0 ? 'Not reached' : +x[hit].toFixed(2) + ' h'
  const shown = relative ? norm : y
  const filename = 'mppt-' + id
  const threshold = relative ? level : (y[0] * level) / 100
  return (
    <>
      <div className="cv-tools cv-options">
        <div className="switcher">
          {[true, false].map((k) => (
            <button
              aria-pressed={relative === k}
              key={String(k)}
              className={relative === k ? 'current' : ''}
              onClick={() => toggle(k)}
            >
              {k ? 'Retention' : 'PCE'}
            </button>
          ))}
        </div>
        <div className="switcher">
          {[80, 95].map((k) => (
            <button
              key={k}
              className={level === k ? 'current' : ''}
              aria-pressed={level === k}
              onClick={() => set(k)}
            >
              T<sub>{k}</sub>
            </button>
          ))}
        </div>
        {!guide && (
          <Csv
            name={filename}
            get={() =>
              csvText(
                [
                  'trace_id',
                  'sample_1_based',
                  'elapsed_h',
                  'pce_percent',
                  'retention_vs_first_percent',
                  'credit',
                ],
                y.map((p, i) => [id, i + 1, x[i], p, norm[i], ageCredit]),
              )
            }
          />
        )}
      </div>
      <div className="cv-grid">
        <div>
          <TracePlot
            key={filename + '-' + level}
            title={
              'MPPT trace ' +
              id +
              ' · ' +
              (relative ? 'retention' : 'PCE') +
              ' · ' +
              level +
              '% of first reading'
            }
            x={x}
            y={shown}
            start={hit >= 0 ? hit : 899}
            filename={filename + (relative ? '-retention' : '-pce')}
            threshold={threshold}
            xTitle="Time from first reading (h)"
            yTitle={relative ? 'PCE retention (%)' : 'Tracked PCE (%)'}
            xUnit="h"
            unit="%"
            markers={hit >= 0 ? [{ x: x[hit], y: shown[hit], label: h }] : []}
          />
          <div className="cv-note">
            <i className="cv-rule" /> {level}% of the first reading = {threshold.toFixed(2)}
            {relative ? '% retention' : '% PCE'}. The first and last of 900 ten-minute samples are 149 h
            50 min apart.
          </div>
        </div>
        <div className="cv-info">
          <Row name="Maximum power point tracking" value="MPPT">
            The voltage tracks the maximum power point under illumination. T₈₀ and T₉₅ describe the time
            until efficiency drops to 80% and 95% of its reference value.
          </Row>
          <Row name="PCE · first → last" value={y[0].toFixed(2) + ' → ' + y.at(-1)!.toFixed(2) + '%'}>
            The final efficiency is {norm.at(-1)!.toFixed(1)}% of the first reading. Test duration alone
            does not give the lifetime.
          </Row>
          <Row
            name={
              <>
                First T<sub>{level}</sub> crossing
              </>
            }
            value={h}
          >
            {hit < 0
              ? 'The trace stays above this threshold through the observation window. No lifetime is extrapolated.'
              : 'The signal first reaches or falls below ' +
                level +
                '% of its initial value between ' +
                +x[hit - 1].toFixed(2) +
                ' h and ' +
                h +
                (norm.at(-1)! > level
                  ? '. It ends above the threshold.'
                  : '. It ends at or below the threshold.')}{' '}
            Atlas calculates crossings relative to the first sample. A crossing alone cannot establish
            irreversible failure.
          </Row>
          <Row name="Loss from peak" value={stats.loss.toFixed(2) + '%'}>
            The authors use the mean of the three highest readings ({stats.peak.toFixed(2)}% PCE) as
            their reference for final loss. It differs from the first reading.
          </Row>
        </div>
      </div>
      <div className="cv-foot">
        <span>
          Hartono et al. (2023) · <DOI href={age}>Zenodo v1.0</DOI> · <Ref href={by}>CC BY 4.0</Ref>.
          Authors cleaned, resampled and interpolated gaps. Atlas converted the data and calculated
          relative times and retention.
        </span>
        <span>
          <DOI href="https://doi.org/10.1038/s41467-023-40585-3">Study</DOI> ·{' '}
          <DOI href={isos}>ISOS stability guidance</DOI> · <a href="#stability">Reported lifetimes →</a>
        </span>
      </div>
    </>
  )
}
function MPPT({
  initial,
  guide,
  index,
  navigate,
}: {
  initial?: string
  guide: boolean
  index: Index
  navigate?: (id: number) => void
}) {
  if (initial && (!/^\d+$/.test(initial) || +initial >= index.count))
    return (
      <p>
        Trace not found. <a href="#curves/mppt/402">View example trace 402</a>
      </p>
    )
  const id = initial ? +initial : 402
  const file = agePath(Math.floor(id / index.chunkSize))
  return (
    <>
      <div className="cv-tools">
        <h3>Operational stability {guide ? '· Trace 402' : ''}</h3>
        {!guide && <AgeSelect key={id} id={id} max={index.count - 1} navigate={navigate!} />}
      </div>
      {!guide && (
        <div className="cv-preset">
          <span>Trace IDs 0–2,244</span> <a href="#curves/mppt/402">Early decline</a>{' '}
          <a href="#curves/mppt/476">Later decline</a> <a href="#curves/mppt/271">Recovery above 80%</a>{' '}
          <a href={'#curves/mppt/' + index.rows.find((r) => r.loss < 3)!.id}>Low final loss</a>
        </div>
      )}
      <File<number[][]> url={file}>
        {(block) => <Aging id={id} index={index} guide={guide} values={block[id % index.chunkSize]} />}
      </File>
      {!guide && (
        <Forecast id={id}>
          <TraceDirectory index={index} id={id} />
        </Forecast>
      )}
    </>
  )
}
const measures = { pce: 'PCE', voc: 'Voc', jsc: 'Jsc', ff: 'Fill factor' } as const
type Measure = keyof typeof measures
function Daily({ data, guide }: { data: Test[]; guide: boolean }) {
  const [metric, choose] = useState<Measure>('pce')
  const [a, b] = data
  const y = retention(a[metric])!,
    y2 = retention(b[metric])!,
    h = crossing(a.pce, 80)!
  const end = (d: Test, k: Measure) => retention(d[k])!.at(-1)!
  const name = measures[metric]
  return (
    <>
      <div className="cv-tools">
        <h3>What changed during ageing?</h3>
        <div>
          <div className="switcher">
            {(Object.keys(measures) as Measure[]).map((k) => (
              <button
                key={k}
                className={k === metric ? 'current' : ''}
                aria-pressed={metric === k}
                onClick={() => choose(k)}
              >
                {measures[k]}
              </button>
            ))}
          </div>
          {!guide && (
            <Csv
              name="perla-daily"
              get={() =>
                csvText(
                  [
                    'test',
                    'device',
                    'day',
                    'pce_percent',
                    'voc_V',
                    'jsc_mA_cm2',
                    'ff_percent',
                    'credit',
                  ],
                  data.flatMap((d) =>
                    d.day.map((v, i) => [
                      d.id,
                      d.device,
                      v,
                      d.pce[i],
                      d.voc[i],
                      d.jsc[i],
                      d.ff[i],
                      lifeCredit,
                    ]),
                  ),
                )
              }
            />
          )}
        </div>
      </div>
      <div className="cv-grid">
        <div>
          <div className="cv-legend">
            <span>Control</span>
            <span>Modified</span>
          </div>
          <TracePlot
            title={name + ' retention · Control (indigo) and modified (teal)'}
            x={a.day}
            y={y}
            second={y2}
            labels={['Control', 'Modified']}
            xTitle="Reported test day"
            yTitle={name + ' relative to day 1 (%)'}
            xUnit="d"
            unit="%"
            start={29}
            filename={'perla-' + metric}
            threshold={metric === 'pce' ? 80 : undefined}
            markers={metric === 'pce' ? [{ x: a.day[h], y: y[h], label: 'Day ' + a.day[h] }] : []}
          />
          <div className="cv-note">
            Two unencapsulated devices in air. Each dot represents a daily checkpoint. The lines connect
            those observations.
          </div>
        </div>
        <div className="cv-info">
          <Row
            name={'Day 30 · ' + name}
            value={y.at(-1)!.toFixed(1) + '% vs ' + y2.at(-1)!.toFixed(1) + '%'}
          >
            Each device uses its own day 1 value as 100%. Day 1 is the earliest reported checkpoint.
          </Row>
          <Row name="80% PCE threshold" value={'Days ' + a.day[h - 1] + '–' + a.day[h]}>
            The control crosses between daily readings. The modified device remains above 80% through
            day 30. These comparisons use day 1 and do not establish a reported T₈₀.
          </Row>
          <Row name="Largest relative change" value="Control">
            J<sub>sc</sub> falls by {(100 - end(a, 'jsc')).toFixed(1)}%, FF by{' '}
            {(100 - end(a, 'ff')).toFixed(1)}% and V<sub>oc</sub> by {(100 - end(a, 'voc')).toFixed(1)}
            %. Compare the components to see which tracks the efficiency loss.
          </Row>
          <Row name="Testing a mechanism" value="">
            A drop in current motivates checks of absorption and charge collection. Compare
            before-and-after EQE and optical spectra on the same device before inferring a cause.
          </Row>
        </div>
      </div>
      <div className="cv-foot">
        <span>
          Shabih et al. · <DOI href={a.url}>PERLA Extract v2</DOI> ·{' '}
          <DOI href={'https://doi.org/' + a.doi}>Original study</DOI>. Atlas selected two daily series
          and normalized to day 1.
        </span>
        <span>
          <a href="#curves/mppt">Continuous MPPT →</a>
        </span>
      </div>
    </>
  )
}
function View({
  mode,
  initial,
  guide = false,
  navigate,
}: {
  mode: Mode
  initial?: string
  guide?: boolean
  navigate?: (id: number) => void
}) {
  if (mode === 'mppt')
    return (
      <File<Index> url="./curves/age/index.json">
        {(index) => <MPPT {...{ index, initial, guide, navigate }} />}
      </File>
    )
  if (mode === 'lifetime')
    return <File<Test[]> url="./curves/perla.json">{(data) => <Daily {...{ data, guide }} />}</File>
  return (
    <File<{ curves: Curve[] }> url="./curves/cambridge.json">
      {(s) =>
        mode === 'eqe' && !guide ? (
          <File<Spectrum[]> url={openEQE}>
            {(extra) => <Measurement data={[...extra, ...s.curves]} {...{ mode, initial, guide }} />}
          </File>
        ) : (
          <Measurement data={s.curves} {...{ mode, initial, guide }} />
        )
      }
    </File>
  )
}
export const seriesInfo = {
  jv: { source: 'University of Cambridge', count: 3, href: cam },
  eqe: { source: 'University of Cambridge', count: camEQE + counts.openEQE, href: cam },
  mppt: { source: 'Hartono et al. · Zenodo', count: 2245, href: age },
  lifetime: { source: 'PERLA Extract v2', count: 2, href: 'https://doi.org/10.1021/acsaem.9b01928' },
} as const
function Tabs({ active, select }: { active: Tab; select?: (v: Tab) => void }) {
  return (
    <div role="group" aria-label="Measurement guide" className="cv-tabs">
      {(Object.keys(tabs) as Tab[])
        .filter((k) => select || k !== 'structure')
        .map((k) => {
          const [name, Icon] = tabs[k]
          const title = (
            <>
              <Icon size={17} />
              {name}
            </>
          )
          return select ? (
            <button key={k} aria-pressed={k === active} onClick={() => select(k)}>
              {title}
            </button>
          ) : (
            <a key={k} aria-current={k === active ? 'page' : undefined} href={'#curves/' + k}>
              {title}
              {k !== 'structure' && (
                <small>
                  {(k === 'jv'
                    ? totalJV
                    : k === 'mppt'
                      ? 2245 + counts.age
                      : k === 'lifetime'
                        ? 2 + counts.outdoorSeries + counts.hzbSeries - counts.hzbScans
                        : seriesInfo[k].count
                  ).toLocaleString('en-US')}
                </small>
              )}
            </a>
          )
        })}
    </div>
  )
}
export function PVGuide() {
  const [active, select] = useState<Tab>('structure')
  return (
    <section className="panel cv-shell cv-guide">
      <div className="cv-heading">
        <h2>How a solar cell works</h2>
        <a href={'#curves/' + (active === 'structure' ? 'jv' : active)}>
          Explore curves <ArrowUpRight size={17} />
        </a>
      </div>
      <Tabs active={active} select={select} />
      {active !== 'structure' && (
        <div className="guideSource">
          <span>Curve data</span> <DOI href={seriesInfo[active].href}>{seriesInfo[active].source}</DOI>
        </div>
      )}
      {active === 'structure' ? <DeviceStack /> : <View mode={active} guide />}
    </section>
  )
}
export function Curves() {
  const [hash, update] = useState(location.hash)
  useEffect(() => {
    const onChange = () => update(location.hash)
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  const [, route, initial] = hash.split('/')
  const mode = route || 'solar'
  const extra = [
    'solar',
    'field',
    'hzb-jv',
    ...(counts.age ? ['accelerated'] : []),
    ...(counts.outdoorSeries ? ['outdoor'] : []),
  ].includes(mode)
  const active: Mode =
    mode === 'accelerated'
      ? 'mppt'
      : mode === 'outdoor' || mode === 'field'
        ? 'lifetime'
        : mode === 'eqe' || mode === 'mppt' || mode === 'lifetime'
          ? mode
          : 'jv'
  const links =
    active === 'eqe'
      ? []
      : active === 'jv'
        ? [
            ['jv', 'Cambridge · 3'],
            ['solar', 'SolarChemDX · ' + counts.solarScans.toLocaleString('en-US')],
            ['hzb-jv', 'HZB · ' + counts.hzbScans.toLocaleString('en-US')],
          ]
        : active === 'mppt'
          ? [
              ['mppt', 'Hartono · 150 h'],
              ...(counts.age ? [['accelerated', 'Temperature cycles']] : []),
              ['field', 'HZB monitoring'],
            ]
          : [
              ['lifetime', 'PERLA · daily'],
              ['field', 'HZB · indoor & outdoor'],
              ...(counts.outdoorSeries ? [['outdoor', 'TESTARE · modules']] : []),
              ...(counts.t80 ? [['endpoints', 'SUSTech · T₈₀']] : []),
            ]

  return (
    <>
      <div className="sectionBar curveBar">
        <Tabs active={active} />
        {extra || active === 'eqe' ? (
          <a className="sectionSource" href="#sources/credits">
            Sources &amp; licenses <ArrowUpRight size={14} />
          </a>
        ) : (
          <a className="sectionSource" href={seriesInfo[active].href} target="_blank" rel="noreferrer">
            <span>Curve data</span>
            {seriesInfo[active].source}
            <ArrowUpRight size={14} />
          </a>
        )}
      </div>
      {!!links.length && (
        <div className="ex-sublinks">
          {links.map(([key, label]) => (
            <a
              key={key}
              aria-current={(extra ? mode : active) === key ? 'page' : undefined}
              href={key === 'endpoints' ? '#endpoints' : '#curves/' + key}
            >
              {label}
            </a>
          ))}
        </div>
      )}
      {extra ? (
        <ExtraView key={hash} mode={mode === 'solar' ? 'scans' : mode} />
      ) : (
        <section className="panel cv-shell">
          <View
            mode={active}
            initial={initial}
            navigate={(id) => {
              location.hash = 'curves/mppt/' + id
              update(location.hash)
            }}
          />
        </section>
      )}
      <div className="curveTail">
        <p className="footnote">
          The {totalSeries.toLocaleString('en-US')} series include repeated scans and monitoring
          summaries. Each collection retains its own sample IDs.
        </p>
        <a href="#sources">
          <Download size={15} />
          Data &amp; licenses
        </a>
      </div>
    </>
  )
}
export function CurveSources({ view }: { view: 'files' | 'credits' }) {
  if (view === 'credits')
    return (
      <div className="dlCurveCredits">
        <h3>Cambridge · J–V and EQE</h3>
        <p>
          D. Kim et al. (2025),{' '}
          <DOI href={cam}>
            Molecular Dipole Buffer Layer Enabling Compact Interfaces in Perovskite Solar Cells
          </DOI>
          , Apollo. Atlas converted selected numerical columns to JSON.{' '}
          <strong>Noncommercial use only</strong> under <Ref href={nc}>CC BY-NC 4.0</Ref>. Keep the
          attribution, license and changes with the data.
        </p>
        <h3 id="sources/eqe" tabIndex={-1}>
          Bath &amp; Zenodo · EQE and IPCE
        </h3>
        <p>
          Atlas retained the reported signs and wavelength grids. Two spectra have quality warnings.
          Cite the dataset for each spectrum you use and retain its license.
        </p>
        <File<SpectrumNotice> url={eqeNotice}>
          {(data) => (
            <div className="eqe-credits">
              {data.sources.map((t) => {
                const credit =
                  t.authors[0].split(',')[0] +
                  (t.authors.length > 1 ? ' et al.' : '') +
                  ' (' +
                  t.year +
                  '). ' +
                  t.title +
                  '. ' +
                  t.publisher +
                  '.'
                const link = 'https://doi.org/' + t.doi
                return (
                  <div key={t.filename}>
                    <p>
                      <strong>{t.group}</strong> · {t.curves.length}{' '}
                      {t.curves.length === 1 ? 'spectrum' : 'spectra'}
                      <br />
                      {credit} <DOI href={link}>{t.doi}</DOI> ·{' '}
                      <Ref href={t.licenseUrl}>{t.license}</Ref> ·{' '}
                      <DOI href={t.download}>Original file</DOI>
                    </p>
                    <CopyButton
                      label="Copy citation"
                      text={
                        credit +
                        ' ' +
                        link +
                        ' · ' +
                        t.license +
                        ' ' +
                        t.licenseUrl +
                        ' · ' +
                        t.filename +
                        ' · Numerical columns selected and converted to JSON by Atlas.'
                      }
                    />
                  </div>
                )
              })}
            </div>
          )}
        </File>
        <h3>Zenodo · MPPT ageing</h3>
        <p>
          N. T. P. Hartono et al. (2023),{' '}
          <DOI href={age}>Perovskite Solar Cells Ageing Dataset v1.0</DOI>,{' '}
          <Ref href={by}>CC BY 4.0</Ref>. Atlas converted the cleaned traces to compressed JSON. The
          index uses PvkSOM companion statistics with their{' '}
          <Ref href="./curves/age/NOTICE.txt">BSD notice and credits</Ref>.
        </p>
        <h3>PERLA · Daily stability</h3>
        <p>
          Atlas selected two 30-day series from{' '}
          <DOI href="https://doi.org/10.1021/acsaem.9b01928">one study</DOI>. Retention uses day 1 as
          the reference. The checkpoint CSV includes the full set of measurements.
        </p>
      </div>
    )
  return (
    <section className="cv-sources" id="sources/curves" tabIndex={-1}>
      <div className="dlHeading">
        <h2>
          <ChartLine size={19} />
          Experimental curves
        </h2>
        <span>Separate from device exports</span>
      </div>
      <div className="dlRow">
        <div>
          <h3>J–V &amp; EQE · Cambridge</h3>
          <p>
            {seriesInfo.jv.count} scans · {camEQE} spectra · <Ref href={nc}>CC BY-NC 4.0</Ref>
          </p>
        </div>
        <a
          className="dlFile"
          download
          href="./curves/cambridge.json"
          aria-label="Download Cambridge J–V and EQE series as JSON"
        >
          <Download size={15} /> JSON
        </a>
      </div>
      <div className="dlRow">
        <div>
          <h3>EQE &amp; IPCE · Bath and Zenodo</h3>
          <p>
            {counts.openEQE} spectra · {counts.eqePoints.toLocaleString('en-US')} points ·{' '}
            <Ref href={by}>CC BY 4.0</Ref> ·{' '}
            <a href={eqeNotice} download>
              Source files &amp; checksums
            </a>
          </p>
        </div>
        <a
          download
          className="dlFile"
          href={openEQE}
          aria-label="Download EQE spectra from Bath and Zenodo"
        >
          <Download size={15} /> JSON
        </a>
      </div>
      <div className="dlRow">
        <div>
          <h3>MPPT · Zenodo</h3>
          <p>
            {seriesInfo.mppt.count.toLocaleString('en-US')} traces ·{' '}
            <a href="#curves/mppt">
              Trace CSV <ArrowUpRight size={13} />
            </a>
          </p>
        </div>
        <a
          className="dlFile"
          download
          href="./curves/age/index.json"
          aria-label="Download MPPT trace index as JSON"
        >
          <Download size={15} /> Index JSON
        </a>
      </div>
      <details className="dlDetails">
        <summary>Download MPPT by ID · 45 blocks</summary>
        <p>
          Each gzip file holds up to 50 PCE arrays. Sample i starts at zero and represents i × 10
          minutes from the first reading. Keep the{' '}
          <a href="./curves/age/NOTICE.txt" download>
            notice ↓
          </a>{' '}
          with these files.
        </p>
        <div className="cv-files">
          {Array.from({ length: 45 }, (_, i) => (
            <a key={i} download href={agePath(i)}>
              {i * 50}–{Math.min(i * 50 + 49, seriesInfo.mppt.count - 1)}
            </a>
          ))}
        </div>
      </details>
      <div className="dlRow">
        <div>
          <h3>Daily stability · PERLA</h3>
          <p>
            {seriesInfo.lifetime.count} series ·{' '}
            <a href="#curves/lifetime">
              Compare series <ArrowUpRight size={13} />
            </a>
          </p>
        </div>
        <a
          className="dlFile"
          download
          href="./curves/perla.json"
          aria-label="Download daily stability series as JSON"
        >
          <Download size={15} /> JSON
        </a>
      </div>
    </section>
  )
}

function TraceDirectory({ index, id }: { index: Index; id: number }) {
  const [filter, pick] = useState('all'),
    [order, sort] = useState('id'),
    [page, go] = useState(1),
    [size, setSize] = useState(10)
  const rows = index.rows.filter((r) =>
    filter === 'early'
      ? r.m80 !== null && r.m80 <= 1440
      : filter === 'later'
        ? r.m80 !== null && r.m80 > 1440
        : filter === 'recovered'
          ? r.m80 !== null && r.retained > 80
          : filter === 'above'
            ? r.m80 === null
            : true,
  )
  rows.sort((a, b) =>
    order === 'crossing'
      ? (a.m80 ?? Infinity) - (b.m80 ?? Infinity)
      : order === 'initial'
        ? b.first - a.first
        : order === 'final'
          ? b.end - a.end
          : order === 'retained'
            ? b.retained - a.retained
            : a.id - b.id,
  )
  return (
    <div className="cv-directory">
      <div className="cv-tools">
        <h3>Browse MPPT traces</h3>
        <div>
          <select
            value={filter}
            aria-label="Filter by 80% crossing"
            onChange={(e) => {
              pick(e.target.value)
              go(1)
            }}
          >
            <option value="all">All traces</option>
            <option value="early">Crossed by 24 h</option>
            <option value="later">Crossed after 24 h</option>
            <option value="above">Stayed above 80%</option>
            <option value="recovered">Crossed, ended above 80%</option>
          </select>
          <select
            aria-label="Sort traces"
            value={order}
            onChange={(e) => {
              sort(e.target.value)
              go(1)
            }}
          >
            <option value="id">Trace ID</option>
            <option value="initial">Highest initial PCE</option>
            <option value="final">Highest final PCE</option>
            <option value="retained">Highest retention</option>
            <option value="crossing">Earliest 80% crossing</option>
          </select>
          <Csv
            name={'atlas-mppt-' + filter}
            get={() =>
              csvText(
                [
                  'trace_id',
                  'first_pce_pct',
                  'last_pce_pct',
                  'final_retention_pct',
                  'first_at_or_below_80_min',
                  'first_at_or_below_95_min',
                  'credit',
                ],
                rows.map((r) => [
                  r.id,
                  r.first,
                  r.end,
                  r.retained,
                  r.m80 ?? '',
                  r.m95 ?? '',
                  ageCredit +
                    ' First threshold times relative to first sample. Blank if never reached.',
                ]),
              )
            }
          />
        </div>
      </div>
      <p>
        Of 1,303 traces that reached 80% of the first reading or lower, 166 ended above 80%. A dash
        means no crossing within the window. Select a trace ID to inspect the full series.
      </p>
      <div className="tableScroll">
        <table aria-label="MPPT trace directory">
          <thead>
            <tr>
              <th>Trace ID</th>
              <th>First PCE</th>
              <th>Final PCE</th>
              <th>Final retention</th>
              <th>First ≤80%</th>
              <th>First ≤95%</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice((page - 1) * size, page * size).map((r) => (
              <tr key={r.id} className={r.id === id ? 'selected' : ''}>
                <td>
                  <a
                    href={'#curves/mppt/' + r.id}
                    onClick={() => {
                      if (id === r.id) window.scrollTo(0, 0)
                    }}
                  >
                    #{r.id}
                  </a>
                </td>
                <td>{r.first.toFixed(2)}%</td>
                <td>{r.end.toFixed(2)}%</td>
                <td>{r.retained.toFixed(2)}%</td>
                {[r.m80, r.m95].map((t, i) => (
                  <td key={i}>{t === null ? '—' : (t / 60).toFixed(2) + ' h'}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager {...{ page, go, size, setSize, count: rows.length }} />
    </div>
  )
}
