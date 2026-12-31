import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { parsePV, csvRows, cellSafe, evidence, boundLabel, cleanUrl } from '../src/expanded.ts'
const bin = (p) => readFileSync(new URL('../public/expanded/' + p, import.meta.url))
const cache = new Map()
function read(p) {
  if (!cache.has(p)) cache.clear()
  if (!cache.has(p)) cache.set(p, JSON.parse(p.endsWith('.gz') ? gunzipSync(bin(p)) : bin(p)))
  return cache.get(p)
}
const manifest = read('manifest.json')
test('collection manifest matches compressed files and site totals', () => {
  assert.deepEqual(
    manifest.counts,
    JSON.parse(readFileSync(new URL('../src/collectionCounts.json', import.meta.url))),
  )
  for (const f of manifest.dataFiles) {
    const bytes = bin(f.path)
    assert.equal(bytes.length, f.bytes)
    assert.equal(createHash('sha256').update(bytes).digest('hex'), f.sha256)
  }
})
const index = (key) => {
  const rows = read(key + '.json.gz')
  assert.equal(rows.length, new Set(rows.map((r) => r.id)).size)
  return rows
}
function verifyPoints(p) {
  assert(p.length >= 2)
  assert(p.every((z) => z.length === 2 && z.every(Number.isFinite)))
  return p.length
}
test('SolarChemDX links public summaries to measured scan sets only', () => {
  const rows = index('solar').sort((a, b) => (a.chunk || '').localeCompare(b.chunk || ''))
  assert.equal(rows.length, 8195)
  assert.equal(new Set(rows.map((r) => r.group)).size, 11)
  let n = 0,
    points = 0,
    devices = 0
  for (const r of rows) {
    if (!r.count) {
      assert(!r.chunk)
      continue
    }
    devices++
    const scans = read(r.chunk).find((v) => v.id === r.id).scans
    assert.equal(scans.length, r.count)
    n += r.count
    for (const scan of scans) points += verifyPoints(scan.points)
  }
  assert.deepEqual([devices, n, points], [358, 16608, 1820374])
})
test('HZB and TESTARE keep source groups, forward and reverse sweeps and paired monitoring', () => {
  for (const key of ['field', 'outdoor']) {
    let total = 0,
      points = 0,
      iv = 0,
      samples = 0
    for (const row of index(key)) {
      const traces = read(row.chunk)[row.id]
      assert.equal(traces.length, row.count)
      total += row.count
      iv += row.ivCount
      for (const t of traces) points += verifyPoints(t.points)
      if (key === 'field')
        assert.equal(traces.filter((t) => t.label.startsWith('J–V')).length, row.ivCount)
      else {
        assert.equal(traces[0].points.length, traces[1].points.length)
        assert.equal(traces[0].points.length, row.info['Logged scans'])
        samples += traces[0].points.length
      }
    }
    assert.deepEqual(
      [total, points, iv, samples],
      key === 'field' ? [10415, 1286476, 10215, 0] : [853, 349996, 754, 105147],
    )
  }
})
test('temperature-conditioned measurements and held-out estimates agree', () => {
  const rows = index('life-mppt')
  assert.equal(rows.length, 290)
  assert.equal(rows.filter((r) => r.version === 'v1').length, 146)
  for (const r of rows) assert.equal(verifyPoints(read(r.chunk)[r.id]), r.count)
  const result = read('life-model.json')
  assert.equal(result.predictions.length, rows.length)
  assert.equal(result.fit.examples.length, rows.length)
  const mae =
    result.predictions.reduce((a, r) => a + Math.abs(r.predicted - r.observed), 0) / rows.length
  assert(Math.abs(mae - result.model.mae) < 0.0001)
  assert(result.byTemperature.find((r) => r.temperature === 65).model.r2 < 0)
  for (const d of result.fit.domains) {
    assert.equal(
      result.fit.examples.filter((r) => [0, 4, 5, 6].every((i) => r.values[i] === d.ranges[i][0]))
        .length,
      d.n,
    )
  }
})
test('SUSTech outcome status preserves left, right, exact and interval information', () => {
  const rows = index('life-t80')
  assert.equal(rows.length, 438)
  assert.equal(new Set(rows.map((r) => r.doi)).size, 127)
  assert.deepEqual(evidence(rows, 1000), { above: 102, reached: 157, ambiguous: 179 })
  assert.deepEqual(
    ['left_censored', 'right_censored', 'exact_event', 'interval_event'].map(
      (s) => rows.filter((r) => r.status === s).length,
    ),
    [93, 241, 26, 78],
  )
  for (const r of rows) {
    assert(r.lower >= 0)
    assert(r.upper === null || r.upper >= r.lower)
    assert(!boundLabel(r).match(/null|undefined/))
  }
})
test('PVData parser validates the upstream schema, quotes and publication URL', () => {
  assert.deepEqual(csvRows('a,"b, ""c""",d\r\n"x\ny",z,\n'), [
    ['a', 'b, "c"', 'd'],
    ['x\ny', 'z', ''],
  ])
  const labels = Array(91).fill(''),
    r = Array(91).fill('')
  for (const [i, k, v] of [
    [0, 'Author', 'Group'],
    [1, 'Reference', 'https://example.org'],
    [4, 'Year', '2020'],
    [54, 'Perovskite polarity', 'p-i-n'],
    [78, 'n tandem', '22'],
    [83, 'Stability result', ''],
  ]) {
    labels[i] = k
    r[i] = v
  }
  assert.equal(parsePV([labels, r].join('\n'))[0].pce, 22)
  assert.throws(() => parsePV('missing,data'))
  assert.equal(cleanUrl('javascript:1'), '')
  assert.equal(cellSafe('=2+3'), "'=2+3")
  assert.equal(cellSafe(-1), -1)
})
test('outdoor baseline reports 288 temporally ordered, past-only forecasts', () => {
  const s = read('outdoor-model.json')
  assert.equal(s.n, 288)
  for (const m of s.modules)
    for (let k = 1; k < m.n; k++) {
      const a = m.history[k - 1],
        b = m.history[k]
      assert(b.week > a.week)
      if (Date.parse(b.week) - Date.parse(a.week) === 604800000) assert.equal(b.last, a.observed)
    }
})
test('paired J–V change handles descending sweeps and both current conventions', async () => {
  const { scanValues } = await import('../src/expanded.ts')
  const jv = [
    [-1, 4],
    [0, 3],
    [1, 2],
    [2, 0],
    [3, -1],
  ]
  const a = scanValues(jv),
    b = scanValues(jv.reverse().map(([x, y]) => [x, -y]))
  assert.deepEqual(a, b)
  assert.equal(a[0], 2)
  assert.equal(a[1], 3)
  assert.equal(a[3], 2)
  assert.equal(
    scanValues([
      [0, 1],
      [1, 1],
    ]),
    null,
  )
})
