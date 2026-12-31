import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const load = (file) => JSON.parse(readFileSync(new URL('../public/' + file, import.meta.url), 'utf8'))
const rows = load('expanded/eqe.json')
const manifest = load('expanded/eqe-notice.json')
const byId = new Map(rows.map(r => [r.id, r]))
const points = (r) => JSON.stringify([r.x, r.y])

test('Each EQE source has a license, an immutable file reference and matching column selections', () => {
  assert.equal(manifest.count, rows.length)
  assert.equal(manifest.sources.length, 6)
  assert.equal(new Set(rows.map(r => r.doi)).size, 5)
  assert.equal(manifest.points, 1967)
  assert.equal(manifest.points, rows.reduce((total,r) => total + r.x.length, 0))
  assert.equal(byId.size, rows.length)
  assert.deepEqual(manifest.sources.flatMap(source => source.curves).sort(), [...byId.keys()].sort())
  for (const source of manifest.sources) {
    assert.match(source.sha256, /^[a-f0-9]{64}$/)
    assert.ok(source.bytes > 0 && source.authors.length)
    assert.equal(new URL(source.download).protocol, 'https:')
    assert.equal(source.points, source.curves.reduce((n,id) => n + byId.get(id).x.length, 0))
    for (const id of source.curves) {
      const r = byId.get(id)
      assert.equal(r.kind, 'eqe')
      for (const key of ['group','doi','title','license','licenseUrl','sha256']) assert.equal(r[key], source[key])
      assert.equal(r.authors, source.authors.join('; '))
      assert.equal(r.url, 'https://doi.org/' + source.doi)
      assert.ok(r.credit.includes(r.url) && r.credit.includes(source.licenseUrl))
      assert.ok(r.source.startsWith(source.filename) && r.notes && r.label)
      assert.match(r.source, /[A-Z]+\d+:[A-Z]+\d+, [A-Z]+\d+:[A-Z]+\d+$/)
    }
  }
})

test('Numerical EQE arrays have paired wavelengths and retain the source order', () => {
  const previous = load('curves/cambridge.json').curves.filter(r => r.kind === 'eqe')
  const seen = new Set(previous.map(points))
  for (const r of rows) {
    assert.equal(r.xUnit, 'nm')
    assert.equal(r.yUnit, '%')
    assert.equal(r.x.length, r.y.length)
    assert.ok(r.x.length > 1 && r.y.every(Number.isFinite))
    assert.ok(r.x.every((v,i) => Number.isFinite(v) && v > (i ? r.x[i - 1] : 0)))
    assert.ok(!seen.has(points(r)), 'Repeated trace ' + r.id)
    seen.add(points(r))
  }
})

test('Published EQE endpoints, negative readings and IPCE outliers survive conversion', () => {
  // Source column references are independent of display order.
  const expected = [
    ['azpi-best', 56, 300, 850, 0.99445, -0.03744],
    ['carbon-100-2', 31, 300, 600, 15.32, -0.08729],
    ['carbon-200-2', 31, 300, 600, 13.319, -0.21481],
    ['carbon-300-2', 31, 300, 600, 14.21, -0.08337],
    ['carbon-400-1', 31, 300, 600, 10.501, -0.07141],
    ['semi-ab', 1101, 300, 850, 11.811, 0],
    ['shin-ab', 61, 300, 900, 1.73421841257051, 0.00386272360999194],
    ['shin-ef', 121, 280, 880, 1.80188679245283, 0.00943396226415094],
    ['fig4-control', 63, 280, 900, 0, 0.01096],
    ['fig4-pda', 63, 280, 900, 0, 0.02891],
    ['fig4-ni', 63, 280, 900, 0, 0.03144],
    ['fig4-ndi', 63, 280, 900, 0, 0.026],
    ['s30-control', 63, 280, 900, 0, 0.01162],
    ['s30-pda', 63, 280, 900, 0, -1.124],
    ['s30-ni', 63, 280, 900, 0, 0.01355],
    ['s30-ndi', 63, 280, 900, 0, -0.1222],
  ]
  assert.equal(expected.length, rows.length)
  for (const [id, ...values] of expected) {
    const {x,y} = byId.get('eqe-' + id)
    assert.deepEqual([x.length, x[0], x.at(-1), y[0], y.at(-1)], values, id)
  }
  for (const [id, low] of [['eqe-s30-pda', -364.3], ['eqe-s30-ndi', -9.519]]) {
    assert.equal(Math.min(...byId.get(id).y), low)
    assert.ok(byId.get(id).warning.includes(String(-low)))
  }
})
