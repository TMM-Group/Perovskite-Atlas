import { useState, type ReactNode } from 'react'
import { File } from './CollectionFile'
import { ModelPicker } from './ModelPicker'
import { type Age } from './expanded'
import { predictCycle, type CycleModels, type CycleModel } from './cycleModels'
import { Diagnostics } from './Diagnostics'
import './expanded.css'
import './ageModel.css'

type Domain = Pick<Age, 'temperature' | 'version' | 'layer'> & {
  lightHours: number
  n: number
  ranges: [number, number][]
}
type Example = { id: string; values: number[] }
type Study = { fit: { domains: Domain[]; examples: Example[] } }
type Module = {
  module: string
  n: number
  mae: number
  lastMae: number
  history: { week: string; observed: number; predicted: number; last: number }[]
}
type Outdoor = { modules: Module[]; n: number; mae: number; lastMae: number }
const modelsUrl = './expanded/cycle-models.json.gz'
const principles: Record<CycleModel['id'], [string, string]> = {
  ridge: [
    'Ridge regression fits a linear relationship. A penalty on large coefficients reduces sensitivity to correlated inputs.',
    'https://doi.org/10.1080/00401706.1970.10488634',
  ],
  cat: [
    'CatBoost corrects the previous prediction with a sequence of symmetric decision trees. Each level uses one split across the tree.',
    'https://proceedings.neurips.cc/paper/2018/hash/14491b756b3a51daac41c24863285549-Abstract.html',
  ],
  xgb: [
    'XGBoost fits successive trees to reduce prediction errors. A penalty on tree complexity helps limit overfitting.',
    'https://doi.org/10.1145/2939672.2939785',
  ],
  rf: [
    'Random forest fits trees on different samples drawn with replacement and averages their predictions to reduce variance.',
    'https://doi.org/10.1023/A:1010933404324',
  ],
  lgb: [
    'LightGBM groups feature values into bins, then grows each successive tree by splitting the leaf with the greatest reduction in loss.',
    'https://proceedings.neurips.cc/paper/2017/hash/6449f44a102fde848669bdd9eb6b76fa-Abstract.html',
  ],
}
const title = (m: CycleModel) =>
  m.id === 'ridge' ? 'Ridge Regression' : m.id === 'rf' ? 'Random Forest (RF)' : m.name
export default function AgeModel({ initial }: { initial?: string }) {
  const outdoor = initial === 'outdoor'
  return (
    <div className="ex-model">
      <div className="ex-sublinks">
        <a href="#ageing" aria-current={!outdoor ? 'page' : undefined}>
          Temperature cycles
        </a>
        <a href="#ageing/outdoor" aria-current={outdoor ? 'page' : undefined}>
          Outdoor power
        </a>
      </div>
      {outdoor ? (
        <File<Outdoor> url="./expanded/outdoor-model.json">{(s) => <FieldForecast study={s} />}</File>
      ) : (
        <File<Study> url="./expanded/life-model.json">
          {(s) => (
            <File<CycleModels> url={modelsUrl}>
              {(bundle) => <Cycle fit={s.fit} bundle={bundle} initial={initial} />}
            </File>
          )}
        </File>
      )}
    </div>
  )
}

function Prediction({
  predicted,
  observed,
  unit = '%',
  basis,
  children,
}: {
  predicted?: number
  observed?: number
  unit?: string
  basis: string
  children: ReactNode
}) {
  const error = predicted != null && observed != null ? predicted - observed : undefined
  const errorUnit = unit === '%' ? ' pp' : unit
  return (
    <div className="age-result" role="status">
      <div className="age-basis">{basis}</div>
      <dl>
        <div>
          <dt>Predicted</dt>
          <dd>{predicted == null ? '—' : predicted.toFixed(2) + unit}</dd>
        </div>
        <div>
          <dt>Measured</dt>
          <dd>{observed == null ? '—' : observed.toFixed(2) + unit}</dd>
        </div>
        <div>
          <dt>Prediction error</dt>
          <dd>{error == null ? '—' : (error > 0 ? '+' : '') + error.toFixed(2) + errorUnit}</dd>
        </div>
      </dl>
      {children}
      {error != null && (
        <p>Error = predicted − measured{unit === '%' ? ' in percentage points (pp)' : ''}.</p>
      )}
    </div>
  )
}

function matches(d: Domain, ex: Example) {
  return [0, 4, 5, 6].every((i) => ex.values[i] === d.ranges[i][0])
}
function inputs(ex: Example) {
  const v = ex.values
  return [v[1], (v[2] * v[1]) / 100, (v[3] * v[1]) / 100].map((p) => String(+p.toFixed(6)))
}
function range(d: Domain, i: number) {
  return d.ranges[i].map((a) => a.toFixed(2)).join('–')
}
function Cycle({
  fit,
  bundle: b,
  initial,
}: {
  fit: Study['fit']
  bundle: CycleModels
  initial?: string
}) {
  const [modelId, select] = useState('ridge')
  const model = b.models.find((m) => m.id === modelId)!
  const choices = b.models
    .map((m) => ({ id: m.id, name: title(m), ...m.metrics }))
    .sort((a, b) => a.mae - b.mae)
  const [ex, load] = useState(
    () =>
      fit.examples.find((e) => e.id === initial) ??
      fit.examples.find((e) => matches(fit.domains[0], e))!,
  )
  const [raw, change] = useState(() => inputs(ex))
  const d = fit.domains.find((a) => matches(a, ex))!
  const linked = fit.examples.filter((e) => matches(d, e))
  const row = model.predictions.find((p) => p.id === ex.id)!
  function choose(item: Example) {
    load(item)
    change(inputs(item))
  }
  const values = raw.map(Number)
  const original = inputs(ex)
  const edited = raw.some((v, i) => !v || +v !== +original[i])
  const valid = values.every((v) => Number.isFinite(v) && v > 0 && v <= 100)
  const features = [
    d.temperature,
    values[0],
    (100 * values[1]) / values[0],
    (100 * values[2]) / values[0],
    ...ex.values.slice(4),
  ]
  const inside =
    valid && features.every((v, i) => v >= d.ranges[i][0] - 1e-3 && v <= d.ranges[i][1] + 1e-3)
  const predicted = !edited ? row.predicted : inside ? predictCycle(model, features) : undefined
  const [principle, paper] = principles[model.id]
  return (
    <>
      <section className="panel ex-head age-top">
        <div className="ex-line">
          <h2>Cycle 10 retention prediction</h2>
          <ModelPicker
            busy={false}
            choice={choices.find((m) => m.id === modelId)!}
            list={choices}
            defaultId="ridge"
            onSelect={select}
          />
        </div>
        <p>
          Predict the median light-segment PCE in cycle 10 as a percentage of cycle 1. For time to 80%
          efficiency, use <a href="#survival">T₈₀ survival →</a>
        </p>
        <div className="ex-grid">
          <div>
            <label>
              Archive · contact · temperature · light per cycle
              <select
                aria-label="Cycling protocol"
                value={fit.domains.indexOf(d)}
                onChange={(e) =>
                  choose(fit.examples.find((item) => matches(fit.domains[+e.target.value], item))!)
                }
              >
                {fit.domains.map((o, k) => (
                  <option key={k} value={k}>
                    {o.version} · {o.layer} · {o.temperature} °C · {o.lightHours} h
                  </option>
                ))}
              </select>
            </label>
            <label>
              Input example
              <select
                aria-label="Input example"
                value={edited ? '' : ex.id}
                onChange={(e) => choose(linked.find((item) => item.id === e.target.value)!)}
              >
                {edited && (
                  <option value="" disabled>
                    Custom inputs
                  </option>
                )}
                {linked.map((item) => (
                  <option key={item.id}>{item.id}</option>
                ))}
              </select>
            </label>
            <div className="ex-three">
              {raw.map((v, i) => (
                <label key={i}>
                  Cycle {i + 1} PCE (%)
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="any"
                    value={v}
                    onChange={(e) => change(raw.map((x, k) => (k === i ? e.target.value : x)))}
                  />
                </label>
              ))}
            </div>
            <div className="ex-line">
              <button className="link" onClick={() => change(inputs(ex))}>
                Restore example
              </button>
              <a href={'#curves/accelerated/' + ex.id}>View MPPT trace · {ex.id} →</a>
            </div>
            <p>
              Observed range for {d.n} traces · Cycle 1 PCE {range(d, 1)}%, cycle 2 retention{' '}
              {range(d, 2)}%, cycle 3 retention {range(d, 3)}%.
            </p>
          </div>
          <div>
            <Prediction
              predicted={predicted}
              observed={edited ? undefined : row.observed}
              basis={edited ? 'Custom prediction · full fit' : 'Held-out prediction · ' + ex.id}
            >
              {predicted == null ? (
                <p>
                  {valid
                    ? 'Inputs fall outside the observed ranges for this protocol.'
                    : 'Enter positive efficiencies up to 100%.'}
                </p>
              ) : (
                <p>
                  Predicted PCE at cycle 10 · <b>{((predicted * values[0]) / 100).toFixed(2)}%</b>.
                  Retention can exceed 100%.
                </p>
              )}
              {edited && (
                <p>
                  Custom inputs have no measured outcome. The calculator uses all {b.n} traces for
                  fitting.
                </p>
              )}
            </Prediction>
            <p>
              <b>How it works</b> · {principle}{' '}
              <a href={paper} target="_blank" rel="noreferrer">
                Reference ↗
              </a>
            </p>
            <p>
              {edited
                ? 'Choose an example to see its held-out error.'
                : 'The model excluded ' +
                  row.group +
                  ' and all its pixels across both archives and every temperature.'}
            </p>
            {d.temperature === 65 && (
              <p className="age-warning">
                All five models have negative R² at 65 °C. Treat this estimate with caution.
              </p>
            )}
          </div>
        </div>
      </section>
      <section className="panel ex-head age-compare">
        <div className="ex-line">
          <h2>Model comparison</h2>
          <span>
            {b.n} traces · {b.groups} held-out device groups
          </span>
        </div>
        <p>
          Select a model to update the prediction and both plots. Lower MAE and RMSE are better. Both
          use percentage points.
        </p>
        <div className="tableScroll">
          <table>
            <thead>
              <tr>
                <th>Model</th>
                <th>MAE (pp)</th>
                <th>RMSE (pp)</th>
                <th>R²</th>
              </tr>
            </thead>
            <tbody>
              {choices.map((c) => (
                <tr key={c.id} className={modelId === c.id ? 'is-selected' : ''}>
                  <td>
                    <button
                      type="button"
                      className="link"
                      aria-pressed={c.id === modelId}
                      onClick={() => select(c.id)}
                    >
                      {c.name}
                    </button>
                  </td>
                  <td>{c.mae.toFixed(2)}</td>
                  <td>{c.rmse.toFixed(2)}</td>
                  <td>{c.r2.toFixed(3)}</td>
                </tr>
              ))}
              <tr>
                <td>Repeat cycle 3</td>
                <td>{b.baseline.mae.toFixed(2)}</td>
                <td>{b.baseline.rmse.toFixed(2)}</td>
                <td>{b.baseline.r2.toFixed(3)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <Diagnostics
          key={model.id}
          name={title(model)}
          rows={model.predictions}
          current={edited ? '' : ex.id}
          onPick={(id) => choose(fit.examples.find((item) => item.id === id)!)}
        />
        <h3>Validation by temperature · {title(model)}</h3>
        <div className="tableScroll">
          <table>
            <thead>
              <tr>
                <th>Temp.</th>
                <th>Traces</th>
                <th>MAE (pp)</th>
                <th>Repeat cycle 3 (pp)</th>
                <th>R²</th>
              </tr>
            </thead>
            <tbody>
              {model.byTemperature.map((r) => (
                <tr
                  key={r.temperature}
                  className={r.temperature === d.temperature ? 'is-selected' : ''}
                >
                  <td>{r.temperature} °C</td>
                  <td>{r.n}</td>
                  <td>{r.metrics.mae.toFixed(2)}</td>
                  <td>{r.baseline.mae.toFixed(2)}</td>
                  <td>{r.metrics.r2.toFixed(3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          At 65 °C, all five models have higher squared error than the observed subgroup mean.
          Temperature and light duration vary together, so their effects cannot be separated here.
        </p>
      </section>
      <section className="panel ex-head" tabIndex={-1} id="model-guide">
        <h2>Model guide &amp; references</h2>
        <p>
          Inputs include temperature, cycle 1 PCE, retention at cycles 2 and 3, hole contact and archive
          version. Each validation fold excludes one device number across temperatures, pixels and
          archives. The baseline repeats cycle 3 retention.
        </p>
        {b.models.map((m) => (
          <p key={m.id}>
            <a href={principles[m.id][1]} target="_blank" rel="noreferrer">
              {title(m)} ↗
            </a>{' '}
            · {m.description} {principles[m.id][0]}
          </p>
        ))}
        <p>
          <a href="#download/collections">Models and held-out predictions</a> ·{' '}
          <a href="./expanded/life-model.json" download>
            Inputs and ranges
          </a>{' '}
          · <a href="#download/sources">Hartono data &amp; credits</a>
        </p>
      </section>
    </>
  )
}

function FieldForecast({ study: s }: { study: Outdoor }) {
  const [index, select] = useState(0)
  const [week, setWeek] = useState(0)
  const m = s.modules[index],
    r = m.history[week]
  const startYear = r.week.slice(0, 4)
  const endYear = new Date(Date.parse(r.week) + 6 * 86400000).getUTCFullYear().toString()
  const series = '#curves/outdoor/TESTARE-' + m.module + '-'
  return (
    <>
      <section className="panel ex-head">
        <div className="ex-line">
          <h2>One-week outdoor power forecast</h2>
          <b className="age-tag">Statistical baseline · 3-week median</b>
        </div>
        <p>
          Forecast weekly midday peak power using the median of the three preceding consecutive eligible
          weeks. This rule has no fitted ML parameters.
        </p>
        <div className="ex-grid">
          <div>
            <label>
              Module
              <select
                value={index}
                onChange={(e) => {
                  select(+e.target.value)
                  setWeek(0)
                }}
              >
                {s.modules.map((v, k) => (
                  <option key={k} value={k}>
                    {v.module}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Forecast week starting
              <select value={week} onChange={(e) => setWeek(+e.target.value)}>
                {m.history.map((a, k) => (
                  <option key={k} value={k}>
                    {a.week}
                  </option>
                ))}
              </select>
            </label>
            {startYear === endYear ? (
              <a href={series + startYear}>View TESTARE measurements →</a>
            ) : (
              <p>
                TESTARE measurements · <a href={series + startYear}>{startYear}</a> and{' '}
                <a href={series + endYear}>{endYear}</a>
              </p>
            )}
          </div>
          <Prediction
            predicted={r.predicted}
            observed={r.observed}
            unit=" mW"
            basis={'Historical forecast · ' + r.week}
          >
            <p>
              {m.n} weeks for {m.module} · MAE {m.mae.toFixed(2)} mW. Repeating the last week gives{' '}
              {m.lastMae.toFixed(2)} mW.
            </p>
          </Prediction>
        </div>
      </section>
      <section className="panel ex-head">
        <h2>Forecast validation · {m.module}</h2>
        <Diagnostics
          key={m.module}
          name="3-week median"
          unit="mW"
          rows={m.history.map((a) => ({ ...a, id: a.week }))}
          current={r.week}
          onPick={(k) => setWeek(m.history.findIndex((item) => item.week === k))}
        />
        <p>
          Across {s.n} module-weeks the three-week rule has MAE {s.mae.toFixed(2)} mW. Repeating the
          previous week gives {s.lastMae.toFixed(2)} mW.
        </p>
        <p>
          Each Monday–Sunday value is the median of daily medians from 11:00 to 14:00 logger time. Each
          day needs three readings and each week four eligible days. Power depends on weather and
          irradiance. These forecasts cannot establish service lifetime.
        </p>
        <p>
          <a href="./expanded/outdoor-model.json" download>
            Download weekly predictions
          </a>{' '}
          · <a href="#download/sources">TESTARE data &amp; credits</a>
        </p>
      </section>
    </>
  )
}
