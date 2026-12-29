import React, { useState, useRef, useEffect, useMemo } from 'react'
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ArrowDown,
  ArrowUp,
  Columns3,
  Search,
  SlidersHorizontal,
  X,
  Download,
  FileJson,
  FileSpreadsheet,
  Check,
  Plus,
  SquareArrowOutUpRight,
  ChevronUp,
  Database,
} from 'lucide-react'
import {
  type Device,
  type Query,
  reset,
  fmt,
  save,
  sortRows,
  PERLA,
  DATA,
  architectures,
  sourceNames,
  reportedT80,
} from './data'

export function Dialog({
  title,
  children,
  close,
  wide = false,
}: {
  title: string
  children: React.ReactNode
  close: () => void
  wide?: boolean
}) {
  const el = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = el.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={el}
      className={'modal' + (wide ? ' wide' : '')}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div>
        <div className="modalTitle">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        <div className="modalBody">{children}</div>
      </div>
    </dialog>
  )
}
export function Drop({
  title,
  primary = false,
  children,
  disabled = false,
}: {
  title: React.ReactNode
  primary?: boolean
  children: React.ReactNode
  disabled?: boolean
}) {
  const [open, set] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    function outside(e: Event) {
      if (!ref.current?.contains(e.target as Node)) set(false)
    }
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') set(false)
    }
    window.addEventListener('pointerdown', outside)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('pointerdown', outside)
      window.removeEventListener('keydown', key)
    }
  }, [])
  return (
    <div className="drop" ref={ref}>
      <button
        className={'btn ' + (primary ? 'primary' : 'small')}
        disabled={disabled}
        aria-expanded={open}
        onClick={() => set(!open)}
      >
        {title}
        <ChevronDown size={16} />
      </button>
      {open && (
        <div
          className="menu"
          onClick={() => {
            if (primary) set(false)
          }}
        >
          {children}
        </div>
      )}
    </div>
  )
}
export function Export({ rows, full = false }: { rows: Device[]; full?: boolean }) {
  return (
    <Drop
      title={
        <>
          <Download size={19} />
          Export data
        </>
      }
      primary
      disabled={!rows.length}
    >
      <div className="menulabel">{fmt(rows.length)} records · all fields</div>
      <button onClick={() => save(rows, 'csv')}>
        <FileSpreadsheet />
        CSV spreadsheet
      </button>
      <button onClick={() => save(rows, 'json')}>
        <FileJson />
        JSON records
      </button>
      {full && (
        <a href={DATA} download>
          <Database />
          Parquet snapshot
        </a>
      )}
    </Drop>
  )
}
export function SearchBox({
  q,
  set,
  placeholder,
}: {
  q: string
  set: (v: string) => void
  placeholder: string
}) {
  return (
    <div className="search">
      <Search size={19} />
      <input
        type="text"
        aria-label={placeholder}
        placeholder={placeholder}
        value={q}
        onChange={(e) => set(e.target.value)}
      />
      {q && (
        <button aria-label="Clear search" onClick={() => set('')}>
          <X size={17} />
        </button>
      )}
    </div>
  )
}
export function Formula({ v }: { v: string | null }) {
  if (!v) return <span className="muted">Not specified</span>
  // Bind a coefficient to its element or closing bracket. Keep percentages and dimensional labels on the baseline.
  return (
    <>
      {v.split(/(\d+(?:\.\d+)?(?:[−-]x)?|(?<=[Ilr])x)/g).map((s, i, pieces) => {
        if (i % 2 === 0) return s
        if (/^(?:D(?:\b|\/)|\s*(?:mol\s*)?%)/i.test(pieces[i + 1] ?? '') || (i === 1 && !pieces[0]))
          return s
        return <sub key={i}>{s}</sub>
      })}
    </>
  )
}
export function compositionHint(d: Device) {
  if (!d.composition_note || !d.composition) return null
  const note = d.composition_note
  return note.startsWith('Nominal')
    ? 'Nominal composition'
    : note.startsWith('Absorber from')
      ? 'From ion coefficients'
      : note.startsWith('Partial')
        ? 'Partial composition'
        : note.startsWith('Reported halide')
          ? 'Halide fractions sum to 1'
          : note.startsWith('Source shorthand')
            ? 'Source shorthand'
            : note.startsWith('Source ion')
              ? 'Check source ratios'
              : 'Ratios unspecified'
}
function Block({
  label,
  children,
  initial = true,
}: {
  label: string
  children: React.ReactNode
  initial?: boolean
}) {
  const [open, set] = useState(initial)
  return (
    <div className="block">
      <button className="blockTitle" aria-expanded={open} onClick={() => set(!open)}>
        {label}
        {open ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
      </button>
      {open && <div className="blockContent">{children}</div>}
    </div>
  )
}
function Slider({
  value,
  extent,
  update,
  label,
  bins,
  step,
}: {
  value: number[]
  extent: number[]
  update: (v: [number, number]) => void
  label: string
  bins?: number[]
  step: number
}) {
  const [a, b] = extent,
    [lo, hi] = value
  const pct = (v: number) => (100 * (v - a)) / (b - a)
  const bound = (i: number, n: number) =>
    i === 0 ? Math.min(hi, Math.max(a, n)) : Math.min(b, Math.max(lo, n))
  const change = (i: number, n: number) => {
    n = bound(i, n)
    update(i === 0 ? [n, hi] : [lo, n])
  }
  const max = bins ? Math.max(...bins, 1) : 1
  const title = (i: number) => (i ? 'Maximum ' : 'Minimum ') + label
  return (
    <div className="slider">
      {bins && (
        <>
          <div className="histogram" aria-label="PCE histogram">
            {bins.map((x, k) => (
              <i
                key={k}
                style={{ height: (100 * x) / max + '%', opacity: k < lo - 1 || k > hi ? 0.28 : 1 }}
                title={k + '–' + (k + 1) + '% · ' + fmt(x) + ' records'}
              />
            ))}
          </div>
          <div className="ticks">
            {[0, 5, 10, 15, 20, 25, 30, 37].map((x) => (
              <span key={x} style={{ left: pct(x) + '%' }}>
                {x}
              </span>
            ))}
          </div>
        </>
      )}
      <div className="track">
        <div className="line">
          <div style={{ left: pct(lo) + '%', right: 100 - pct(hi) + '%' }} />
        </div>
        {value.map((v, i) => (
          <input
            key={i}
            type="range"
            aria-label={title(i) + ' slider'}
            min={a}
            max={b}
            step={step}
            value={v}
            style={{ zIndex: i === 0 && hi === b && lo === hi ? 2 : 1 }}
            onChange={(e) => change(i, +e.target.value)}
          />
        ))}
      </div>
      <div className="rangeInputs">
        {value.map((v, i) => (
          <React.Fragment key={i}>
            {i === 1 && <span>–</span>}
            <input
              key={v}
              aria-label={title(i)}
              type="number"
              min={a}
              max={b}
              step={step}
              defaultValue={v}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
              onBlur={(e) => {
                const el = e.currentTarget
                let n = el.valueAsNumber
                if (!Number.isFinite(n)) n = v
                if (step === 1) n = Math.round(n)
                change(i, n)
                el.value = String(bound(i, n))
              }}
            />
          </React.Fragment>
        ))}
      </div>
    </div>
  )
}
export type Patch = (q: Partial<Query>) => void
export function Filters({
  f,
  patch,
  all,
  rows,
}: {
  f: Query
  patch: Patch
  all: Device[]
  rows: Device[]
}) {
  const counts = useMemo(() => {
    const x: Record<string, number> = {}
    for (const d of all) for (const key of [d.source, d.architecture]) x[key] = (x[key] || 0) + 1
    x.t80 = all.filter(reportedT80).length
    return x
  }, [all])
  const otherDesigns = useMemo(() => {
    const totals = new Map<string, number>()
    for (const d of all)
      if (d.architecture === 'Other' && d.design) totals.set(d.design, (totals.get(d.design) || 0) + 1)
    return [...totals].sort((a, b) => b[1] - a[1])
  }, [all])
  const bins = useMemo(() => {
    const x = new Array(37).fill(0)
    for (const d of rows) if (d.pce != null) x[Math.floor(d.pce)]++
    return x
  }, [rows])
  const options = (key: 'sources' | 'arches', opts: string[]) =>
    opts.map((o) => (
      <label className="check" key={o}>
        <input
          type="checkbox"
          checked={f[key].includes(o)}
          onChange={(e) =>
            patch({ [key]: e.target.checked ? [...f[key], o] : f[key].filter((x) => x !== o) })
          }
        />
        {key === 'sources' && <i className={'dot ' + (o === 'PDP' ? '' : 'perla')} />}
        <span title={key === 'sources' ? sourceNames[o as Device['source']] : undefined}>{o}</span>
        <span className="count" title="In the complete snapshot">
          {fmt(counts[o] || 0)}
        </span>
      </label>
    ))
  return (
    <div className="filters panel">
      <div className="filterHeading">
        <SlidersHorizontal size={22} />
        <h2>Filters</h2>
        <button className="link" onClick={() => patch({ ...reset, material: undefined })}>
          Reset
        </button>
      </div>
      <Block label="Data source">
        {options('sources', ['PDP', 'PERLA'])}
        <a className="filterHelp" href="#download">
          PDP · Perovskite Database Project
        </a>
      </Block>
      <Block label="Architecture">
        {options('arches', architectures)}
        <details className="filterHelp">
          <summary>What does Other include?</summary>
          {otherDesigns.map(([name, total]) => (
            <div className="designRow" key={name}>
              <span>{name === 'other' ? 'Labeled “other”' : name}</span>
              <span>{fmt(total)}</span>
            </div>
          ))}
          <p>Unspecified means the source gives no architecture label.</p>
        </details>
      </Block>
      <Block label="Stability">
        <label className="check">
          <input type="checkbox" checked={f.t80} onChange={() => patch({ t80: !f.t80 })} />
          Reported T₈₀ <span className="count">{fmt(counts.t80)}</span>
        </label>
        <a className="filterHelp" href="#stability">
          Browse lifetime data →
        </a>
      </Block>
      <Block label="PCE (%)">
        <Slider
          label="PCE"
          value={f.pce}
          bins={bins}
          step={0.1}
          extent={reset.pce}
          update={(pce) => patch({ pce })}
        />
      </Block>
      <Block label="Publication year">
        <Slider
          label="year"
          value={f.year}
          step={1}
          extent={reset.year}
          update={(year) => patch({ year })}
        />
      </Block>
      <Block label="Bandgap (eV)">
        <Slider
          label="bandgap"
          value={f.gap}
          step={0.01}
          extent={reset.gap}
          update={(gap) => patch({ gap })}
        />
      </Block>
      <Block label="Device & test conditions">
        {(
          [
            ['oneSun', 'AM 1.5, 100 mW/cm²'],
            ['certified', 'Certified values'],
            ['lead_free', 'Lead-free'],
            ['flexible', 'Flexible'],
            ['semitransparent', 'Semitransparent'],
          ] as const
        ).map(([k, t]) => (
          <label className="check" key={k}>
            <input type="checkbox" checked={f[k]} onChange={() => patch({ [k]: !f[k] })} />
            {t}
          </label>
        ))}
      </Block>
    </div>
  )
}
export function Pager({
  page,
  size,
  count,
  go,
  setSize,
}: {
  page: number
  size: number
  count: number
  go: (n: number) => void
  setSize: (n: number) => void
}) {
  const pages = Math.max(1, Math.ceil(count / size))
  return (
    <div className="pager">
      <span>
        {fmt((page - 1) * size + 1)}–{fmt(Math.min(count, page * size))} of {fmt(count)}
      </span>
      <select
        aria-label="Rows per page"
        value={size}
        onChange={(e) => {
          setSize(+e.target.value)
          go(1)
        }}
      >
        {[10, 25, 50, 100].map((n) => (
          <option key={n} value={n}>
            {n} rows
          </option>
        ))}
      </select>
      <button
        className="icon"
        aria-label="Previous page"
        disabled={page <= 1}
        onClick={() => go(page - 1)}
      >
        <ChevronLeft />
      </button>
      <input
        key={page}
        aria-label="Page number"
        type="number"
        min="1"
        max={pages}
        defaultValue={page}
        onBlur={(e) => {
          const p = Math.max(1, Math.min(pages, Math.floor(+e.target.value)))
          go(p)
          e.target.value = String(p)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
      />{' '}
      / {fmt(pages)}
      <button
        className="icon"
        aria-label="Next page"
        disabled={page >= pages}
        onClick={() => go(page + 1)}
      >
        <ChevronRight />
      </button>
    </div>
  )
}
type K = keyof Device
const cols: Partial<Record<K, string>> = {
  composition: 'Composition',
  architecture: 'Architecture',
  pce: 'PCE (%)',
  voc: 'Vₒ꜀ (V)',
  jsc: 'Jₛ꜀ (mA cm⁻²)',
  ff: 'FF (%)',
  year: 'Year',
  source: 'Source',
  gap: 'Bandgap (eV)',
  etl: 'ETL',
  htl: 'HTL',
  id: 'Device ID',
  doi: 'DOI',
  spectra: 'Spectrum',
  intensity: 'Light (mW/cm²)',
  t80: 'T₈₀ (h)',
  t95: 'T₉₅ (h)',
  duration: 'Duration (h)',
  protocol: 'Protocol',
  light: 'Test light',
  bias: 'Load',
  atmosphere: 'Atmosphere',
  temperature: 'Temp. (°C)',
  humidity: 'RH (%)',
  ts80: 'Ts80 (h)',
  te80: 'Te80 (h)',
  area: 'Area (cm²)',
  journal: 'Journal',
}
const allColumns = Object.keys(cols) as K[]
const canonical = allColumns.slice(0, 8)
const lifeColumns: K[] = [
  'composition',
  't80',
  't95',
  'duration',
  'protocol',
  'light',
  'bias',
  'temperature',
  'atmosphere',
  'pce',
  'year',
]
const lifeOrder = [...lifeColumns, ...allColumns.filter((k) => !lifeColumns.includes(k))]
const headings = (k: K) =>
  k === 'voc' ? (
    <>
      V<sub>oc</sub> (V)
    </>
  ) : k === 'jsc' ? (
    <>
      J<sub>sc</sub> (mA cm⁻²)
    </>
  ) : (
    cols[k]
  )
export function value(d: Device, k: K): React.ReactNode {
  const x = d[k]
  if (k === 'composition') return <Formula v={d.composition} />
  if (x == null) return <span className="muted">—</span>
  if (k === 't80' && d.t80_note)
    return (
      <span className="flag" title={d.t80_note}>
        {x} · Check
      </span>
    )
  if (k === 'pce' && d.pce != null && d.pce > 27)
    return (
      <>
        {d.pce.toFixed(2)}{' '}
        <small className="lightNote">
          {d.design === 'Tandem' ? 'Tandem' : d.spectra || 'Light unspecified'}
        </small>
      </>
    )
  if (k === 'architecture')
    return <span className={'tag ' + x}>{x === 'Other' && d.design !== 'other' ? d.design : x}</span>
  if (k === 'source')
    return (
      <span className="source" title={sourceNames[d.source]}>
        <i className={'dot ' + (x === 'PDP' ? '' : 'perla')} />
        {x}
      </span>
    )
  if (typeof x === 'boolean') return x ? 'Yes' : 'No'
  if (typeof x === 'number' && ['pce', 'gap', 'voc', 'jsc', 'ff'].includes(k))
    return x > 0 && x < 0.005 ? x.toPrecision(3) : x.toFixed(k === 'voc' ? 3 : 2)
  if (k === 'doi')
    return (
      <a href={'https://doi.org/' + d.doi} target="_blank" rel="noreferrer">
        {x} <SquareArrowOutUpRight size={14} />
      </a>
    )
  return x
}
type Selection = { chosen: Device[]; toggle: (d: Device) => void }
export function Results({
  rows,
  chosen,
  toggle,
  f,
  patch,
  open,
  lifetime,
  clear,
}: {
  rows: Device[]
  f: Query
  patch: Patch
  open: (r: Device) => void
  lifetime?: 't80' | 't95' | 'duration' | 'stability'
  clear?: () => void
} & Selection) {
  const defaults = lifetime ? lifeColumns : canonical
  const firstKey: K = lifetime && lifetime !== 'stability' ? lifetime : lifetime ? 'duration' : 'year'
  const sequence: K[] = lifetime
    ? ['composition', firstKey, ...lifeOrder.filter((k) => k !== 'composition' && k !== firstKey)]
    : allColumns
  const [page, go] = useState(1),
    [size, setSize] = useState(10)
  const [columns, setColumns] = useState(defaults)
  const [order, setOrder] = useState<{ k: K; asc: boolean }>({ k: firstKey, asc: false })
  const display =
    !lifetime && f.t80
      ? (['composition', 't80', ...sequence.filter((k) => k !== 'composition' && k !== 't80')] as K[])
      : sequence
  const locked = (k: K) => k === 'composition' || (!lifetime && f.t80 && k === 't80')
  const visible = display.filter((k) => columns.includes(k) || locked(k))
  useEffect(() => {
    if (lifetime) {
      setOrder({ k: firstKey, asc: false })
      setColumns((prev) => (prev.includes(firstKey) ? prev : [...prev, firstKey]))
    }
  }, [lifetime, firstKey])
  useEffect(() => {
    if (!lifetime && !f.t80 && order.k === 't80' && !columns.includes('t80'))
      setOrder({ k: 'year', asc: false })
  }, [lifetime, f.t80, order.k, columns])
  const sorted = useMemo(() => sortRows(rows, order.k, order.asc), [rows, order])
  useEffect(() => go(1), [rows, order])
  const current = sorted.slice((page - 1) * size, page * size)
  return (
    <div className="results panel">
      <div className="toolbar">
        <SearchBox
          q={f.q}
          set={(q) => patch({ q })}
          placeholder="Search composition, DOI, or device ID"
        />
        <Drop
          title={
            <>
              <Columns3 size={17} />
              Columns
            </>
          }
        >
          {display.map((k) => (
            <label key={k} className="check">
              <input
                type="checkbox"
                checked={visible.includes(k)}
                disabled={locked(k)}
                onChange={() => {
                  setColumns(columns.includes(k) ? columns.filter((c) => c !== k) : [...columns, k])
                  if (order.k === k) setOrder({ k: 'composition', asc: true })
                }}
              />
              {headings(k)}
            </label>
          ))}
          <button
            className="link"
            onClick={() => {
              setColumns(defaults)
              setOrder({ k: firstKey, asc: false })
            }}
          >
            Restore defaults
          </button>
        </Drop>
      </div>
      {f.material && (
        <div className="exact">
          <button onClick={() => patch({ material: undefined })}>
            {f.material.key.toUpperCase()} · {f.material.value}
            <X size={14} />
          </button>
        </div>
      )}
      {rows.length ? (
        <>
          <div className="tableScroll">
            <table>
              <thead>
                <tr>
                  <th className="choice" title="Choose up to four devices">
                    <span className="visuallyHidden">Compare</span>
                  </th>
                  {visible.map((k) => (
                    <th
                      key={k}
                      aria-sort={order.k !== k ? 'none' : order.asc ? 'ascending' : 'descending'}
                    >
                      <button
                        onClick={() =>
                          setOrder({
                            k,
                            asc:
                              k === order.k
                                ? !order.asc
                                : typeof rows.find((d) => d[k] != null)?.[k] === 'string',
                          })
                        }
                      >
                        {headings(k)}
                        {order.k === k && (order.asc ? <ArrowUp size={15} /> : <ArrowDown size={15} />)}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {current.map((d) => (
                  <tr
                    key={d.id}
                    className={chosen.includes(d) ? 'selected' : ''}
                    onClick={() => open(d)}
                  >
                    <td className="choice" onClick={(e) => e.stopPropagation()}>
                      <input
                        aria-label={'Compare ' + d.id}
                        type="checkbox"
                        onChange={() => toggle(d)}
                        checked={chosen.includes(d)}
                        disabled={chosen.length >= 4 && !chosen.includes(d)}
                      />
                    </td>
                    {visible.map((k) => (
                      <td
                        key={k}
                        className={k === 'composition' ? 'formulaCell' : ''}
                        title={
                          k === 'composition'
                            ? [d.composition, d.composition_note].filter(Boolean).join(' · ')
                            : String(d[k] ?? 'Not reported')
                        }
                      >
                        {k === 'composition' ? (
                          <button className="formula" aria-label={'View ' + d.id}>
                            {value(d, k)}
                            {compositionHint(d) && (
                              <small className="formulaNote">{compositionHint(d)}</small>
                            )}
                          </button>
                        ) : k === 'doi' ? (
                          d.doi || '—'
                        ) : (
                          value(d, k)
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager {...{ page, go, size, setSize, count: rows.length }} />
        </>
      ) : (
        <div className="empty">
          <Search />
          <h3>No matching devices</h3>
          <button className="link" onClick={clear ?? (() => patch({ ...reset, material: undefined }))}>
            Clear filters and search
          </button>
        </div>
      )}
    </div>
  )
}
const fields: Partial<Record<K, string>> = {
  id: 'Device ID',
  source: 'Source',
  composition: 'Absorber',
  composition_note: 'Composition note',
  composition_raw: 'Source label',
  architecture: 'Architecture',
  design: 'Reported design',
  pce: 'PCE (%)',
  voc: 'Voc (V)',
  jsc: 'Jsc (mA cm⁻²)',
  ff: 'FF (%)',
  gap: 'Bandgap (eV)',
  gap_basis: 'Bandgap basis',
  spectra: 'Spectrum',
  intensity: 'Light (mW cm⁻²)',
  scan: 'PCE scan',
  certified: 'Certified values',
  area: 'Measured area (cm²)',
  module: 'Module',
  etl: 'Electron transport',
  htl: 'Hole transport',
  additives: 'Absorber additives',
  stack: 'Stack sequence',
  flexible: 'Flexible',
  semitransparent: 'Semitransparent',
  lead_free: 'Lead-free',
  stability: 'Stability tested',
  t80: 'Reported T₈₀ (h)',
  t80_note: 'T₈₀ check',
  t95: 'Reported T₉₅ (h)',
  duration: 'Exposure time (h)',
  ts80: 'Post-burn-in Ts80 (h)',
  te80: 'Extrapolated Te80 (h)',
  protocol: 'Test protocol',
  light: 'Stability test light',
  bias: 'Test load',
  temperature: 'Temperature (°C)',
  atmosphere: 'Atmosphere',
  humidity: 'Relative humidity (%)',
  year: 'Publication year',
  author: 'Lead author',
  journal: 'Journal',
  doi: 'DOI',
  dataset: 'Dataset',
  source_id: 'Source identifier',
  sample: 'Sample / observation',
  linked: 'Matched PERLA device',
  license: 'Source terms',
}
export function Inspect({
  rows,
  chosen,
  toggle,
  compare,
}: { rows: Device[]; compare: boolean } & Selection) {
  return (
    <>
      {compare && rows.length < 2 && (
        <p>Select two to four records using the table checkboxes to compare them side by side.</p>
      )}
      {!!rows.length && (
        <>
          <div className="inspectBtns">
            {rows.map((d) => (
              <button
                className="btn small"
                disabled={chosen.length === 4 && !chosen.includes(d)}
                key={d.id}
                onClick={() => toggle(d)}
              >
                {compare ? (
                  <X size={16} />
                ) : chosen.includes(d) ? (
                  <Check size={16} />
                ) : (
                  <Plus size={16} />
                )}
                {compare ? d.id : chosen.includes(d) ? 'Remove from comparison' : 'Add to comparison'}
              </button>
            ))}
            <Export rows={rows} />
          </div>
          <p className="muted">
            Check illumination, scan direction and device design before comparing PCE. A dash means the
            value is unavailable in this snapshot.
          </p>
          <div className="tableScroll">
            <table className="inspect">
              <tbody>
                {(Object.keys(fields) as K[])
                  .filter((k) =>
                    k === 'composition_raw'
                      ? rows.some(
                          (d) =>
                            d.composition_raw &&
                            d.composition_raw !== d.composition &&
                            !d.composition_raw.includes('nan'),
                        )
                      : ![
                          'linked',
                          'sample',
                          'design',
                          'composition_note',
                          't80_note',
                          'ts80',
                          'te80',
                          't95',
                          'duration',
                          'protocol',
                          'light',
                          'bias',
                          'temperature',
                          'atmosphere',
                          'humidity',
                        ].includes(k) || rows.some((d) => d[k] != null),
                  )
                  .map((k) => (
                    <tr key={k}>
                      <th>{fields[k]}</th>
                      {rows.map((d) => (
                        <td key={d.id}>
                          {k === 'source_id' && d.dataset === 'NOMAD' ? (
                            <a
                              href={'https://nomad-lab.eu/prod/v1/gui/entry/id/' + d.source_id}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {d.source_id}
                            </a>
                          ) : k === 'source_id' && d.source === 'PERLA' ? (
                            <a
                              href={PERLA + '/dev/' + d.doi?.replace('/', '--')}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {d.source_id}
                            </a>
                          ) : (
                            value(d, k)
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  )
}
