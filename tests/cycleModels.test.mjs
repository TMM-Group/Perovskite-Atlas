import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { predictCycle } from '../src/cycleModels.ts'

const read = (file) => readFileSync(new URL('../public/expanded/' + file, import.meta.url))
const hash = (raw) => createHash('sha256').update(raw).digest('hex')
const source = read('life-model.json')
const prior = JSON.parse(source)
const binary = read('cycle-models.json.gz')
const study = JSON.parse(gunzipSync(binary))
const examples = prior.fit.examples.map(({ values }) => values)

function checkMetrics(rows, key, result) {
  const n = rows.length
  const mean = rows.reduce((sum, r) => sum + r.observed, 0) / n
  const total = rows.reduce((sum, r) => sum + (r.observed - mean) ** 2, 0)
  const squared = rows.reduce((sum, r) => sum + (r.observed - r[key]) ** 2, 0)
  const absolute = rows.reduce((sum, r) => sum + Math.abs(r.observed - r[key]), 0)
  const close = (actual, expected) => assert(Math.abs(actual - expected) < 0.00001)
  close(result.mae, absolute / n)
  close(result.rmse, Math.sqrt(squared / n))
  close(result.r2, 1 - squared / total)
}

test('Cycle models hold out the same device numbers, pixels and source observations', () => {
  assert.equal(study.sourceSha256, hash(source))
  assert(binary.length < 1_000_000)
  assert.deepEqual(study.features, prior.features)
  assert.deepEqual([study.n, study.groups], [290, 8])
  assert.deepEqual(study.models.map((m) => m.id).sort(), ['cat', 'lgb', 'rf', 'ridge', 'xgb'])
  assert.deepEqual(study.baseline, prior.baseline)
  checkMetrics(prior.predictions, 'baseline', study.baseline)
  const ridge = study.models.find((m) => m.id === 'ridge')
  assert.deepEqual(ridge.predictions, prior.predictions)
  assert.deepEqual(ridge.metrics, prior.model)
  const errors = study.models.map((m) => m.metrics.mae)
  assert.deepEqual(
    errors,
    [...errors].sort((a, b) => a - b),
  )
  for (const m of study.models) {
    assert.equal(m.predictions.length, study.n)
    assert.equal(new Set(m.predictions.map((r) => r.id)).size, study.n)
    assert.equal(new Set(m.predictions.map((r) => r.group)).size, study.groups)
    for (const [i, r] of m.predictions.entries()) {
      const original = prior.predictions[i]
      assert.deepEqual({ ...r, predicted: original.predicted }, original)
      assert.equal(r.group, r.id.split('-')[2])
      assert.equal(r.id, prior.fit.examples[i].id)
      assert(Number.isFinite(r.predicted))
    }
    checkMetrics(m.predictions, 'predicted', m.metrics)
    assert.deepEqual(
      m.byTemperature.map((s) => s.temperature),
      [25, 35, 45, 55, 65],
    )
    for (const s of m.byTemperature) {
      const subset = m.predictions.filter((r) => r.temperature === s.temperature)
      assert.equal(subset.length, s.n)
      checkMetrics(subset, 'predicted', s.metrics)
      checkMetrics(subset, 'baseline', s.baseline)
    }
  }
})

// Compare 290 real input vectors and 290 off-sample perturbations to each
// training library's full-fit predictions, rounded to 1e-5 percentage points.
const probes = examples.map(([t, p, r2, r3, ...flags]) => [
  t,
  p + 0.013,
  r2 - 0.125,
  r3 + 0.1875,
  ...flags,
])
for (const m of study.models) {
  test(m.name + ' matches native cycle predictions in browser arithmetic', () => {
    const predictions = [...examples, ...probes].map((x) => predictCycle(m, x))
    assert(predictions.every(Number.isFinite))
    assert.equal(hash(predictions.map((p) => Math.round(p * 100000)).join(',')), m.nativeSha256)
    assert.throws(() => predictCycle(m, examples[0].slice(1)))
    assert.throws(() => predictCycle(m, [25, 12, 100, NaN, 0, 0, 0]))
    assert.throws(() => predictCycle(m, [25, 0, 100, 95, 0, 0, 0]))
    assert.throws(() => predictCycle(m, [25, 12, 100, 95, 1, 1, 0]))
    assert.throws(() => predictCycle(m, [65, 12, 100, 95, 0, 0, 0]))
  })
}
