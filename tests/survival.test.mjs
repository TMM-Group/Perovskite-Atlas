import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import {
  fields,
  nextProfile,
  survivalAt,
  survivalCurve,
  survivalScale,
  medianT80,
  predictionTime,
} from '../src/survival.ts'

const bytes = (name) => readFileSync(new URL('../public/expanded/' + name, import.meta.url))
const study = JSON.parse(bytes('survival-model.json'))
const source = bytes('life-t80.json.gz')
const records = JSON.parse(gunzipSync(source))
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`)

test('The published calculator only uses the development papers and observed conditions', () => {
  assert.equal(createHash('sha256').update(source).digest('hex'), study.inputSha256)
  assert.equal(study.profiles.length, 96)
  assert.equal(
    study.profiles.reduce((n, p) => n + p.count, 0),
    366,
  )
  assert.equal(study.features.length, study.fit.model.coefficients.length)
  assert.equal(study.fit.baseline.coefficients.length, 1)
  assert.equal(study.ridge, 4)
  const rows = new Map(records.map((r) => [r.id, r]))
  const papers = new Map()
  const predictions = study.predictions
  assert.equal(predictions.length, 438)
  assert.equal(new Set(predictions.map((p) => p.id)).size, 438)
  for (const p of predictions) {
    const original = rows.get(p.id)
    assert.equal(original.cohort, p.cohort)
    assert.equal(original.doi, p.doi)
    assert.equal(p.fold !== 0, p.cohort === 'Development')
    if (papers.has(p.doi)) assert.equal(p.fold, papers.get(p.doi))
    papers.set(p.doi, p.fold)
    const fit = p.fold ? study.folds[p.fold - 1].fit : study.fit
    near(p.model.shape, fit.model.shape)
    near(p.baseline.shape, fit.baseline.shape)
    near(p.baseline.scale, Math.exp(fit.baseline.coefficients[0]))
  }
  assert.equal(papers.size, 127)
  assert.deepEqual([...new Set(papers.values())].sort(), [0, 1, 2, 3, 4, 5])
})

test('All 438 held-out scores use the original exact, left, right or interval likelihoods', () => {
  const rows = new Map(records.map((r) => [r.id, r]))
  const count = {}
  for (const p of study.predictions) {
    const { status, lower: l, upper: u } = rows.get(p.id)
    count[status] = (count[status] ?? 0) + 1
    for (const { scale, shape, loss } of [p.model, p.baseline]) {
      const s = (t) => survivalAt(scale, shape, t)
      let likelihood
      if (status === 'right_censored') likelihood = s(l)
      else if (status === 'left_censored') likelihood = 1 - s(u)
      else if (status === 'interval_event') likelihood = s(l) - s(u)
      else if (status === 'exact_event')
        likelihood = (shape / scale) * Math.pow(l / scale, shape - 1) * s(l)
      else assert.fail('Unknown evidence type')
      near(loss, -Math.log(likelihood))
    }
  }
  assert.deepEqual(count, study.groups)
  for (const [i, row] of study.metrics.entries()) {
    const fold = study.predictions.filter((p) =>
      i === 0 ? p.fold !== 0 : i === 1 ? p.fold === 0 : p.cohort === row.label,
    )
    assert.equal(fold.length, row.n)
    assert.equal(new Set(fold.map((p) => p.doi)).size, row.papers)
    for (const key of ['model', 'baseline'])
      near(row[key], fold.reduce((n, p) => n + p[key].loss, 0) / row.n)
  }
  assert.ok(study.metrics[0].model < study.metrics[0].baseline)
  assert.ok(study.metrics[1].model > study.metrics[1].baseline)
})

test('Every observed profile is reachable and has a decreasing survival curve with the correct median', () => {
  for (const p of study.profiles) {
    let current = study.profiles[0]
    for (const key of fields) current = nextProfile(study.profiles, current, key, String(p[key]))
    assert.equal(current, p)
    const shape = study.fit.model.shape
    const scale = survivalScale(study, p)
    const median = medianT80(scale, shape)
    assert.ok(median > 0)
    near(survivalAt(scale, shape, median), 0.5)
    const curve = survivalCurve(study, p, 1234.5)
    assert.equal(curve.x[curve.start], 1234.5)
    near(curve.probability, 100 * survivalAt(scale, shape, 1234.5))
    near(curve.y[0], 100)
    for (const seq of [curve.y, curve.second])
      assert.ok(
        seq.every((v, i) => Number.isFinite(v) && v >= 0 && v <= 100 && (!i || v <= seq[i - 1])),
      )
  }
  assert.equal(survivalCurve(study, study.profiles[0], null).probability, null)
  assert.equal(predictionTime('0', study.horizon), 0)
  assert.equal(predictionTime('9600', study.horizon), 9600)
  for (const input of ['', '-1', 'NaN', '9601', 'Infinity'])
    assert.equal(predictionTime(input, study.horizon), null)
})
