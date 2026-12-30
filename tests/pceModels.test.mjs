import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { runProcessModel, presetFor } from '../src/pceModels.ts'
import { predictPCE } from '../src/predict.ts'
const asset = (name) =>
  JSON.parse(readFileSync(new URL('../public/curves/' + name, import.meta.url), 'utf8'))
const index = asset('pce-index.json'),
  source = asset('design.json'),
  inputs = asset('pce-inputs.json'),
  ref = asset('design-parity.json')
test('PCE validation compares all five models on the same devices and held-out papers', () => {
  assert.equal(index.length, 5)
  assert.equal(index[0].id, 'blend')
  assert.deepEqual(
    index.map((c) => c.mae),
    index.map((c) => c.mae).sort((a, b) => a - b),
  )
  for (const c of index) {
    const validated = asset(c.validation)
    assert.equal(validated.dataSha256, source.dataSha256)
    let a = 0,
      e = 0,
      sum = 0,
      sq = 0
    const n = validated.points.length
    assert.equal(n, 34011)
    for (const [i, [v, p, f]] of validated.points.entries()) {
      assert.equal(ref.points[i][0], v)
      assert.equal(ref.points[i][2], f)
      sum += v
      sq += v * v
      a += Math.abs(v - p)
      e += (v - p) ** 2
    }
    assert(Math.abs(a / n - c.mae) < 0.00001)
    assert(Math.abs(Math.sqrt(e / n) - c.rmse) < 0.00001)
    assert(Math.abs(1 - e / (sq - sum ** 2 / n) - c.r2) < 0.00001)
  }
})
for (const choice of index.filter((c) => c.id !== 'base'))
  test(choice.name + ' reproduces native predictions across 665 design presets', () => {
    const fit = asset(choice.model)
    assert.equal(fit.dataSha256, inputs.dataSha256)
    assert.equal(fit.estimates.length, 665)
    for (const [i, device] of source.designs.entries()) {
      const preset = presetFor(inputs, i)
      assert.match(inputs.refs[i].id, /^PDP-/)
      assert.match(inputs.refs[i].doi, /^10\./)
      const score = runProcessModel(fit, inputs, device, preset)
      assert(
        Math.abs(score - fit.presetChecks[i]) < 0.00002,
        choice.id + ' preset ' + i + ' ' + score + ' vs ' + fit.presetChecks[i],
      )
      const live = predictPCE(source, device, score)
      if (score >= 0 && score <= 100) assert.equal(live.pce, score)
      else assert.equal(live.pce, null)
      assert.equal(live.records, device.records)
      assert(Number.isFinite(fit.estimates[i]))
    }
  })
test('PCE process inputs contain no performance measurements, year or paper identifiers', () => {
  const fields = inputs.fields.map((f) => f.key)
  assert.equal(fields.length, 14)
  for (const [key] of inputs.features)
    assert([...fields, 'etl', 'htl', 'composition', 'architecture'].includes(key))
  for (const field of fields)
    assert(!['pce', 'ff', 'jsc', 'voc', 'year', 'doi', 'stability', 't80'].includes(field))
  assert(Object.values(presetFor(inputs, -1)).every((x) => x === ''))
  const fit = asset(index[0].model)
  const a = runProcessModel(fit, inputs, source.example, { gap: '1.6' })
  assert.notEqual(a, runProcessModel(fit, inputs, source.example, { gap: '2.2' }))
  const bad = { ...source.example, composition: 'missing example' }
  assert.equal(predictPCE(source, bad, a).pce, null)
})
