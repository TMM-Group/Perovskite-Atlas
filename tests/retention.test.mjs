import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { ageCredit, agePath, csvText } from '../src/curves.ts'
import { parseRetentionCSV, predictRetention } from '../src/retention.ts'

const read = (path) => readFileSync(new URL('../public/' + path, import.meta.url))
const batch = (i) => JSON.parse(gunzipSync(read(agePath(i))))
const model = JSON.parse(read('curves/retention.json'))
const trace = batch(8)[2]
const first = trace.slice(0, 144)

test('all qualifying browser estimates agree with the pinned sklearn export', () => {
  const reference = JSON.parse(read('curves/forecast.json'))
  const estimates = []
  let n = 0
  for (let b = 0; b < 45; b++) {
    for (const y of batch(b)) {
      const expected = reference.rows[n++]
      if (!expected) {
        assert.throws(() => predictRetention(model, y), /1% PCE/)
        continue
      }
      const p = predictRetention(model, y)
      assert(Math.abs(p.reference - expected[3]) < 0.0001)
      assert(Math.abs(p.persistence - expected[2]) < 0.0001)
      assert(p.predicted >= 0 && p.finalPce <= 100)
      estimates.push(Math.round(p.predicted * 100000))
    }
  }
  assert.equal(estimates.length, 2209)
  assert.equal(model.n, estimates.length)
  // From scripts/build_retention.py using the native estimator's predictions.
  assert.equal(
    createHash('sha256').update(estimates.join(',')).digest('hex'),
    'f015ddd17bacda584139c0c2a3831d482b89a00ee580824e9c1e71820b168b76',
  )
})

test('only the first 144 samples contribute to deployment predictions', () => {
  assert.deepEqual(
    predictRetention(model, trace),
    predictRetention(model, [...first, ...Array(756).fill(NaN)]),
  )
  assert.deepEqual(parseRetentionCSV(first.join('\n') + '\ninvalid,not,read'), first)
  assert.equal(
    predictRetention(model, first).reference,
    first.slice(0, 6).reduce((sum, v) => sum + v, 0) / 6,
  )
})

test('import the original Atlas export, single-column PCE and time-based traces', () => {
  const csv = csvText(
    ['trace_id', 'sample_1_based', 'elapsed_h', 'pce_percent', 'retention_vs_first_percent', 'credit'],
    trace.map((v, i) => [402, i + 1, i / 6, v, (100 * v) / trace[0], ageCredit]),
  )
  assert.deepEqual(parseRetentionCSV('\uFEFF' + csv), first)
  assert.deepEqual(parseRetentionCSV('PCE_percent\n' + trace.join('\n')), first)
  const timed = trace.map((v, i) => [(i / 6).toFixed(2), v].join(',')).join('\n')
  assert.deepEqual(parseRetentionCSV('time_h,pce_percent\n' + timed), first)
  assert.deepEqual(parseRetentionCSV(timed), first)
  assert.throws(() => parseRetentionCSV(csv.replace('402,2,', '403,2,')), /trace ID/)
  assert.throws(() => parseRetentionCSV(csv.replace('402,2,', '402,4,')), /sample numbers/)
})

test('reject unsupported columns, discontinuities, missing samples and invalid PCE', () => {
  assert.throws(() => parseRetentionCSV('time_s,pce_percent\n' + trace.join('\n')), /time column/)
  assert.throws(
    () => parseRetentionCSV('elapsed_h,time_h,pce_percent\n' + trace.join('\n')),
    /time column/,
  )
  assert.throws(
    () =>
      parseRetentionCSV(
        'elapsed_h,pce_percent\n' +
          first.map((v, i) => [i / 6 + (i >= 2 ? 0.166 : 0), v].join(',')).join('\n'),
      ),
    /intervals/,
  )
  assert.throws(() => parseRetentionCSV(first.slice(1).join('\n')), /144/)
  assert.throws(() => parseRetentionCSV(['pce_percent', '-1', ...first].join('\n')), /between 0 and 100/)
  assert.throws(
    () => parseRetentionCSV(['pce_percent', '101', ...first].join('\n')),
    /between 0 and 100/,
  )
  for (const s of ['', 'NaN', 'Infinity', '=1+2', '10%', '0x2']) {
    assert.throws(() => parseRetentionCSV(['pce_percent', s, ...first].join('\n')), /invalid PCE/)
  }
  assert.throws(() => predictRetention(model, Array(144).fill(0.18)), /1% PCE/)
  assert.throws(() => predictRetention(model, first.slice(0, 143)), /144/)
  assert.throws(() => predictRetention(model, [NaN, ...first]), /between 0 and 100/)
  assert(predictRetention(model, Array(144).fill(35)).warnings.some((s) => s.includes('outside')))
})
