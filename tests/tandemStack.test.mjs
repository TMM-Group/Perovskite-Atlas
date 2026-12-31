import { test } from 'node:test'
import assert from 'node:assert/strict'
import { projection, stackLayers } from '../src/tandemGeometry.ts'

const record = {
  tco: 'ITO',
  cell: 'SHJ',
  polarity: 'p-i-n',
  info: { 'Inter-layer': 'IZO', 'Rear electrode': 'Ag' },
}

test('tandem values follow the selected record in both views', () => {
  for (const open of [false, true]) {
    const parts = stackLayers(record, open)
    assert.deepEqual(
      parts.map((p) => p.value),
      ['ITO', 'p-i-n', 'IZO', 'SHJ', 'Ag'],
    )
    for (const [i, layer] of parts.entries()) {
      if (!i) continue
      const previous = parts[i - 1]
      assert.equal(layer.y - previous.y - previous.height, open ? 28 : 0)
    }
  }
})

test('explicitly absent contacts and interlayers differ from missing data', () => {
  for (const info of [{ 'Inter-layer': 'None' }, { interconnection: 'inter-layer free' }]) {
    const layers = stackLayers({ ...record, info, tco: 'None' }, false)
    assert.equal(layers[0].height, 0)
    assert.equal(layers[2].height, 0)
    assert.equal(layers[1].height + layers[1].y, layers[3].y)
    assert.equal(layers[2].value, 'No interlayer')
    assert.equal(layers[4].value, 'Not reported')
  }
  for (const value of ['Not clear', undefined]) {
    const layer = stackLayers({ ...record, info: { 'Inter-layer': value } }, true)[2]
    assert.equal(layer.unknown, true)
    assert.equal(layer.value, value ?? 'Not reported')
  }
})

test('the entire projected stack stays inside the diagram throughout a full turn', () => {
  for (const small of [false, true]) {
    for (let angle = 0; angle <= 360; angle++) {
      const { corners, right, labels, visible } = projection(angle, small)
      assert.equal(visible.length, angle % 90 ? 2 : 1)
      for (const p of corners) {
        assert.ok(p.x > 0 && p.x <= right.x && right.x < labels - 20)
        assert.ok(Math.abs(p.y) < 50)
      }
      for (const side of visible) assert.ok(side.p.x > side.q.x)
    }
  }
})
