import { useEffect, useState } from 'react'
import { fmt, type Query } from './data'
import { Formula, Pager } from './ui'
import './design.css'

const fields = ['architecture', 'composition', 'etl', 'htl'] as const
type Field = (typeof fields)[number]
const labels = {
  architecture: 'Architecture',
  composition: 'Absorber',
  etl: 'Electron transport layer',
  htl: 'Hole transport layer',
}
type Combination = Record<Field, string> & {
  estimate: number
  observed: number
  papers: number
  records: number
  doi: string
}
type Model = {
  records: number
  papers: number
  first: number
  last: number
  mae: number
  r2: number
  baselineMae: number
  baselineR2: number
  designs: Combination[]
}
const defaults = { architecture: '', composition: '', etl: '', htl: '', target: '', papers: '5' }
type SortKey = 'estimate' | 'observed' | 'papers'

export function Design({ explore }: { explore: (v: Partial<Query>) => void }) {
  const [model, setModel] = useState<Model>()
  const [error, setError] = useState(false)
  const [attempt, retry] = useState(0)
  const [filters, setFilters] = useState(defaults)
  const [sort, setSort] = useState<SortKey>('estimate')
  const [page, go] = useState(1)
  const [size, setSize] = useState(10)
  useEffect(() => {
    const controller = new AbortController()
    setError(false)
    fetch('./curves/design.json', { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw Error()
        return response.json()
      })
      .then(setModel)
      .catch(() => {
        if (!controller.signal.aborted) setError(true)
      })
    return () => controller.abort()
  }, [attempt])
  if (error)
    return (
      <div role="alert">
        Unable to load design estimates.{' '}
        <button className="link" onClick={() => retry(attempt + 1)}>
          Retry
        </button>
      </div>
    )
  if (!model) return <p role="status">Loading design estimates…</p>
  const update = (key: keyof typeof filters, value: string) => {
    setFilters({ ...filters, [key]: value })
    go(1)
  }
  const reset = () => {
    setFilters(defaults)
    setSort('estimate')
    go(1)
  }
  const rows = model.designs
    .filter(
      (row) =>
        row.papers >= Number(filters.papers) &&
        row.estimate >= Number(filters.target) &&
        fields.every((key) => !filters[key] || row[key] === filters[key]),
    )
    .sort((a, b) => b[sort] - a[sort] || b.papers - a.papers)
  return (
    <>
      <div className="heading">
        <div>
          <h1>Design screening</h1>
          <p>Find reported layer combinations that meet a target power conversion efficiency (PCE).</p>
        </div>
      </div>
      <div className="stack designScreen">
        <section className="panel designModel">
          <h2>How reliable are these estimates?</h2>
          <p>
            Across {fmt(model.records)} devices in {fmt(model.papers)} papers, the model missed measured
            PCE by <strong>{model.mae.toFixed(2)} percentage points</strong> on average. Use the ranking
            to shortlist published designs. It cannot validate new materials or predict fabrication
            outcomes.
          </p>
          <details>
            <summary>Model, validation and data source</summary>
            <p>
              Five-fold cross-validation kept each DOI in one fold. On held-out devices, ridge regression
              achieved a mean absolute error (MAE) of {model.mae.toFixed(3)} percentage points and R² of{' '}
              {model.r2.toFixed(3)}. Predicting the training fold’s median gave MAE{' '}
              {model.baselineMae.toFixed(3)} and R² {model.baselineR2.toFixed(3)}.
            </p>
            <p>
              Inputs are architecture, absorber and both transport layer sequences, plus pairwise
              combinations of the three material labels. Each training fold has its own one-hot encoder.
              Processing conditions, publication year and measured device metrics are excluded. Nearby
              estimates may differ by less than the typical error.
            </p>
            <p>
              The cohort covers rigid, opaque single cells with reported AM 1.5 illumination at 100
              mW/cm², a DOI, PCE and all four design labels, excluding flagged compositions. Source data
              from <a href="https://doi.org/10.1038/s41560-021-00941-3">Jacobsson et al.</a>,{' '}
              <a href="https://doi.org/10.5281/zenodo.5837035">PDP v1.0.1</a> ({model.first}–{model.last}
              ), <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, filtered and
              aggregated by Perovskite Atlas.{' '}
              <a href="./curves/design.json" download>
                Download estimates (JSON)
              </a>
            </p>
          </details>
        </section>
        <section className="panel">
          <div className="designTools">
            <div className="designHead">
              <h2 aria-live="polite">
                {fmt(rows.length)} of {fmt(model.designs.length)} combinations
              </h2>
              <button className="link" onClick={reset}>
                Reset
              </button>
            </div>
            <div className="designFields">
              {fields.map((key) => (
                <label key={key}>
                  {labels[key]}
                  <select value={filters[key]} onChange={(e) => update(key, e.target.value)}>
                    <option value="">Any</option>
                    {Array.from(new Set(model.designs.map((d) => d[key])))
                      .sort()
                      .map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                  </select>
                </label>
              ))}
              <label>
                Min. estimated PCE (%)
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="any"
                  placeholder="Any"
                  value={filters.target}
                  onChange={(e) => update('target', e.target.value)}
                />
              </label>
              <label>
                Min. papers
                <select value={filters.papers} onChange={(e) => update('papers', e.target.value)}>
                  {[2, 3, 5, 10, 25, 50].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
              <label>
                Rank by
                <select
                  value={sort}
                  onChange={(e) => {
                    setSort(e.target.value as SortKey)
                    go(1)
                  }}
                >
                  <option value="estimate">Highest estimated PCE</option>
                  <option value="observed">Highest measured median</option>
                  <option value="papers">Most papers</option>
                </select>
              </label>
            </div>
            <p>
              Each paper counts once per combination. Estimated PCE averages predictions made while
              holding out each paper. Measured PCE is the median of paper-level medians. Select an
              absorber to explore all devices with that composition.
            </p>
          </div>
          {rows.length ? (
            <>
              <div className="tableScroll">
                <table aria-label="Published combinations ranked by selected metric">
                  <thead>
                    <tr>
                      <th>Absorber</th>
                      <th>Architecture</th>
                      <th>ETL</th>
                      <th>HTL</th>
                      <th>Estimated PCE</th>
                      <th>Measured PCE</th>
                      <th>Papers</th>
                      <th>Devices</th>
                      <th>Example</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice((page - 1) * size, page * size).map((row) => (
                      <tr key={JSON.stringify(fields.map((key) => row[key]))}>
                        <td>
                          <button
                            className="link"
                            onClick={() =>
                              explore({ material: { key: 'composition', value: row.composition } })
                            }
                          >
                            <Formula v={row.composition} />
                          </button>
                        </td>
                        <td>
                          <span className={'tag ' + row.architecture}>{row.architecture}</span>
                        </td>
                        <td>{row.etl}</td>
                        <td>{row.htl}</td>
                        <td>
                          <strong>{row.estimate.toFixed(2)}%</strong>
                        </td>
                        <td>{row.observed.toFixed(2)}%</td>
                        <td>{fmt(row.papers)}</td>
                        <td>{fmt(row.records)}</td>
                        <td>
                          <a
                            href={'https://doi.org/' + encodeURI(row.doi)}
                            target="_blank"
                            rel="noreferrer"
                            title={row.doi}
                          >
                            DOI
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pager {...{ page, size, go, setSize, count: rows.length }} />
            </>
          ) : (
            <p className="designEmpty" role="status">
              No reported combination meets these constraints.{' '}
              <button className="link" onClick={reset}>
                Reset filters
              </button>
            </p>
          )}
        </section>
      </div>
    </>
  )
}
