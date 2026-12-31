import { SourceStrip, CollectionCredits, totalJV, totalSeries } from './SourceNav'
import counts from './collectionCounts.json'
import { PVGuide, CurveSources, seriesInfo } from './Curves'
import { useMemo, useState } from 'react'
import {
  Database,
  ArrowUpRight,
  BookOpen,
  Clock3,
  ExternalLink,
  Download,
  ChartSpline,
  ContactRound,
  Globe,
  Mail,
  Quote,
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
  architectures,
  GIT,
  PERLA,
  save,
} from './data'
import { CopyButton, Pager, Formula, SearchBox, Export, compositionHint } from './ui'
import { atlasHome, atlasName, contactEmail, groupHome } from './site'
import './stats.css'
import './download.css'

type Props = { all: Device[]; explore: (q: Partial<Query>) => void }
function stats(rows: Device[], key: 'pce' | 'gap' | 'voc') {
  const values = rows.flatMap((d) => (d[key] == null ? [] : [d[key]]))
  return { middle: median(values), count: values.length }
}
function MedianNote() {
  return (
    <p className="medianNote">
      The <strong>median</strong> is the middle value after sorting. For an even count, it is the
      average of the two middle values. Each metric excludes missing values. <i>n</i> is the number of
      values used.
    </p>
  )
}
function MedianValue({ rows, metric }: { rows: Device[]; metric: 'pce' | 'gap' | 'voc' }) {
  const { middle, count } = stats(rows, metric)
  const unit = { pce: '%', voc: ' V', gap: ' eV' }[metric]
  return (
    <td className="medianCell">
      {middle === null ? '—' : middle.toFixed(metric === 'voc' ? 3 : 2) + unit}
      <small>
        <span aria-hidden="true">
          <i>n</i> = {fmt(count)}
        </span>
        <span className="visuallyHidden">{fmt(count)} values used</span>
      </small>
    </td>
  )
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
        <MedianNote />
        <div className="tableScroll">
          <table>
            <thead>
              <tr>
                <th>{groups[key]}</th>
                <th>Records</th>
                <th>Median PCE</th>
                <th>
                  Median V<sub>oc</sub>
                </th>
                <th>Median bandgap</th>
                <th>DOIs</th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice((page - 1) * size, page * size).map(([v, rows]) => {
                return (
                  <tr key={v} onClick={() => explore({ material: { key, value: v } })}>
                    <td>
                      <button className="link">{key === 'composition' ? <Formula v={v} /> : v}</button>
                      {key === 'composition' &&
                        rows.every((d) => compositionHint(d) === compositionHint(rows[0])) &&
                        compositionHint(rows[0]) && (
                          <small className="formulaNote">{compositionHint(rows[0])}</small>
                        )}
                    </td>
                    <td>{fmt(rows.length)}</td>
                    <MedianValue rows={rows} metric="pce" />
                    <MedianValue rows={rows} metric="voc" />
                    <MedianValue rows={rows} metric="gap" />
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
        between sources. The table includes all test conditions.
      </p>
    </>
  )
}
export function Overview({ all, explore }: Props) {
  const [metric, choose] = useState<'records' | 'pce'>('records')
  const otherDesigns = useMemo(() => {
    const totals = new Map<string, number>()
    for (const d of all)
      if (d.architecture === 'Other' && d.design) totals.set(d.design, (totals.get(d.design) || 0) + 1)
    return [...totals].sort((a, b) => b[1] - a[1])
  }, [all])
  const annual = useMemo(
    () =>
      Array.from({ length: 17 }, (_, i) => {
        const year = 2009 + i,
          rows = all.filter((d) => d.year === year)
        const { middle, count } = stats(rows, 'pce')
        return { year, records: rows.length, pce: middle, count }
      }),
    [all],
  )
  const high = Math.max(...annual.map((x) => x[metric] || 0)) || 1
  return (
    <>
      <div className="catalog">
        <section className="panel catalogCard deviceCatalog">
          <a href="#explorer" className="catalogLink">
            <Database size={19} />
            <h2>Published devices</h2>
            <ArrowUpRight size={18} />
          </a>
          <div className="catalogMetrics">
            <button onClick={() => explore({})}>
              <b>{fmt(all.length)}</b>
              <span>PDP + PERLA records</span>
            </button>
            <a href="#explorer">
              <b>{fmt(publications(all))}</b>
              <span>Distinct DOIs</span>
            </a>
          </div>
          <div className="catalogSources">
            <a href="#download">Perovskite Database Project (PDP)</a>
            <span>·</span>
            <a href="#download">PERLA Extract</a>
          </div>
        </section>
        <section className="panel catalogCard curveCatalog">
          <a href="#curves" className="catalogLink">
            <ChartSpline size={20} />
            <h2>Curve library</h2>
            <small>{fmt(totalSeries)} series</small>
            <ArrowUpRight size={18} />
          </a>
          <div className="catalogMetrics">
            <a href="#curves/solar">
              <b>{fmt(totalJV)}</b>
              <span>J–V scans</span>
            </a>
            <a href="#curves/eqe">
              <b>{fmt(seriesInfo.eqe.count)}</b>
              <span>EQE spectra</span>
            </a>
            <a href="#curves/mppt">
              <b>{fmt(seriesInfo.mppt.count + counts.age)}</b>
              <span>MPPT traces</span>
            </a>
            <a href="#curves/lifetime">
              <b>
                {fmt(
                  seriesInfo.lifetime.count + counts.hzbSeries - counts.hzbScans + counts.outdoorSeries,
                )}
              </b>
              <span>Other series</span>
            </a>
          </div>
          <div className="catalogSources curveSourcesRow">
            <a href="#curves/solar">SolarChemDX</a>
            <a href="#curves/field">HZB</a>
            <a href="#curves/outdoor">TESTARE</a>
          </div>
        </section>
      </div>
      <SourceStrip />
      <PVGuide />
      <section className="panel article annual">
        <div className="row">
          <h2>{metric === 'pce' ? 'Median PCE' : 'Records'} by publication year</h2>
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
            {annual.map(({ year, pce, records, count }) => {
              const x = metric === 'pce' ? pce : records
              const label = metric === 'pce' ? (pce != null ? pce.toFixed(1) + '%' : '—') : fmt(records)
              const description =
                metric === 'pce'
                  ? year + ' · Median PCE ' + label + ' · n = ' + fmt(count)
                  : year + ' · ' + label + ' records'
              return (
                <button
                  disabled={!records}
                  key={year}
                  onClick={() => explore({ year: [year, year] })}
                  title={description}
                  aria-label={description}
                >
                  <div style={{ height: Math.max(x ? 1 : 0, ((x || 0) * 100) / high) + '%' }}>
                    <b>{label}</b>
                  </div>
                  <span>{year}</span>
                </button>
              )
            })}
          </div>
        </div>
        <p>
          Choose a bar to open that year. Coverage is concentrated in the historical archive. Annual
          counts describe this snapshot only. Medians include all illumination conditions.
        </p>
        <MedianNote />
      </section>
      <div className="split">
        <section className="panel article">
          <h2>Device architecture</h2>
          {architectures.map((s, i) => {
            const n = all.filter((d) => d.architecture === s).length
            return (
              <button key={s} className="archLine" onClick={() => explore({ arches: [s] })}>
                <b>{s}</b>
                <span>
                  <i
                    style={{
                      background: ['#453ef2', '#00baab', '#d47828', '#95a1b6'][i],
                      width: (n * 100) / all.length + '%',
                    }}
                  />
                </span>
                {fmt(n)}
              </button>
            )
          })}
          <p>
            Other groups designs outside the two standard layer sequences. Unspecified means the source
            gave no architecture.
          </p>
          <details className="otherList">
            <summary>What does Other include?</summary>
            {otherDesigns.map(([name, total]) => (
              <div className="designRow" key={name}>
                <span>{name === 'other' ? 'Labeled “other”' : name}</span>
                <span>{fmt(total)}</span>
              </div>
            ))}
          </details>
          <h3>Device data sources</h3>
          <p>
            <strong>PDP</strong> · Perovskite Database Project, including the NOMAD supplement (
            {fmt(all.filter((d) => d.source === 'PDP').length)} records).
            <br />
            <strong>PERLA</strong> · PERLA Extract v2 reference set (
            {fmt(all.filter((d) => d.source === 'PERLA').length)} additional records). Linked records
            stay in PDP.
          </p>
          <a href="#download">Sources, methods &amp; licenses →</a>
        </section>
        <section className="panel article">
          <h2>Device lifetime</h2>
          <p>
            {fmt(all.filter((d) => d.stability).length)} records indicate stability testing. Explore
            reported T₈₀ and T₉₅ values by test protocol, light, load and atmosphere.
          </p>
          <a href="#stability">Browse lifetime data →</a>
          <h3>Experimental curves</h3>
          <p>
            Cambridge supplies the J–V and EQE measurements, Zenodo hosts the MPPT traces, and PERLA
            supplies the daily series. Curve IDs are local to each source.
          </p>
          <a href="#curves">Open experimental curves →</a>
          <h3>Compare under consistent light</h3>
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
          expert-reviewed reference set
        </a>{' '}
        supplied 256 eligible records from a 30-paper release. We linked 60 to PDP and added 196 rows.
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
      <details className="dlDetails">
        <summary>How Atlas processed the records</summary>
        <p>
          The PERLA device subset excludes population statistics and non-perovskite controls. It covers
          only the reference release. TMM Group selected fields, normalized units and DOIs, and retained
          one reported scan per PERLA device. Cross-source matches require a common DOI, compatible
          architecture and a unique match on PCE, Voc, Jsc and FF. Distinct source records can still
          describe the same physical device. The composition note identifies nominal formulas
          reconstructed from ion ratios and incomplete labels. The raw label is retained when available.
          Missing values remain blank in CSV and null in JSON and Parquet. The separate PERLA checkpoint
          file preserves test and association identifiers.
        </p>
      </details>
    </>
  )
}
function DeviceFormats({ data, subset = false }: { data: Device[]; subset?: boolean }) {
  const scope = subset ? 'PDP stability tests' : 'all device records'
  return (
    <div className="dlActions">
      <button
        className="dlFile"
        title="Spreadsheet with units in the column names"
        aria-label={'Download ' + scope + ' as CSV'}
        onClick={() => save(data, 'csv')}
      >
        <Download size={15} /> CSV
      </button>
      <button
        className="dlFile"
        title="Structured records with nulls preserved"
        aria-label={'Download ' + scope + ' as JSON'}
        onClick={() => save(data, 'json')}
      >
        <Download size={15} /> JSON
      </button>
      {!subset && (
        <a
          className="dlFile"
          aria-label="Download all device records as Parquet"
          title="Snappy-compressed table"
          href={DATA}
          download
        >
          <Download size={15} /> Parquet
        </a>
      )}
    </div>
  )
}

function AtlasCredits() {
  const acknowledgement =
    'We acknowledge the use of ' +
    atlasName +
    ' (' +
    atlasHome +
    '), developed by the TMM Group at Beijing Institute of Technology.'
  return (
    <section
      id="download/cite"
      className="panel dlAtlas"
      tabIndex={-1}
      aria-label="Acknowledgements and contact"
    >
      <div className="dlAtlasContent">
        <div>
          <div className="dlHeading">
            <h2>
              <Quote size={19} aria-hidden="true" />
              Acknowledge Perovskite Atlas
            </h2>
            <CopyButton label="Copy acknowledgement" text={acknowledgement} />
          </div>
          <blockquote>{acknowledgement}</blockquote>
          <p>Please also cite the original datasets and papers you used.</p>
        </div>
        <div className="dlContact">
          <h2>
            <ContactRound size={19} aria-hidden="true" />
            Contact
          </h2>
          <p>Gang Tang</p>
          <a href={'mailto:' + contactEmail}>
            <Mail size={16} aria-hidden="true" /> {contactEmail}
          </a>
          <a href={groupHome} target="_blank" rel="noreferrer">
            <Globe size={16} aria-hidden="true" /> TMM Group
            <ArrowUpRight size={14} aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  )
}

export function Downloads({ all, rows }: { all: Device[]; rows: Device[] }) {
  const tested = useMemo(() => all.filter((d) => d.source === 'PDP' && d.stability === true), [all])
  const python =
    'import pandas as pd\n\ndf = pd.read_parquet(\n    "' + new URL(DATA, location.href).href + '"\n)'
  const citation =
    atlasName +
    ', device snapshot 1.1, TMM Group (2026). T. J. Jacobsson et al., doi:10.1038/s41560-021-00941-3, archive v1.0.1 doi:10.5281/zenodo.5837035 and NOMAD (CC BY 4.0). S. Shabih et al., doi:10.48550/arXiv.2601.17807, PERLA Extract public-v2-2026-10-23. Accessed 2026-12-29 to 2026-12-30. Selected fields, normalized units and linked records. ' +
    GIT
  return (
    <div className="downloadGrid dlCatalog">
      <div className="panel dlCollection">
        <section>
          <div className="dlHeading">
            <h2>
              <Database size={19} />
              Device records
            </h2>
            <span>Snapshot 1.1 · 30 Dec 2026</span>
          </div>
          <div className="dlRow dlFull">
            <div>
              <h3>Full dataset</h3>
              <p>
                {fmt(all.length)} records · {Object.keys(all[0]).length} fields · PDP + PERLA
              </p>
            </div>
            <DeviceFormats data={all} />
          </div>
          <div className="dlRow">
            <div>
              <h3>Explorer selection</h3>
              <p>
                {fmt(rows.length)} records ·{' '}
                <a href="#explorer">
                  Filters <ArrowUpRight size={13} />
                </a>
              </p>
            </div>
            <Export rows={rows} full={rows.length === all.length} />
          </div>
          <details className="dlDetails dlPython">
            <summary>Python access &amp; field list</summary>
            <p>Read the versioned Parquet file with pandas and pyarrow.</p>
            <pre>{python}</pre>
            <div className="dlHeading">
              <a href="./data/manifest.json" target="_blank" rel="noreferrer">
                Field list and SHA-256 <ExternalLink size={14} />
              </a>
              <CopyButton label="Copy Python" text={python} />
            </div>
          </details>
        </section>
        <section>
          <h2>
            <Clock3 size={19} />
            Stability data
          </h2>
          <div className="dlRow">
            <div>
              <h3>PDP tests</h3>
              <p>
                {fmt(tested.length)} devices ·{' '}
                <a href="#stability">
                  Filter <ArrowUpRight size={13} />
                </a>
              </p>
            </div>
            <DeviceFormats data={tested} subset />
          </div>
          <div className="dlRow">
            <div>
              <h3>PERLA checkpoints</h3>
              <p>208 points · 107 tests · 23 papers</p>
            </div>
            <a
              download
              className="dlFile"
              href="./data/perla-stability.csv"
              aria-label="Download PERLA stability checkpoints as CSV"
            >
              <Download size={15} /> CSV
            </a>
          </div>
        </section>
        <CurveSources view="files" />
        <section className="ex-download">
          <h2>Experimental collections</h2>
          <p>
            Select a source to export records and measurements. The device Parquet file covers PDP and
            PERLA only.
          </p>
          <SourceStrip />
          <a className="link" href="./expanded/manifest.json" download>
            Collection files and checksums
          </a>
        </section>
      </div>
      <section
        id="download/sources"
        className="panel dlCredits"
        tabIndex={-1}
        aria-label="Sources and licenses"
      >
        <div className="dlHeading">
          <h2>
            <BookOpen size={19} />
            Sources &amp; licenses
          </h2>
          <CopyButton label="Copy device citation" text={citation} />
        </div>
        <Attribution />
        <CurveSources view="credits" />
        <CollectionCredits />
      </section>
      <AtlasCredits />
    </div>
  )
}
export function Help() {
  return (
    <div className="guide">
      <h2>Finding measurements</h2>
      <p>
        <a href="#explorer">Devices</a> combines the PDP and PERLA device tables. See{' '}
        <a href="#materials">Materials</a> for common stacks and <a href="#stability">Stability</a> for
        reported tests. Each series in <a href="#curves">Curves</a> uses its source’s identifiers. A
        shared composition cannot establish a device match.
      </p>
      <p>
        <a href="#design">Models</a> predicts efficiency from device parameters, screens reported
        combinations and estimates short-term retention from an early MPPT trace.
      </p>
      <h3>Using the explorer</h3>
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
        devices across pages. Export data includes every matching row and all fields, including columns
        hidden from the table.
      </p>
      <h3>Measurement guide</h3>
      <p>
        Explore the <a href="#overview">interactive layer diagram</a> and{' '}
        <a href="#curves">experimental curves</a> to see how performance is measured.
      </p>
      <p>
        PCE is power conversion efficiency. Voc is open-circuit voltage, Jsc is short-circuit current
        density and FF is fill factor. Bandgaps may be estimated from composition. See the basis and
        light conditions in the device details. T80 is the reported time to 80% of initial efficiency.
        Testing protocols vary.
      </p>
      <p>
        PDP is the Perovskite Database Project, including its NOMAD supplements. PERLA refers to PERLA
        Extract v2. Linked matches remain in PDP. “Other” groups designs outside the two standard
        polarities. “Unspecified” means no architecture was supplied.
      </p>
      <h3>Absorber formulas</h3>
      <p>
        Labels such as CsFAPbBrI identify species without giving ratios. In mixed halides, subscripts
        can refer to individual ion amounts or fractions. Atlas keeps the reported convention. Select a
        row to see the composition note. “Not specified” means the source has no usable absorber label
        for this device.
      </p>
      <a href={GIT} target="_blank" rel="noreferrer">
        Source code and methods <ExternalLink size={15} />
      </a>
    </div>
  )
}
