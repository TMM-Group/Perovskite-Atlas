import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { predictPCE } from '../src/predict.ts'

const asset = (path) =>
  JSON.parse(readFileSync(new URL('../public/curves/' + path, import.meta.url), 'utf8'))
const model = asset('design.json')
const validation = asset('design-parity.json')

test('every eligible trial has a held-out point, and all parity metrics match', () => {
  assert.equal(validation.dataSha256, model.dataSha256)
  assert.equal(validation.points.length, 34011)
  assert.equal(validation.points.length, model.records)
  const folds = new Set()
  let ySum = 0,
    ySq = 0,
    abs = 0,
    squared = 0
  const n = validation.points.length
  for (const [obs, pred, fold] of validation.points) {
    assert(Number.isFinite(obs) && Number.isFinite(pred))
    folds.add(fold)
    ySum += obs
    ySq += obs ** 2
    abs += Math.abs(obs - pred)
    squared += (obs - pred) ** 2
  }
  assert.deepEqual([...folds].sort(), [1, 2, 3, 4, 5])
  assert.equal(Number((abs / n).toFixed(3)), model.mae)
  assert.equal(Number(Math.sqrt(squared / n).toFixed(3)), model.rmse)
  assert.equal(Number((1 - squared / (ySq - ySum ** 2 / n)).toFixed(3)), model.r2)
})

test('browser inference matches the scikit-learn full-cohort fit for all 665 screened combinations', () => {
  const predictions = model.designs.map((d) => {
    const p = predictPCE(model, d)
    assert.equal(p.records, d.records)
    assert.equal(p.papers, d.papers)
    assert(Math.abs(p.observed - d.observed) < 0.006)
    if (p.pce === null) {
      assert.equal(p.support, 'unsupported')
      assert.match(p.reason, /physical/)
      return '-'
    }
    assert.equal(p.support, 'published')
    return p.pce.toFixed(5)
  })
  // Python ridge().fit(...).predict(encode(pd.DataFrame(result['designs']))) in
  // the screen's stable order, rendering values outside the physical range as "-".
  const digest = createHash('sha256').update(predictions.join('\n')).digest('hex')
  assert.equal(digest, 'b5ee0d21a370b9cacd2f6450f948d40834379863ce5f7fcb64fcd6d48fc3166c')
})

test('published, single-paper and new designs have different evidence flags', () => {
  const example = model.example
  for (const [input, expected, status] of [
    [example, 11.79227663313397, 'published'],
    [{ ...example, htl: 'NiO-c' }, 9.642094015929874, 'single-paper'],
    [{ ...example, htl: 'PEDOT:PSS' }, 8.667903597312165, 'unseen'],
    [
      { composition: 'MAPbI3', architecture: 'p-i-n', etl: 'PCBM-60', htl: 'PEDOT:PSS' },
      10.027543515728667,
      'published',
    ],
  ]) {
    const p = predictPCE(model, input)
    assert.equal(status, p.support)
    assert(Math.abs(p.pce - expected) < 1e-8)
    if (status === 'unseen') assert.deepEqual([p.observed, p.papers, p.records], [null, 0, 0])
  }
})
test('insufficient pair evidence, unknown and missing values disable extrapolation', () => {
  for (const change of [
    { htl: 'NiMgLiO' },
    { etl: 'unknown' },
    { architecture: '' },
    { composition: '__proto__' },
  ]) {
    const p = predictPCE(model, { ...model.example, ...change })
    assert.equal(p.support, 'unsupported')
    assert.equal(p.pce, null)
    assert.notEqual(p.reason, '')
  }
})
