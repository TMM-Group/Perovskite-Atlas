import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { agePath } from '../src/curves.ts'
import { predictRetention, parseRetentionCSV } from '../src/retentionModels.ts'

const read = (path) => readFileSync(new URL('../public/' + path, import.meta.url))
const json = (name) => JSON.parse(read('curves/' + name))
const index = json('ret-index.json')
const baseline = json('forecast.json')
const sample = parseRetentionCSV(read('curves/early-mppt-402.csv').toString())

test('retention models share an identical cohort and score every eligible trace', () => {
  assert.deepEqual(
    index.map((row) => row.mae),
    index.map((row) => row.mae).sort((a, b) => a - b),
  )
  assert.deepEqual(index.map((row) => row.id).sort(), ['cat', 'distill', 'dpt', 'hist', 'lgb'])
  for (const option of index) {
    const report = json(option.validation)
    assert.equal(option.n, 2209)
    assert.equal(report.n, option.n)
    assert.equal(report.rows.length, 2245)
    assert.deepEqual(
      report.folds.map((row) => [row.firstId, row.lastId, row.n]),
      baseline.folds.map((row) => [row.firstId, row.lastId, row.n]),
    )
    const close = (a, b) => assert(Math.abs(a - b) < 0.0001)
    let count = 0,
      total = 0,
      squared = 0,
      mean = 0,
      sum = 0
    for (let i = 0; i < report.rows.length; i++) {
      const row = report.rows[i]
      assert.deepEqual(row?.slice(1), baseline.rows[i]?.slice(1))
      if (!row) continue
      const [prediction, measured] = row
      assert(Number.isFinite(prediction) && prediction >= 0)
      count++
      total += Math.abs(prediction - measured)
      squared += (prediction - measured) ** 2
      mean += measured
      sum += measured ** 2
    }
    assert.equal(count, option.n)
    close(option.mae, total / count)
    close(option.rmse, Math.sqrt(squared / count))
    close(option.r2, 1 - squared / (sum - mean ** 2 / count))
    assert.equal(option.r2.toFixed(3), (1 - squared / (sum - mean ** 2 / count)).toFixed(3))
    if (option.id === 'distill' || option.id === 'dpt') {
      assert.equal(option.teacher.name, option.id === 'dpt' ? 'TabDPT v1.3' : 'TabICLv2')
      assert.deepEqual(option.teacher, report.teacher)
      assert.deepEqual(option.teacher, json(option.model).teacher)
    }
  }
})

// SHA-256 of all predictions at 1e-5 percentage points from the native
// estimators in build_retention_models.py, plus the original build_retention.py.
const signatures = {
  dpt: 'd876d36418c72bb9b528eb5913e7f2066dd370b22997285b49ac8fb121032b6c',
  hist: 'f015ddd17bacda584139c0c2a3831d482b89a00ee580824e9c1e71820b168b76',
  cat: '9210ed45711f2e2157a9b891334809afdda3c1e62a108dbfa70e0e8d79e7011f',
  lgb: '82bdd00b5cbfc6ae2c65bb6d3067bd3978414bc189644e2d15833442dda32769',
  distill: '25ab4f8e13c9c5982c0f97f156c7286b14b0fd0c168d719051839426698115d0',
}

for (const choice of index) {
  test(choice.name + ' browser replay, eligibility and 24-hour cutoff', () => {
    const model = json(choice.model)
    const results = []
    let i = 0
    for (let b = 0; b < 45; b++) {
      for (const trace of JSON.parse(gunzipSync(read(agePath(b))))) {
        const row = baseline.rows[i++]
        if (!row) {
          assert.throws(() => predictRetention(model, trace), /1% PCE/)
          continue
        }
        const p = predictRetention(model, trace)
        assert(Math.abs(p.reference - row[3]) < 0.0001 && Math.abs(p.persistence - row[2]) < 0.0001)
        assert(p.finalPce >= 0 && p.finalPce <= 100)
        results.push(Math.round(p.predicted * 100000))
      }
    }
    assert.equal(results.length, choice.n)
    assert.deepEqual(
      predictRetention(model, sample),
      predictRetention(model, [...sample, NaN, Infinity]),
    )
    assert.throws(() => predictRetention(model, sample.slice(1)), /144/)
    assert.equal(createHash('sha256').update(results.join(',')).digest('hex'), signatures[choice.id])
  })
}
