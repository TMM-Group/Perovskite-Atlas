import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { test } from 'node:test'
import { agePath, elapsed, crossing, retention, metrics, csvText, camCredit } from '../src/curves.ts'
function asset(path) {
  const raw = readFileSync(new URL('../public/' + path, import.meta.url))
  return JSON.parse(path.endsWith('.gz') ? gunzipSync(raw) : raw)
}
const cam = asset('curves/cambridge.json')
const index = asset('curves/age/index.json')
const forecast = asset('curves/forecast.json')
test('Cambridge attribution and source worksheet series are preserved', () => {
  assert.equal(cam.authors.length, 12)
  assert.equal(cam.license, 'CC BY-NC 4.0')
  assert.equal(cam.licenseUrl, 'https://creativecommons.org/licenses/by-nc/4.0/')
  assert(camCredit.includes(cam.doi))
  assert.equal(cam.curves.filter((c) => c.kind === 'jv').length, 3)
  assert.equal(cam.curves.filter((c) => c.kind === 'eqe').length, 9)
  assert.equal(cam.curves.filter((c) => c.group === 'Unspecified').length, 6)
  assert.equal(new Set(cam.curves.map((c) => c.id)).size, 12)
  for (const { x, y, kind } of cam.curves) {
    assert.equal(x.length, kind === 'jv' ? 29 : 71)
    assert.equal(x.length, y.length)
    assert(y.every(Number.isFinite))
    assert(x.every((v, i) => !i || v > x[i - 1]))
  }
  const eqe = cam.curves.find((c) => c.id === 'cam-eqe-b')
  const peak = Math.max(...eqe.y)
  assert.equal(peak.toFixed(2), '83.41')
  assert.equal(eqe.x[eqe.y.indexOf(peak)], 390)
  assert(cam.curves.find((c) => c.id === 'cam-eqe-r').y.some((y) => y < 0))
})
test('J–V intercepts are bracketed and power is computed only from sampled points', () => {
  const { x, y } = cam.curves[0]
  const v = metrics(x, y)
  assert.equal(v.voc.toFixed(3), '1.118')
  assert.equal(v.jsc.toFixed(2), '22.06')
  assert.equal(v.vm, 0.9)
  assert.equal(v.ff.toFixed(2), '73.26')
  assert.equal(v.pce.toFixed(2), '18.07')
  assert.equal(v.max, -x[v.i] * y[v.i])
  assert.equal(metrics([0, 0.5, 1], [-15, -12, -1]), null)
  assert.equal(metrics([0.1, 0.5, 1], [-15, -12, 1]), null)
  assert.equal(metrics(x, y, 50).pce, v.pce * 2)
})
test('first crossing, recovery, non-crossing and invalid references stay distinct', () => {
  assert.equal(crossing([10, 8, 9], 80), 1)
  assert.equal(crossing([10, 8.1, 9], 80), -1)
  assert.equal(crossing([], 80), null)
  assert.equal(retention([0, 3]), null)
  assert.equal(elapsed(899), 149 + 50 / 60)
  assert.equal(index.rows[402].m80, 3510)
  assert.equal(index.rows[402].m95, 1320)
})
test('45 MPPT blocks match the independent author index and the Atlas retention benchmark', () => {
  assert.equal(index.count, 2245)
  assert.equal(index.samples, 900)
  assert.equal(index.chunkSize, 50)
  assert.equal(index.license, 'https://creativecommons.org/licenses/by/4.0/')
  const near = (v, w, eps = 1e-6) => assert(Math.abs(v - w) < eps, v + ' vs ' + w)
  let n = 0,
    eligible = 0,
    below = 0,
    recovered = 0,
    absolute = 0,
    persistence = 0
  for (let b = 0; b < 45; b++) {
    const block = asset(agePath(b))
    assert.equal(block.length, b === 44 ? 45 : 50)
    for (const y of block) {
      const row = index.rows[n]
      assert.equal(row.id, n)
      assert.equal(y.length, 900)
      assert(y.every(Number.isFinite))
      near(row.first, y[0])
      near(row.end, y[899])
      near(
        row.peak,
        y
          .slice()
          .sort((a, b) => b - a)
          .slice(0, 3)
          .reduce((a, b) => a + b) / 3,
      )
      near(row.retained, (100 * y[899]) / y[0])
      for (const level of [80, 95]) {
        const i = crossing(y, level)
        assert.equal(row['m' + level], i < 0 ? null : i * 10)
      }
      if (row.m80 !== null) {
        below++
        if (row.retained > 80) recovered++
      }
      const ref = y.slice(0, 6).reduce((a, b) => a + b) / 6
      const r = forecast.rows[n++]
      if (ref < 1) {
        assert.equal(r, null)
        continue
      }
      eligible++
      near(r[1], (y[899] * 100) / ref, 0.001)
      near(r[2], (y[143] * 100) / ref, 0.001)
      near(r[3], ref, 0.001)
      absolute += Math.abs(r[1] - r[0])
      persistence += Math.abs(r[1] - r[2])
    }
  }
  assert.deepEqual([n, eligible, below, recovered], [2245, 2209, 1303, 166])
  near(absolute / eligible, forecast.mae, 0.001)
  near(persistence / eligible, forecast.naiveMae, 0.001)
})
test('PERLA examples use reported days with explicit device IDs', () => {
  const rows = asset('curves/perla.json')
  assert.equal(rows.length, 2)
  for (const row of rows) {
    assert(row.device)
    assert.equal(row.doi, '10.1021/acsaem.9b01928')
    for (const key of ['pce', 'voc', 'jsc', 'ff', 'day']) assert.equal(row[key].length, 30)
    assert(row.day.every((v, i) => v === i + 1))
  }
  assert.equal(crossing(rows[0].pce, 80), 14)
  assert.equal(crossing(rows[1].pce, 80), -1)
})
test('design estimates come from the pinned device snapshot and have two or more papers', () => {
  const d = asset('curves/design.json')
  assert.equal(d.dataSha256, asset('data/manifest.json').sha256)
  assert.equal(d.designs.length, 665)
  assert(d.designs.every((r) => r.records >= r.papers && r.papers >= 2 && Number.isFinite(r.estimate)))
  assert.equal(d.records, 34011)
  assert.equal(d.papers, 6153)
  assert(d.mae < d.baselineMae)
})
test('curve CSV preserves signs and escapes source credit', () => {
  const s = csvText(['v', 'note'], [[-1.25, 'a "quoted", cell']])
  assert.equal(s, '"v","note"\r\n-1.25,"a ""quoted"", cell"\r\n')
})
