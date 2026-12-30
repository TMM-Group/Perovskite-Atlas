import { useEffect, useState, useMemo } from 'react'
import { ArrowUpRight, Download, RotateCcw, ChartScatter, Cpu } from 'lucide-react'
import { Parity } from './Parity'
import { predictPCE, type DesignInput, type DesignParity, type DesignModel as Model } from './predict'
import { download } from './TracePlot'
import { csvText } from './curves'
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
const defaults = { architecture: '', composition: '', etl: '', htl: '', target: '', papers: '5' }
type SortKey = 'estimate' | 'observed' | 'papers'

export function Design({
  explore,
  screening,
}: {
  screening: boolean
  explore: (v: Partial<Query>) => void
}) {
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
    fetch('./curves/design.json?v=1.3', { signal: controller.signal })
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
  if (!screening) return <Prediction model={model} />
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
      <div className="stack designScreen">
        <section className="panel">
          <div className="designTools">
            <div className="designHead">
              <h2 aria-live="polite">
                {fmt(rows.length)} of {fmt(model.designs.length)} published designs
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
              Each paper counts once. Held-out estimates exclude the paper being predicted. The measured
              value is the median of paper-level medians. Choose <strong>Use design</strong> to edit a
              stack in the model fitted to all papers.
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
                      <th>Held-out PCE</th>
                      <th>Measured PCE</th>
                      <th>Papers</th>
                      <th>Devices</th>
                      <th>Example</th>
                      <th>Predict</th>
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
                        <td>
                          <a className="useDesign" href={'#design/' + model.designs.indexOf(row)}>
                            Use design <ArrowUpRight size={14} />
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

function Prediction({ model }: { model: Model }) {
  const [data, set] = useState<DesignParity>()
  const [err, failed] = useState(false)
  const [attempt, again] = useState(0)
  useEffect(() => {
    const c = new AbortController()
    failed(false)
    fetch('./curves/design-parity.json?v=1.3', { signal: c.signal })
      .then((r) => {
        if (!r.ok) throw Error()
        return r.json() as Promise<DesignParity>
      })
      .then((d) => {
        if (d.dataSha256 !== model.dataSha256 || d.points.length !== model.records) throw Error()
        set(d)
      })
      .catch(() => {
        if (!c.signal.aborted) failed(true)
      })
    return () => c.abort()
  }, [model, attempt])
  const points = useMemo(() => data?.points.map(([x, y]): [number, number] => [x, y]), [data])
  const [hash, route] = useState(location.hash)
  useEffect(() => {
    const change = () => route(location.hash)
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  const sid = hash.split('/')[1]
  const chosen = sid && /^\d+$/.test(sid) ? model.designs[Number(sid)] : undefined
  return (
    <div className="modelPage">
      <div className="modelPair">
        <PceInputs key={hash} model={model} initial={chosen ?? model.example} />
        <section className="panel modelBlock validation">
          <div className="modelTop">
            <h2>
              <ChartScatter size={20} />
              Measured vs predicted
            </h2>
          </div>
          <p className="labLead">Five-fold validation grouped by publication DOI</p>
          {points ? (
            <Parity kind="pce" points={points} />
          ) : err ? (
            <p role="alert">
              Validation data unavailable.{' '}
              <button className="link" onClick={() => again(attempt + 1)}>
                Retry
              </button>
            </p>
          ) : (
            <p role="status">Loading held-out results…</p>
          )}
        </section>
      </div>
      <section className="panel modelBlock methodBlock">
        <h3>How to interpret this model</h3>
        <p>
          Ridge regression predicted PCE with an average absolute error of{' '}
          <strong>{model.mae.toFixed(2)} percentage points</strong> on devices from held-out papers.
          Differences smaller than this are difficult to interpret. The model can help rank experiments,
          but it cannot verify a new material.
        </p>
        <details>
          <summary>Training, validation and sources</summary>
          <p>
            The training set covers {fmt(model.records)} rigid, opaque single cells from{' '}
            {fmt(model.papers)} publications ({model.first}–{model.last}) measured under AM 1.5 at 100
            mW/cm². Atlas excludes rows with missing design fields or flagged compositions.
          </p>
          <p>
            The live estimator uses all eligible records. Inputs include four categorical fields and
            three pairwise material interactions. The model pools labels seen fewer than five times. A
            new stack needs at least five training records for each material and two previously reported
            material pairs in that architecture. This support check cannot establish physical
            compatibility.
          </p>
          <p>
            Each plotted point is a device predicted without training on its paper. Each fold uses its
            own encoder. Predicting the training median gave MAE {model.baselineMae.toFixed(2)} pp and R²{' '}
            {model.baselineR2.toFixed(3)}. Processing conditions and year are excluded. The chart
            preserves negative model errors and any negative predictions. The estimator withholds
            nonphysical PCE values.
          </p>
          <p>
            Jacobsson et al. ·{' '}
            <a href="https://doi.org/10.5281/zenodo.5837035" target="_blank" rel="noreferrer">
              Perovskite Database Project v1.0.1
            </a>{' '}
            · <a href={model.license}>CC BY 4.0</a>. Atlas filtered the data, fitted ridge regression and
            calculated validation estimates.
          </p>
          <p>
            <a href="./curves/design.json?v=1.3" download>
              Coefficients and designs · JSON
            </a>{' '}
            ·{' '}
            <a href="./curves/design-parity.json?v=1.3" download>
              All validation pairs · JSON
            </a>
          </p>
        </details>
      </section>
    </div>
  )
}

const formula = (s: string) => s.replace(/\d/g, (c) => '₀₁₂₃₄₅₆₇₈₉'[+c])
function PceInputs({ model, initial }: { model: Model; initial: DesignInput }) {
  const [input, change] = useState<DesignInput>(initial)
  const estimate = predictPCE(model, input)
  const { pce, observed, records, papers, support, reason } = estimate
  const display = (v: number | null) => (v === null ? '—' : v.toFixed(2) + '%')
  const reset = () => change(model.example)
  const update = (key: Field, value: string) => change((prev) => ({ ...prev, [key]: value }))
  const save = () =>
    download(
      'atlas-device-estimate.csv',
      '\ufeff' +
        csvText(
          [
            ...fields,
            'predicted_pce_pct',
            'measured_paper_median_pct',
            'records',
            'papers',
            'support',
            'model',
            'validation_mae_pp',
            'source',
            'license',
          ],
          [
            [
              ...fields.map((k) => input[k]),
              pce ?? '',
              observed ?? '',
              records,
              papers,
              support,
              'Atlas ridge regression, full fit',
              model.mae,
              model.source,
              model.license,
            ],
          ],
        ),
      'text/csv;charset=utf-8',
    )
  return (
    <section className="panel modelBlock predictor">
      <div className="modelTop">
        <h2>
          <Cpu size={20} />
          Predict device efficiency
        </h2>
        <button onClick={reset} className="link toolLink">
          <RotateCcw size={15} />
          Reset
        </button>
      </div>
      <p className="labLead">{model.algorithm} · AM 1.5 · 100 mW/cm²</p>
      <div className="predictFields">
        {fields.map((k) => {
          const seen = new Set(
            model.designs
              .filter((d) => fields.every((g) => g === k || d[g] === input[g]))
              .map((d) => d[k]),
          )
          const opts = (vs: string[]) =>
            vs.map((v) => (
              <option value={v} key={v}>
                {k === 'composition' ? formula(v) : v}
              </option>
            ))
          return (
            <label key={k}>
              <span>{labels[k]}</span>
              <select title={input[k]} value={input[k]} onChange={(e) => update(k, e.target.value)}>
                {k === 'architecture' || !seen.size ? (
                  opts(model.options[k])
                ) : (
                  <>
                    <optgroup label="Reported with your other inputs">
                      {opts(model.options[k].filter((v) => seen.has(v)))}
                    </optgroup>
                    <optgroup label="Other options">
                      {opts(model.options[k].filter((v) => !seen.has(v)))}
                    </optgroup>
                  </>
                )}
              </select>
            </label>
          )
        })}
      </div>
      <div className="stackDetail">
        <span className="printFormula">
          <Formula v={input.composition} />
        </span>
        <span>{input.architecture}</span>
        <b>ETL</b> {input.etl} <b>HTL</b> {input.htl}
      </div>
      <div aria-live="polite" className={'inference ' + support}>
        <div className="predictionNumbers">
          <div>
            <span>Predicted PCE</span>
            <strong>{display(pce)}</strong>
          </div>
          <div>
            <span>Measured median</span>
            <strong>{display(observed)}</strong>
          </div>
        </div>
        <p>
          {papers > 0 && (
            <b>
              {fmt(records)} record{records === 1 ? '' : 's'} · {fmt(papers)} paper
              {papers === 1 ? '' : 's'}.{' '}
            </b>
          )}
          {reason}
        </p>
      </div>
      <p className="labSmall">
        Edits update the prediction immediately. The model uses all eligible papers. The chart shows
        held-out predictions. Each paper has equal weight in the measured median.
      </p>
      <div className="labButtons">
        <a className="btn primary" href="#screening">
          Screen designs <ArrowUpRight size={16} />
        </a>
        <button className="btn" disabled={pce === null} onClick={save}>
          <Download size={16} /> CSV
        </button>
      </div>
    </section>
  )
}
