import { asset, modelList, readAsset, selectedModel } from './ModelPicker'
import { useEffect, useState } from 'react'

type Results = {
  n: number
  mae: number
  naiveMae: number
  minReference: number
  above100: number
  rows: ([number, number, number, number] | null)[]
}

const percent = (value: number) => value.toFixed(1) + '%'

export function Forecast({ id }: { id: number }) {
  const [data, set] = useState<{ results: Results; url: string; name: string }>()
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    modelList('ret', controller.signal)
      .then(async (list) => {
        const best = selectedModel('ret', list)
        const results = await readAsset<Results>(best.validation, controller.signal)
        if (!controller.signal.aborted) set({ results, name: best.name, url: asset(best.validation) })
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      })
    return () => controller.abort()
  }, [])

  if (!data)
    return <p role="status">{failed ? 'Forecast data unavailable.' : 'Loading retention estimates…'}</p>
  const { results, name, url } = data
  const row = results.rows[id]
  const metrics = row
    ? [
        ['Predicted', percent(row[0])],
        ['Observed', percent(row[1])],
        ['Persistence', percent(row[2])],
        ['Absolute error', Math.abs(row[1] - row[0]).toFixed(1) + ' pp'],
      ]
    : []

  return (
    <section className="panel" style={{ padding: '1.1rem', fontSize: '.88rem' }}>
      <h3>Predicting final retention from the first 24 h</h3>
      {row ? (
        <>
          <p style={{ marginTop: 4 }}>
            {name} · End of the 150 h window · Relative to the first-hour mean PCE of {row[3].toFixed(2)}
            %
          </p>
          <dl
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(118px, 100%), 1fr))',
              gap: '0.75rem',
              background: 'var(--soft)',
              padding: '.85rem',
              borderRadius: 8,
            }}
          >
            {metrics.map(([key, value], i) => (
              <div key={key}>
                <dt className="muted" style={{ fontSize: '.8rem' }}>
                  {key}
                </dt>
                <dd
                  style={{
                    margin: '4px 0 0',
                    fontSize: '1.12rem',
                    fontWeight: 700,
                    color: i === 0 ? 'var(--brand)' : 'var(--ink)',
                  }}
                >
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        </>
      ) : (
        <p style={{ marginBlock: '.7rem' }}>
          Excluded because first-hour mean PCE is below {results.minReference}%. Dividing by such a small
          value can inflate retention.
        </p>
      )}
      <p>
        Across {results.n.toLocaleString('en-US')} held-out traces, mean absolute error was{' '}
        <strong style={{ color: 'var(--ink)' }}>{results.mae.toFixed(2)} percentage points</strong> for
        the model and {results.naiveMae.toFixed(2)} for persistence.
      </p>
      <p>
        <a href={'#retention/' + id}>View validation and predict from your own trace →</a>
      </p>
      <details className="forecastHelp" style={{ marginTop: 8, fontSize: '.84rem' }}>
        <summary>How the estimates were tested</summary>
        <p>
          The first six readings set the reference. We excluded {results.rows.length - results.n} traces
          below {results.minReference}% mean PCE. Retention can exceed 100% when output rises (
          {results.above100} traces). Errors use percentage points (pp).
        </p>
        <p>
          Persistence carries reading 144 forward. The selected model uses only the first 144 readings to
          estimate retention at reading 900 (149 h 50 min after the first). Each of five consecutive ID
          blocks was held out in turn.
        </p>
        <p>
          Exploratory internal test on the authors’ cleaned and interpolated data. Interpolation may use
          later values. ID blocks may share experimental batches. This model does not estimate T₈₀.{' '}
          <a href={url} download>
            Download estimates (JSON)
          </a>
        </p>
      </details>
    </section>
  )
}
