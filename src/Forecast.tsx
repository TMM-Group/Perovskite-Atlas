import { asset, readAsset, useModels, type Choice } from './ModelPicker'

type Results = {
  n: number
  mae: number
  naiveMae: number
  minReference: number
  above100: number
  rows: ([number, number, number, number] | null)[]
}

const percent = (value: number) => value.toFixed(1) + '%'

async function loadForecast(choice: Choice, signal: AbortSignal) {
  const results = await readAsset<Results>(choice.validation, signal)
  if (results.n !== choice.n || !results.rows?.length || Math.abs(results.mae - choice.mae) > 0.001)
    throw Error('Retention data mismatch')
  return results
}
export function Forecast({ id }: { id: number }) {
  const { ready, picker } = useModels('ret', loadForecast)
  if (!ready) return picker
  const { value: results, choice } = ready
  const url = asset(choice.validation)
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
      <div className="withPicker">
        <h3>Predict 150 h retention</h3>
        {picker}
      </div>
      {row ? (
        <>
          <p style={{ marginTop: 4 }}>
            First 24 h of MPPT · Relative to the first-hour mean PCE of {row[3].toFixed(2)}%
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
