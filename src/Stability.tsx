import { useDeferredValue, useMemo, useState } from 'react'
import { ArrowDownToLine, Check, Scale } from 'lucide-react'
import { type Device, type Query, filterRows, fmt, publications, reset } from './data'
import { Export, Results } from './ui'

const measures = {
  stability: 'All measured',
  t80: 'Reported T₈₀',
  t95: 'Reported T₉₅',
  duration: 'Test duration',
}
const conditions = {
  protocol: 'Protocol',
  light: 'Test light',
  bias: 'Electrical load',
  atmosphere: 'Atmosphere',
}
type Condition = keyof typeof conditions
type Metric = keyof typeof measures
const keys = Object.keys(conditions) as Condition[]
type Props = {
  all: Device[]
  chosen: Device[]
  toggle: (d: Device) => void
  open: (d: Device) => void
  compare: () => void
}
export function PerlaTests() {
  return (
    <a href="./data/perla-stability.csv" download className="perlaLink">
      <ArrowDownToLine size={16} /> PERLA stability checkpoints (CSV)
    </a>
  )
}
export function Stability({ all, chosen, toggle, open, compare }: Props) {
  const [metric, pick] = useState<Metric>('t80')
  const [f, set] = useState<Query>(reset)
  const [conditionsChosen, select] = useState<Partial<Record<Condition, string>>>({})
  const [hideFlags, hide] = useState(false)
  const applied = useDeferredValue(f)
  const measured = useMemo(() => all.filter((d) => d.stability === true), [all])
  const choices = useMemo(
    () =>
      keys.map((key) => {
        const options = new Set(measured.map((d) => d[key]).filter((s): s is string => s != null))
        return { key, labels: [...options].sort() }
      }),
    [measured],
  )
  const base = useMemo(
    () =>
      filterRows(measured, applied).filter((d) =>
        keys.every((k) => !conditionsChosen[k] || d[k] === conditionsChosen[k]),
      ),
    [measured, applied, conditionsChosen],
  )
  const counts = useMemo(
    () =>
      (Object.keys(measures) as Metric[]).map((k) => ({
        k,
        count: base.filter((d) => d[k] != null && (!hideFlags || !d.t80_note)).length,
      })),
    [base, hideFlags],
  )
  const rows = useMemo(
    () => base.filter((d) => d[metric] != null && (!hideFlags || !d.t80_note)),
    [base, metric, hideFlags],
  )
  const flagged = base.filter((d) => d[metric] != null && d.t80_note).length
  const clear = () => {
    select({})
    hide(false)
    set(reset)
    pick('t80')
  }
  return (
    <>
      <div className="heading">
        <div>
          <h1>Stability</h1>
          <p role="status">
            {fmt(rows.length)} device records · {fmt(publications(rows))} publication DOIs
          </p>
        </div>
        <div className="actions">
          <a className="btn" href="#curves/mppt">
            MPPT curves
          </a>
          <button className="btn" onClick={compare}>
            <Scale size={20} />
            Compare ({chosen.length})
          </button>
          <Export rows={rows} />
        </div>
      </div>
      <div className="stack life">
        <section className="panel lifeFilter">
          <div className="lifeTabs" role="group" aria-label="Choose a reported measurement">
            {counts.map(({ k, count }) => (
              <button key={k} aria-pressed={metric === k} onClick={() => pick(k)}>
                <span>
                  {measures[k]}
                  {metric === k && <Check size={16} />}
                </span>
                <strong>{fmt(count)}</strong>
              </button>
            ))}
          </div>
          <p>
            <strong>T₈₀</strong> and <strong>T₉₅</strong> give the time to 80% and 95% of initial
            efficiency. For a cell starting at 20% PCE, T₈₀ is the time to 16% PCE.{' '}
            <strong>Duration</strong> is total exposure, even if the cell never reached a threshold.
          </p>
          <div className="conditions">
            {choices.map(({ key, labels }) => (
              <label key={key}>
                {conditions[key]}
                <select
                  value={conditionsChosen[key] ?? ''}
                  onChange={(e) => select({ ...conditionsChosen, [key]: e.target.value })}
                >
                  <option value="">All</option>
                  {labels.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <div className="quality">
            <label className="check">
              <input type="checkbox" checked={hideFlags} onChange={() => hide(!hideFlags)} />
              Exclude flagged T₈₀ values ({flagged})
            </label>
            <button className="link" onClick={clear}>
              Reset
            </button>
          </div>
        </section>
        <Results
          {...{ rows, chosen, toggle, open, f, clear }}
          lifetime={metric}
          patch={(p) => set({ ...f, ...p })}
        />
        <section className="panel article">
          <h2>Reading the stability data</h2>
          <p>
            The PDP table includes devices marked as stability tested. A dash means the value is
            unavailable. “Check” marks zero T₈₀ values or times longer than the reported exposure. Select
            a row for the source, test conditions and quality notes. Dark storage and illuminated
            operation measure different behavior.
          </p>
          <p>
            PERLA Extract includes 208 checkpoints from 107 tests across 23 papers, including comparison
            specimens. All nine T₈₀ values refer to device families. These checkpoints are available
            separately and do not contribute to the device counts above.
          </p>
          <PerlaTests />
        </section>
      </div>
    </>
  )
}
