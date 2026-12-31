import { useState } from 'react'
import { File } from './CollectionFile'
import { Numbers } from './CollectionBrowser'
import { TracePlot } from './TracePlot'
import { type Age } from './expanded'
type Stats = { mae: number; rmse: number; r2: number }
type Benchmark = { model: Stats; baseline: Stats; n: number; temperature: number }
type Domain = Pick<Age, 'temperature' | 'version' | 'layer'> & {
  lightHours: number
  n: number
  ranges: [number, number][]
}
type Study = {
  groups: number
  model: Stats
  n: number
  baseline: Stats
  byTemperature: Benchmark[]
  fit: {
    intercept: number
    coeff: number[]
    domains: Domain[]
    examples: { id: string; values: number[] }[]
  }
}
type Module = {
  module: string
  n: number
  mae: number
  lastMae: number
  history: { week: string; observed: number; predicted: number; last: number }[]
}
type Outdoor = { modules: Module[]; n: number; mae: number; lastMae: number }

export default function AgeModel({ outdoor }: { outdoor: boolean }) {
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
        <File<Study> url="./expanded/life-model.json">{(s) => <Cycle study={s} />}</File>
      )}
    </div>
  )
}
function Cycle({ study: s }: { study: Study }) {
  const [index, select] = useState(0)
  const d = s.fit.domains[index]
  return (
    <div className="panel ex-head">
      <div className="ex-line">
        <h2>Cycle 10 retention</h2>
        <a href="#curves/accelerated">Hartono · MPPT curves →</a>
      </div>
      <p>
        Estimate median light-segment efficiency in cycle 10 relative to cycle 1. Match your test
        protocol, then enter the median PCE recorded in each of the first three light segments.
      </p>
      <div className="ex-grid">
        <div>
          <label>
            Archive · contact · temperature · light per cycle
            <select
              aria-label="Cycling protocol"
              value={index}
              onChange={(e) => select(+e.target.value)}
            >
              {s.fit.domains.map((o, k) => (
                <option key={k} value={k}>
                  {o.version} · {o.layer} · {o.temperature} °C · {o.lightHours} h
                </option>
              ))}
            </select>
          </label>
          <CycleInputs key={index} d={d} fit={s.fit} />
        </div>
        <div>
          <h3>Held-out performance</h3>
          <p>
            All {s.n} traces in {s.groups} folds, holding out one device number and its pixels across
            temperatures and archives. MAE is in percentage points. Persistence repeats the cycle 3
            retention.
          </p>
          <div className="tableScroll">
            <table>
              <thead>
                <tr>
                  <th>Temp.</th>
                  <th>Traces</th>
                  <th>Ridge MAE</th>
                  <th>Persistence MAE</th>
                  <th>R²</th>
                </tr>
              </thead>
              <tbody>
                {[...s.byTemperature, { ...s, temperature: 0 }].map((r) => (
                  <tr
                    key={r.temperature}
                    style={r.temperature === d.temperature ? { background: 'var(--tint)' } : undefined}
                  >
                    <td>{r.temperature ? r.temperature + ' °C' : 'All'}</td>
                    <td>{r.n}</td>
                    <td>{r.model.mae.toFixed(2)}</td>
                    <td>{r.baseline.mae.toFixed(2)}</td>
                    <td>{r.model.r2.toFixed(3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            At 65 °C the held-out R² is negative. The mean observed outcome for that subset gives a
            lower squared error. Temperature and light duration vary together, so this test cannot
            isolate the effect of temperature.
          </p>
        </div>
      </div>
      <p>
        The calculator uses a ridge regression fitted to all 290 traces. It estimates short-cycle
        retention only.{' '}
        <a href="./expanded/life-model.json" download>
          Model, coefficients and held-out predictions
        </a>{' '}
        · <a href="#endpoints">Explore reported T₈₀ bounds</a>
      </p>
    </div>
  )
}
function CycleInputs({ d, fit }: { d: Domain; fit: Study['fit'] }) {
  const linked = fit.examples.filter((ex) => [0, 4, 5, 6].every((i) => ex.values[i] === d.ranges[i][0]))
  const [example, useExample] = useState(0)
  const inputs = (i: number) => {
    const v = linked[i].values
    return [v[1], (v[2] * v[1]) / 100, (v[3] * v[1]) / 100].map((p) => String(+p.toFixed(6)))
  }
  const [raw, change] = useState(() => inputs(0)),
    values = raw.map(Number)
  const features = [
    d.temperature,
    values[0],
    (100 * values[1]) / values[0],
    (100 * values[2]) / values[0],
    ...linked[0].values.slice(4),
  ]
  const valid = values.every((x, i) => !!raw[i] && Number.isFinite(x) && x > 0 && x <= 100)
  const inside =
    valid && features.every((x, j) => x >= d.ranges[j][0] - 0.001 && x <= d.ranges[j][1] + 0.001)
  const predicted = fit.intercept + features.reduce((y, x, i) => y + x * fit.coeff[i], 0)
  return (
    <>
      <label>
        Load a measured example
        <select
          value={example}
          onChange={(e) => {
            useExample(+e.target.value)
            change(inputs(+e.target.value))
          }}
        >
          {linked.map((ex, k) => (
            <option key={ex.id} value={k}>
              {ex.id}
            </option>
          ))}
        </select>
      </label>
      <div className="ex-three">
        {raw.map((v, i) => (
          <label key={i}>
            Cycle {i + 1} PCE (%)
            <input
              type="number"
              step="any"
              min="0"
              max="100"
              value={v}
              onChange={(e) => change(raw.map((x, k) => (k === i ? e.target.value : x)))}
            />
          </label>
        ))}
      </div>
      <div className="ex-output" role="status">
        {inside ? (
          <>
            <strong>{predicted.toFixed(2)}%</strong> of initial PCE ·{' '}
            {((predicted * values[0]) / 100).toFixed(2)}% PCE at cycle 10
          </>
        ) : valid ? (
          'Outside the observed ranges for this protocol.'
        ) : (
          'Enter positive efficiencies up to 100%.'
        )}
      </div>
      <p>
        Training range across {d.n} traces · Cycle 1 PCE {range(d, 1)}%, cycle 2 retention {range(d, 2)}
        %, cycle 3 retention {range(d, 3)}%. Relative retention can exceed 100%.
      </p>
      <button className="link" onClick={() => change(inputs(example))}>
        Restore measurements
      </button>
    </>
  )
}
function range(d: Domain, i: number) {
  return d.ranges[i].map((a) => a.toFixed(2)).join('–')
}
function FieldForecast({ study: s }: { study: Outdoor }) {
  const [index, select] = useState(0)
  const m = s.modules[index],
    dates = m.history.map((r) => Date.parse(r.week))
  return (
    <div className="panel ex-head">
      <div className="ex-line">
        <h2>One-week outdoor power forecast</h2>
        <a href="#curves/outdoor">TESTARE · module data →</a>
      </div>
      <p>
        For each eligible week, compare the observed midday peak power with a prediction using the
        median of the previous three consecutive eligible weeks. Only prior observations enter the
        forecast.
      </p>
      <Numbers
        items={[
          ['Module-weeks', s.n],
          ['Three-week MAE (mW)', s.mae.toFixed(2)],
          ['Previous-week MAE (mW)', s.lastMae.toFixed(2)],
          ['Logger IDs', s.modules.length],
        ]}
      />
      <div className="ex-grid">
        <div>
          <TracePlot
            key={m.module}
            x={dates.map((t) => (t - dates[0]) / 604800000)}
            gap={2}
            y={m.history.map((r) => r.observed)}
            second={m.history.map((r) => r.predicted)}
            labels={['Observed', 'Forecast']}
            xTitle={'Weeks from ' + m.history[0].week}
            yTitle="Midday peak power (mW)"
            title={m.module + ' · Weekly power'}
            xUnit="wk"
            unit="mW"
            filename={'TESTARE-' + m.module}
            creditText="Paraskeva et al. · 10.5281/zenodo.20923161 · CC BY 4.0 · Atlas forecast"
          />
          <div className="cv-legend">
            <span>Observed</span>
            <span>Forecast</span>
          </div>
        </div>
        <div>
          <label>
            Module
            <select value={index} onChange={(e) => select(+e.target.value)}>
              {s.modules.map((v, k) => (
                <option key={k} value={k}>
                  {v.module}
                </option>
              ))}
            </select>
          </label>
          <p>
            {m.n} forecasts · {m.history[0].week} to {m.history.at(-1)?.week}. The three-week rule has
            MAE {m.mae.toFixed(2)} mW. Repeating the previous week gives {m.lastMae.toFixed(2)} mW.
          </p>
          <p>
            Each Monday–Sunday value is the median of daily medians recorded between 11:00 and 14:00
            logger time. Each day needs three readings and each week needs four eligible days. Gaps are
            excluded.
          </p>
          <p>
            Changing light and weather affect power. These measurements cannot establish a module’s
            service lifetime.
          </p>
          <a href="./expanded/outdoor-model.json" download>
            Download weekly predictions
          </a>
        </div>
      </div>
    </div>
  )
}
