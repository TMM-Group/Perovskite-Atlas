import type { Tandem } from './expanded.ts'

// Symbolic thicknesses keep fine contacts legible. PVData does not provide
// physical thicknesses for all constituents of the two subcells.
export function stackLayers(r: Pick<Tandem, 'cell' | 'polarity' | 'tco' | 'info'>, open: boolean) {
  const join = String(r.info['Inter-layer'] || '')
  const withoutJoin = /^inter-layer free$/i.test(String(r.info.interconnection)) || /^none$/i.test(join)
  const withoutTCO = /^none$/i.test(r.tco)
  const rows = [
    {
      id: 'front',
      name: withoutTCO ? 'Front TCO' : 'Front contact',
      value: r.tco,
      height: withoutTCO ? 0 : 11,
    },
    { id: 'top', name: 'Perovskite', value: r.polarity, height: 32 },
    {
      id: 'join',
      name: withoutJoin ? 'Interface' : 'Interlayer',
      value: withoutJoin ? 'No interlayer' : join,
      height: withoutJoin ? 0 : 11,
    },
    { id: 'bottom', name: 'Silicon', value: r.cell, height: 43 },
    { id: 'rear', name: 'Rear electrode', value: String(r.info['Rear electrode'] || ''), height: 13 },
  ] as const
  const gap = open ? 28 : 0
  const height = rows.reduce((v, r) => v + r.height, 0) + gap * (rows.length - 1)
  let offset = 170 - height / 2
  return rows.map((layer, i) => {
    const y = offset
    offset += layer.height + gap
    const unknown = !layer.value || /^(not clear|unknown|not disclosed|n\/?a)$/i.test(layer.value)
    return { ...layer, value: layer.value || 'Not reported', unknown, y, labelY: 53 + i * 57 }
  })
}

// The view rotates around the normal to the layers. Orthographic projection
// preserves parallel faces and the relative alignment of the subcells.
export function projection(angle: number, small: boolean) {
  const a = (angle * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a)
  const k = small ? 0.63 : 1
  const cx = small ? 102 : 167
  const tilt = small ? 0.34 : 0.265
  const point = (u: number, v: number) => ({
    x: cx + k * (u * c - v * s),
    y: tilt * k * (u * s + v * c),
  })
  const corners = [point(-124, -78), point(124, -78), point(124, 78), point(-124, 78)]
  const visible = corners.flatMap((p, i) => {
    const q = corners[(i + 1) % 4]
    if (q.x >= p.x - 1e-6) return []
    return [{ p, q, shade: Math.min(0.4, Math.max(0.015, 0.18 - (q.y - p.y) / (0.56 * k * 250))) }]
  })
  const right = corners.reduce((p, q) => (p.x > q.x ? p : q))
  const topMatrix = [k * c, k * tilt * s, -k * s, k * tilt * c, cx, 0]
  return { cx, visible, topMatrix, corners, right, width: small ? 399 : 560, labels: small ? 236 : 370 }
}
