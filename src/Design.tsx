import { type ReactNode, useEffect, useState, useMemo } from 'react'
import { ArrowUpRight, Download, RotateCcw, ChartScatter, Cpu } from 'lucide-react'
import { Parity } from './Parity'
import { predictPCE, type DesignInput, type DesignParity, type DesignModel as Model } from './predict'
import { download } from './TracePlot'
import { csvText } from './curves'
import { fmt, type Query } from './data'
import { Formula, Pager } from './ui'
import './design.css'
import { type Choice, readAsset, asset, useModels } from './ModelPicker'
import { runProcessModel, presetFor, type Settings, type ExtraModel, type InputSpec } from './pceModels'
import { ProcessInputs } from './ProcessInputs'

type Bundle = { model: Model; advanced: ExtraModel | null; spec: InputSpec }

async function loadDesign(choice: Choice, signal: AbortSignal): Promise<Bundle> {
  const [source, advanced, spec] = await Promise.all([
    readAsset<Model>('design.json', signal),
    choice.id === 'base' ? null : readAsset<ExtraModel>(choice.model, signal),
    readAsset<InputSpec>('pce-inputs.json', signal),
  ])
  if (
    source.records !== choice.n ||
    spec.dataSha256 !== source.dataSha256 ||
    spec.presets.length !== source.designs.length ||
    (advanced &&
      (advanced.dataSha256 !== source.dataSha256 ||
        advanced.id !== choice.id ||
        advanced.estimates.length !== source.designs.length))
  )
    throw Error('Design model mismatch')
  const model = advanced
    ? { ...source, designs: source.designs.map((d, i) => ({ ...d, estimate: advanced.estimates[i] })) }
    : source
  return { model, advanced, spec }
}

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
  const { ready, picker } = useModels('pce', loadDesign)
  const [filters, setFilters] = useState(defaults)
  const [sort, setSort] = useState<SortKey>('estimate')
  const [page, go] = useState(1)
  const [size, setSize] = useState(10)
  useEffect(() => go(1), [ready?.choice.id])
  if (!ready) return picker
  const { choice, value } = ready
  const { model } = value
  if (!screening) return <Prediction bundle={value} choice={choice} picker={picker} />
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
        (!filters.target || row.estimate >= Number(filters.target)) &&
        fields.every((key) => !filters[key] || row[key] === filters[key]),
    )
    .sort((a, b) => b[sort] - a[sort] || b.papers - a.papers)
  return (
    <>
      <div className="stack designScreen">
        <section className="panel">
          <div className="designTools">
            <div className="designHead withPicker">
              <h2 aria-live="polite">
                {fmt(rows.length)} of {fmt(model.designs.length)} published designs
              </h2>
              {picker}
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
              Each paper counts once. Held-out estimates use reported inputs and exclude the paper being
              predicted. The measured value is the median of paper-level medians. Choose{' '}
              <strong>Use design</strong> to edit a stack with the full model and review its settings.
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
                          {row.estimate < 0 || row.estimate > 100 ? (
                            <span title="Nonphysical held-out prediction">Out of range</span>
                          ) : (
                            <strong>{row.estimate.toFixed(2)}%</strong>
                          )}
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

function Prediction({ bundle, choice, picker }: { bundle: Bundle; choice: Choice; picker: ReactNode }) {
  const { model } = bundle
  const [data, set] = useState<{ id: string; payload: DesignParity }>()
  const [err, failed] = useState(false)
  const [attempt, again] = useState(0)
  useEffect(() => {
    const c = new AbortController()
    failed(false)
    fetch(asset(choice.validation), { signal: c.signal })
      .then((r) => {
        if (!r.ok) throw Error()
        return r.json() as Promise<DesignParity>
      })
      .then((d) => {
        if (
          c.signal.aborted ||
          d.dataSha256 !== model.dataSha256 ||
          d.points.length !== model.records ||
          Math.abs(d.mae - choice.mae) > 0.001
        )
          throw Error()
        set({ id: choice.id, payload: d })
      })
      .catch(() => {
        if (!c.signal.aborted) failed(true)
      })
    return () => c.abort()
  }, [choice, model, attempt])
  const points = useMemo(
    () =>
      data?.id === choice.id ? data.payload.points.map(([x, y]): [number, number] => [x, y]) : undefined,
    [data, choice.id],
  )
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
        <PceInputs
          key={hash}
          picker={picker}
          bundle={bundle}
          choice={choice}
          initial={chosen ?? model.example}
        />
        <section className="panel modelBlock validation">
          <div className="modelTop">
            <h2>
              <ChartScatter size={20} />
              Measured vs predicted
            </h2>
          </div>
          <p className="labLead">Five-fold validation grouped by publication DOI</p>
          {points ? (
            <Parity key={choice.id} kind="pce" points={points} modelName={choice.name} />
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
          {choice.description} Mean absolute error was{' '}
          <strong>{choice.mae.toFixed(2)} percentage points</strong> on devices from held-out papers.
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
            The live estimator uses all eligible records. Enhanced models use four stack labels and 14
            optional device and fabrication fields linked by PDP record ID. The original ridge baseline
            uses the stack alone. Blank values are encoded as missing. A new stack needs at least five
            training records for each material and two previously reported material pairs in that
            architecture. This support check cannot establish physical compatibility.
          </p>
          <p>
            Each plotted point is a device predicted without training on its paper. Each fold uses its
            own encoder. MAE is expressed in percentage points. Models are ranked by MAE on these same
            folds. Small differences may not generalize to new papers. Predicting the training median
            gave MAE {model.baselineMae.toFixed(2)} pp and R² {model.baselineR2.toFixed(3)}. Publication
            year, DOI and J–V outputs are excluded from inputs. The chart preserves negative model errors
            and any negative predictions. The estimator withholds nonphysical PCE values.
          </p>
          <p>
            Jacobsson et al. ·{' '}
            <a href="https://doi.org/10.5281/zenodo.5837035" target="_blank" rel="noreferrer">
              Perovskite Database Project v1.0.1
            </a>{' '}
            · <a href={model.license}>CC BY 4.0</a>. Atlas selected and joined the input fields, fitted
            the models and calculated validation estimates.
          </p>
          <p>
            <a href={asset(choice.model)} download>
              Model · JSON
            </a>{' '}
            ·{' '}
            <a href={asset(choice.validation)} download>
              All validation pairs · JSON
            </a>
            {bundle.advanced && (
              <>
                {' '}
                ·{' '}
                <a href={asset('pce-inputs.json')} download>
                  Input definitions and presets · JSON
                </a>{' '}
                ·{' '}
                <a href={asset('design.json')} download>
                  Stack labels and evidence · JSON
                </a>
              </>
            )}
          </p>
        </details>
      </section>
    </div>
  )
}

const formula = (s: string) => s.replace(/\d/g, (c) => '₀₁₂₃₄₅₆₇₈₉'[+c])
function PceInputs({
  picker,
  bundle,
  choice,
  initial,
}: {
  bundle: Bundle
  choice: Choice
  initial: DesignInput
  picker: ReactNode
}) {
  const { model, advanced, spec } = bundle
  const [input, change] = useState<DesignInput>(initial)
  const [overrides, setOverrides] = useState<Settings | null>(null)
  const idx = model.designs.findIndex((row) => fields.every((k) => row[k] === input[k]))
  const settings = overrides ?? presetFor(spec, idx)
  const evaluate = (v: Settings) =>
    predictPCE(model, input, advanced ? runProcessModel(advanced, spec, input, v) : undefined)
  const estimate = evaluate(settings)
  const { pce, observed, records, papers, support, reason } = estimate
  const display = (v: number | null) => (v === null ? '—' : v.toFixed(2) + '%')
  const reset = () => {
    change(model.example)
    setOverrides(null)
  }
  const update = (key: Field, value: string) => change((prev) => ({ ...prev, [key]: value }))
  const save = () =>
    download(
      'atlas-device-' + choice.id + '.csv',
      '\ufeff' +
        csvText(
          [
            ...fields,
            'settings_source',
            ...(advanced ? spec.fields.map((f) => f.label + (f.unit ? ' (' + f.unit + ')' : '')) : []),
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
              advanced
                ? overrides
                  ? 'custom'
                  : idx >= 0
                    ? spec.refs[idx].id
                    : 'unspecified'
                : 'not used',
              ...(advanced ? spec.fields.map((f) => settings[f.key] ?? '') : []),
              pce ?? '',
              observed ?? '',
              records,
              papers,
              support,
              choice.name + ', full fit',
              choice.mae,
              model.source,
              model.license,
            ],
          ],
        ),
      'text/csv;charset=utf-8',
    )
  return (
    <section className="panel modelBlock predictor">
      <div className="modelTop withPicker">
        <h2>
          <Cpu size={20} />
          Predict device efficiency
        </h2>
        {picker}
        <button onClick={reset} className="link toolLink">
          <RotateCcw size={15} />
          Reset
        </button>
      </div>
      <p className="labLead">AM 1.5 · 100 mW/cm²</p>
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
      {advanced ? (
        <ProcessInputs
          spec={spec}
          preset={spec.refs[idx]}
          custom={!!overrides}
          values={settings}
          save={setOverrides}
          predict={(v) => evaluate(v).pce}
        />
      ) : (
        <div className="stackDetail">
          <span className="printFormula">
            <Formula v={input.composition} />
          </span>
          <span>{input.architecture}</span>
          <b>ETL</b> {input.etl} <b>HTL</b> {input.htl}
        </div>
      )}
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
        The median groups measurements by stack across all process settings and gives each paper equal
        weight. The chart uses held-out papers.
        {advanced && (
          <>
            {' '}
            {overrides
              ? 'Custom settings stay fixed when you change layers.'
              : idx < 0
                ? 'No process information is set. Edit the settings to supply it.'
                : 'Edit the example settings to match your experiment.'}
          </>
        )}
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
