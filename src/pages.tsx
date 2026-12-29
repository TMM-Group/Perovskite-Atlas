import { useMemo, useState } from 'react'
import {
  Database,
  BookOpen,
  FileJson,
  FileSpreadsheet,
  ExternalLink,
  Download,
  Check,
  Copy,
  Sun,
  Layers,
} from 'lucide-react'
import {
  type Device,
  type Query,
  type MaterialKey,
  median,
  fmt,
  publications,
  norm,
  DATA,
  GIT,
  PERLA,
  save,
} from './data'
import { Pager, Formula, SearchBox, Export } from './ui'

type Props = { all: Device[]; explore: (q: Partial<Query>) => void }
function stats(rows: Device[], key: 'pce' | 'gap' | 'voc') {
  return median(rows.flatMap((d) => (d[key] == null ? [] : [d[key]])))
}
const groups = {
  composition: 'Absorber',
  etl: 'Electron transport layer',
  htl: 'Hole transport layer',
  additives: 'Absorber additives',
}
export function Materials({ all, explore }: Props) {
  const [key, choose] = useState<MaterialKey>('composition'),
    [q, set] = useState(''),
    [size, setSize] = useState(10),
    [page, go] = useState(1)
  const groupsData = useMemo(() => {
    const by = new Map<string, Device[]>()
    for (const d of all) {
      const v = d[key]
      if (!v) continue
      if (!by.has(v)) by.set(v, [])
      by.get(v)!.push(d)
    }
    return Array.from(by).sort((a, b) => b[1].length - a[1].length)
  }, [all, key])
  const filtered = groupsData.filter(([v]) => norm(v).includes(norm(q)))
  return (
    <>
      <div className="heading">
        <div>
          <h1>Materials</h1>
          <p>Browse reported compositions and layer sequences across the full snapshot.</p>
        </div>
      </div>
      <section className="panel directory">
        <div className="switcher">
          {(Object.keys(groups) as MaterialKey[]).map((k) => (
            <button
              key={k}
              className={k === key ? 'current' : ''}
              onClick={() => {
                choose(k)
                set('')
                go(1)
              }}
            >
              {groups[k]}
            </button>
          ))}
        </div>
        <div className="toolbar">
          <SearchBox
            q={q}
            set={(s) => {
              set(s)
              go(1)
            }}
            placeholder={'Search ' + groups[key].toLowerCase()}
          />
          <span className="muted">{fmt(filtered.length)} entries</span>
        </div>
        <div className="tableScroll">
          <table>
            <thead>
              <tr>
                <th>{groups[key]}</th>
                <th>Records</th>
                <th>Median PCE</th>
                <th>Median Voc</th>
                <th>Median gap</th>
                <th>DOIs</th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice((page - 1) * size, page * size).map(([v, rows]) => {
                const val = (k: 'pce' | 'voc' | 'gap', unit: string) => {
                  const x = stats(rows, k)
                  return x == null ? '—' : x.toFixed(k === 'voc' ? 3 : 2) + unit
                }
                return (
                  <tr key={v} onClick={() => explore({ material: { key, value: v } })}>
                    <td>
                      <button className="link">{key === 'composition' ? <Formula v={v} /> : v}</button>
                    </td>
                    <td>{fmt(rows.length)}</td>
                    <td>{val('pce', '%')}</td>
                    <td>{val('voc', ' V')}</td>
                    <td>{val('gap', ' eV')}</td>
                    <td>{fmt(publications(rows))}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {filtered.length ? (
          <Pager {...{ page, size, setSize, count: filtered.length, go }} />
        ) : (
          <div className="empty">
            No matches.{' '}
            <button className="link" onClick={() => set('')}>
              Clear search
            </button>
          </div>
        )}
      </section>
      <p className="footnote">
        Each row groups an exact material label. Spelling, stoichiometry and stack order can differ
        between sources. Each median uses available values across all test conditions.
      </p>
    </>
  )
}
export function Overview({ all, explore }: Props) {
  const [metric, choose] = useState<'records' | 'pce'>('records')
  const annual = useMemo(
    () =>
      Array.from({ length: 17 }, (_, i) => {
        const year = 2009 + i,
          rows = all.filter((d) => d.year === year)
        return { year, records: rows.length, pce: stats(rows, 'pce') }
      }),
    [all],
  )
  const high = Math.max(...annual.map((x) => x[metric] || 0))
  const indicators = [
    { icon: Database, name: 'Device records', value: fmt(all.length) },
    { icon: BookOpen, name: 'Distinct DOIs', value: fmt(publications(all)) },
    {
      icon: Layers,
      name: 'Absorber labels',
      value: fmt(new Set(all.map((d) => d.composition).filter(Boolean)).size),
    },
    { icon: Sun, name: 'Median PCE', value: stats(all, 'pce')?.toFixed(2) + '%' },
  ]
  return (
    <>
      <div className="heading">
        <div>
          <h1>Overview</h1>
          <p>Perovskite photovoltaics · Snapshot 1.0 · 29 December 2026</p>
        </div>
        <button className="btn primary" onClick={() => explore({})}>
          Explore devices
        </button>
      </div>
      <div className="panel metrics">
        {indicators.map(({ icon: Icon, name, value }) => (
          <div key={name}>
            <span>
              <Icon size={19} />
              {name}
            </span>
            <b>{value}</b>
          </div>
        ))}
      </div>
      <section className="panel article annual">
        <div className="row">
          <h2>Records by publication year</h2>
          <div className="switcher">
            <button onClick={() => choose('records')} className={metric === 'records' ? 'current' : ''}>
              Records
            </button>
            <button onClick={() => choose('pce')} className={metric === 'pce' ? 'current' : ''}>
              Median PCE
            </button>
          </div>
        </div>
        <div className="tableScroll">
          <div className="annualGraph">
            {annual.map(({ year, pce, records }) => {
              const x = metric === 'pce' ? pce : records
              return (
                <button
                  disabled={!records}
                  key={year}
                  onClick={() => explore({ year: [year, year] })}
                  title={year + ' · ' + fmt(records) + ' records'}
                >
                  <div style={{ height: Math.max(x ? 1 : 0, ((x || 0) * 100) / high) + '%' }}>
                    <b>{metric === 'pce' ? (pce != null ? pce.toFixed(1) + '%' : '—') : fmt(records)}</b>
                  </div>
                  <span>{year}</span>
                </button>
              )
            })}
          </div>
        </div>
        <p>
          Choose a bar to open that year. Coverage is concentrated in the historical archive. Annual
          counts describe this snapshot only. Medians include all illumination conditions and omit
          missing values.
        </p>
      </section>
      <div className="split">
        <section className="panel article">
          <h2>Device architecture</h2>
          {['n-i-p', 'p-i-n', 'Other'].map((s, i) => {
            const n = all.filter((d) => d.architecture === s).length
            return (
              <button key={s} className="archLine" onClick={() => explore({ arches: [s] })}>
                <b>{s}</b>
                <span>
                  <i
                    style={{
                      background: ['#453ef2', '#00baab', '#95a1b6'][i],
                      width: (n * 100) / all.length + '%',
                    }}
                  />
                </span>
                {fmt(n)}
              </button>
            )
          })}
        </section>
        <section className="panel article">
          <h2>Compare under consistent light</h2>
          <p>
            Indoor, concentrated and one-sun values appear together in the full table. Select an
            illumination condition to compare similar measurements.
          </p>
          <button className="link" onClick={() => explore({ oneSun: true })}>
            View AM 1.5 at 100 mW/cm²
          </button>
        </section>
      </div>
    </>
  )
}
export function Attribution() {
  return (
    <>
      <h2>Sources and attribution</h2>
      <h3>Perovskite Database Project</h3>
      <p>
        42,443 records from the{' '}
        <a href="https://doi.org/10.5281/zenodo.5837035" target="_blank" rel="noreferrer">
          v1.0.1 archive
        </a>{' '}
        and 676 later records from{' '}
        <a
          href="https://nomad-lab.eu/prod/v1/gui/search/perovskite-solar-cells-database"
          target="_blank"
          rel="noreferrer"
        >
          NOMAD
        </a>{' '}
        under{' '}
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
          CC BY 4.0
        </a>
        . Cite T. J. Jacobsson et al.,{' '}
        <a href="https://doi.org/10.1038/s41560-021-00941-3" target="_blank" rel="noreferrer">
          Nature Energy 7, 107–115 (2022)
        </a>
        , the archive and the original device papers.
      </p>
      <h3>PERLA Extract v2</h3>
      <p>
        The{' '}
        <a href={PERLA} target="_blank" rel="noreferrer">
          model-assisted, expert-reviewed reference set
        </a>{' '}
        supplied 256 eligible records from a 30-paper release. We linked 60 matches to manual entries and
        added 196 rows. This subset excludes population statistics and non-perovskite controls. It does
        not cover the full PERLA live feed.
      </p>
      <p>
        Credit S. Shabih et al.,{' '}
        <a href="https://doi.org/10.48550/arXiv.2601.17807" target="_blank" rel="noreferrer">
          An autonomous living database for perovskite photovoltaics
        </a>
        , the perla-extract authors and original papers. Only structured facts are included. See the{' '}
        <a href="./notices.txt" target="_blank" rel="noreferrer">
          repository licenses and notices
        </a>
        .
      </p>
      <h3>Atlas processing</h3>
      <p>
        TMM Group selected 35 fields, normalized units and DOIs, and retained one reported scan per PERLA
        device. Cross-source matches require a common DOI, compatible architecture and a unique match on
        PCE, Voc, Jsc and FF. Distinct source records can still describe the same physical device.
        Missing values remain blank in CSV and null in JSON and Parquet.
      </p>
    </>
  )
}
export function Downloads({ all, rows }: { all: Device[]; rows: Device[] }) {
  const [copied, set] = useState(false)
  const citation =
    'Perovskite Atlas v1.0, TMM Group (2026). Sources: T. J. Jacobsson et al., doi:10.1038/s41560-021-00941-3, archive v1.0.1 doi:10.5281/zenodo.5837035 and NOMAD (CC BY 4.0). S. Shabih et al., doi:10.48550/arXiv.2601.17807, PERLA Extract public-v2-2026-10-23. Accessed 2026-12-29. Selected fields, normalized units and linked records. ' +
    GIT
  return (
    <>
      <div className="heading">
        <div>
          <h1>Download</h1>
          <p>Snapshot 1.0 · 29 December 2026 · 35 fields</p>
        </div>
      </div>
      <div className="downloadGrid">
        <div className="stack">
          <section className="panel article">
            <h2>Complete dataset</h2>
            <p>{fmt(all.length)} device records with source identifiers and publication metadata.</p>
            {(['CSV', 'JSON', 'Parquet'] as const).map((s, i) => {
              const Icon = [FileSpreadsheet, FileJson, Database][i],
                body = (
                  <>
                    <Icon />
                    <span>
                      {s}
                      <small>
                        {
                          [
                            'Spreadsheet · unit-labeled columns',
                            'Structured records · nulls preserved',
                            'Compressed table · 1.66 MB',
                          ][i]
                        }
                      </small>
                    </span>
                    <Download size={18} />
                  </>
                )
              return s === 'Parquet' ? (
                <a className="fileRow" key={s} href={DATA} download>
                  {body}
                </a>
              ) : (
                <button className="fileRow" key={s} onClick={() => save(all, i === 0 ? 'csv' : 'json')}>
                  {body}
                </button>
              )
            })}
          </section>
          <section className="panel article">
            <h2>Explorer selection</h2>
            <p>{fmt(rows.length)} records match your current filters.</p>
            <Export rows={rows} full={rows.length === all.length} />
          </section>
          <section className="panel article">
            <h2>Programmatic access</h2>
            <p>Use the versioned Parquet URL in Python with pandas and pyarrow.</p>
            <pre>
              import pandas as pd{'\n'}df = pd.read_parquet({'\n'} "{new URL(DATA, location.href).href}"
              {'\n'})
            </pre>
            <a href="./data/manifest.json" target="_blank" rel="noreferrer">
              Field list and SHA-256 <ExternalLink size={14} />
            </a>
          </section>
        </div>
        <section className="panel article">
          <Attribution />
          <button
            className="btn small"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(citation)
                set(true)
                setTimeout(() => set(false), 2200)
              } catch {
                window.prompt('Copy source citation', citation)
              }
            }}
          >
            {copied ? <Check size={16} /> : <Copy size={16} />}
            {copied ? 'Copied' : 'Copy citation'}
          </button>
        </section>
      </div>
    </>
  )
}
export function Help() {
  return (
    <div className="guide">
      <h2>Using the explorer</h2>
      <p>
        Search by composition, DOI, device ID, transport layer or author. A complete DOI returns the
        records associated with that paper. You can also paste a DOI URL or use subscripts such as
        MAPbI₃.
      </p>
      <p>
        Select one or more options in each filter. Counts beside checkboxes refer to the full snapshot.
        The histogram and chart follow your filters. A narrower numeric range excludes missing values.
      </p>
      <p>
        Choose a point or a table row to inspect a record. Select up to four checkboxes to compare
        devices across pages. Export data includes every matching row and all 35 fields, including
        columns hidden from the table.
      </p>
      <h3>Measurement guide</h3>
      <p>
        PCE is power conversion efficiency. Voc is open-circuit voltage, Jsc is short-circuit current
        density and FF is fill factor. Bandgaps may be estimated from composition. See the basis and
        light conditions in the device details. T80 is the reported time to 80% of initial efficiency.
        Testing protocols vary.
      </p>
      <p>
        “AI-assisted” labels model extraction with human expert review. Linked duplicates stay in the
        manual group. “Other” includes unreported architectures, tandems and nonstandard designs.
      </p>
      <a href={GIT} target="_blank" rel="noreferrer">
        Source code and methods <ExternalLink size={15} />
      </a>
    </div>
  )
}
