import type { ReactNode } from 'react'
import { readAsset, useModels, type Choice } from './ModelPicker'
import { RetentionGuide, type RetentionResults as Results } from './ModelGuide'

const percent = (value: number) => value.toFixed(1) + '%'

async function loadForecast(choice: Choice, signal: AbortSignal) {
  const results = await readAsset<Results>(choice.validation, signal)
  if (results.n !== choice.n || !results.rows?.length || Math.abs(results.mae - choice.mae) > 0.001)
    throw Error('Retention data mismatch')
  return results
}
export function Forecast({ id, children }: { id: number; children: ReactNode }) {
  const { ready, picker } = useModels('ret', loadForecast)
  return (
    <>
      <div className="cv-forecast">
        {ready ? <ForecastCard id={id} results={ready.value} picker={picker} /> : picker}
      </div>
      {children}
      {ready && <RetentionGuide choice={ready.choice} results={ready.value} />}
    </>
  )
}

function ForecastCard({ id, results, picker }: { id: number; results: Results; picker: ReactNode }) {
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
        Persistence uses the last recorded PCE in the 24 h input window. Errors are in percentage points
        (pp).
      </p>
      <p>
        <a href={'#retention/' + id}>View validation and predict from your own trace →</a>
      </p>
    </section>
  )
}
