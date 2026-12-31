import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { before, test } from 'node:test'
import {
  DATA,
  filterRows,
  loadData,
  median,
  modelDevices,
  norm,
  publications,
  reset,
  serialize,
  sortRows,
} from '../src/data.ts'

const asset = (path) => readFile(new URL('../public/' + path.split('?')[0], import.meta.url))
const bytes = await asset(DATA)
const manifest = JSON.parse(await asset('data/manifest.json'))
let rows
const find = (changes) => filterRows(rows, { ...reset, ...changes })

// Exercise the same loader and checksum path as the browser, fully offline.
async function readSnapshot(t, file = bytes, meta = manifest) {
  const fetch = t.mock.method(globalThis, 'fetch', async (path) => {
    if (path === DATA) return new Response(file)
    assert.equal(path, './data/manifest.json?v=1.1')
    return Response.json(meta)
  })
  try {
    return await loadData()
  } finally {
    fetch.mock.restore()
  }
}
before(async (t) => {
  rows = await readSnapshot(t)
})

test('snapshot rejects truncated, tampered and incorrectly counted data', async (t) => {
  await assert.rejects(readSnapshot(t, bytes.subarray(1)), /Incomplete download/)
  const altered = Buffer.from(bytes)
  altered[100] ^= 1
  await assert.rejects(readSnapshot(t, altered), /checksum mismatch/)
  await assert.rejects(readSnapshot(t, bytes, { ...manifest, records: 0 }), /count mismatch/)
})

test('Parquet schema, source counts and distinct DOIs agree with the manifest', () => {
  assert.deepEqual(Object.keys(rows[0]), manifest.columns)
  assert.equal(rows.length, manifest.records)
  assert.equal(new Set(rows.map((d) => d.id)).size, rows.length)
  assert.equal(publications(rows), manifest.publications)
  assert.equal(publications([{ doi: null }, rows[0], rows[0]]), 1)
  const groups = Object.groupBy(rows, (d) => d.dataset)
  assert.deepEqual(
    Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, v.length])),
    manifest.datasets,
  )
  assert.equal(groups['PDP v1.0.1'].length, 42443)
  assert.ok(rows.every((d) => !d.doi || (d.doi === norm(d.doi) && /^10\.\d{4,9}\/\S+$/.test(d.doi))))
  assert.ok(rows.every((d) => d.ff == null || (d.ff >= 0 && d.ff <= 100)))
  const linked = rows.filter((d) => d.linked)
  assert.equal(linked.length, manifest.perla_audit.linked)
  assert.equal(new Set(linked.map((d) => d.linked.split(' ')[0])).size, linked.length)
})

test('ID lookup distinguishes prefixes and resolves linked PERLA records', () => {
  assert.equal(find({ q: ' pdp-1 ' }).length, 1)
  assert.equal(find({ q: 'PDP-1' })[0].id, 'PDP-1')
  const paired = rows.find((d) => d.linked)
  const hits = find({ q: paired.linked.split(' ')[0].toLowerCase() })
  assert.equal(hits.length, 1)
  assert.equal(hits[0], paired)
})

test('DOI URLs identify all devices from one paper, excluding longer DOIs', () => {
  const doi = '10.1038/nenergy.2015.1'
  const url = ' HTTPS://DX.DOI.ORG/' + doi.toUpperCase() + ' '
  assert.equal(norm(url), doi)
  const hits = find({ q: url })
  assert.ok(hits.length > 0)
  assert.equal(hits.length, rows.filter((d) => d.doi === doi).length)
  assert.ok(hits.every((d) => d.doi === doi))
  assert.equal(find({ q: doi }).length, hits.length)
})

test('Unicode formula, stack and author terms combine with exact material, source and architecture', () => {
  const hits = find({
    q: ' CsSnI₃  TIO₂ sabba ',
    material: { key: 'htl', value: 'Spiro-MeOTAD' },
    arches: ['n-i-p'],
    sources: ['PDP'],
    year: [2015, 2015],
    lead_free: true,
  })
  assert.ok(hits.some((d) => d.id === 'PDP-1'))
  assert.ok(
    hits.every(
      (d) =>
        d.htl === 'Spiro-MeOTAD' &&
        d.source === 'PDP' &&
        d.architecture === 'n-i-p' &&
        d.lead_free &&
        d.year === 2015 &&
        /sabba/i.test(d.author) &&
        /cssni3/i.test(d.composition),
    ),
  )
  assert.equal(find({ q: 'CsSnI₃ UnmatchedToken' }).length, 0)
})

test('reset retains missing metrics, inclusive ranges retain zeros but exclude nulls', () => {
  assert.equal(find({}).length, rows.length)
  const zero = find({ pce: [0, 0], gap: [1.27, 1.27] })
  assert.ok(zero.some((d) => d.id === 'PDP-1' && d.ff === 57))
  assert.ok(zero.every((d) => d.pce === 0 && d.gap === 1.27))
  const sun = find({ oneSun: true, t80: true })
  assert.ok(sun.length > 0)
  assert.ok(sun.every((d) => d.intensity === 100 && d.spectra === 'AM 1.5' && d.t80 != null))
  assert.equal(
    find({ t80: true }).length,
    rows.filter((d) => d.stability === true && d.t80 != null).length,
  )
})

test('numeric ordering keeps nulls last without changing the input', () => {
  const values = [0, null, 12, 2].map((pce) => ({ pce }))
  assert.deepEqual(
    sortRows(values, 'pce', true).map((d) => d.pce),
    [0, 2, 12, null],
  )
  assert.deepEqual(
    sortRows(values, 'pce', false).map((d) => d.pce),
    [12, 2, 0, null],
  )
  assert.deepEqual(
    values.map((d) => d.pce),
    [0, null, 12, 2],
  )
  assert.equal(median([4, 10, 0, 2]), 3)
  assert.equal(median([]), null)
})

test('JSON round-trips nulls and zero, CSV labels units, quotes text and protects formulas', () => {
  assert.deepEqual(JSON.parse(serialize([], 'json')), [])
  const selection = [rows[0], rows.find((d) => d.pce == null)]
  assert.deepEqual(JSON.parse(serialize(selection, 'json')), selection)
  const csv = serialize([{ pce: 0, voc: null, ff: 57, journal: 'A, "B"', sample: ' =2+3' }], 'csv')
  assert.equal(csv, '\ufeffpce_pct,voc_V,ff_pct,journal,sample\r\n0,,57,"A, ""B""","\' =2+3"')
})

test('PDP and PERLA source filters retain original matches and separate unknown architectures', () => {
  assert.equal(find({ sources: ['PDP'] }).length, 43119)
  assert.equal(find({ sources: ['PERLA'] }).length, 196)
  assert.equal(find({ arches: ['Other'] }).length, 51)
  assert.equal(find({ arches: ['Unspecified'] }).length, 406)
  assert.ok(find({ arches: ['Unspecified'] }).every((d) => d.design == null))
  assert.ok(find({ arches: ['Other'] }).every((d) => d.design != null))
  assert.equal(find({ q: 'Back contacted', arches: ['Other'] }).length, 33)
  assert.equal(rows.filter((d) => d.linked && d.source === 'PDP').length, 60)
})
test('composition notes preserve missing ratios, source labels and nominal compositions', () => {
  assert.equal(rows.filter((d) => !d.composition).length, 47)
  assert.equal(
    rows.filter((d) => d.composition_note?.startsWith('Nominal ABX3 from solution')).length,
    31,
  )
  assert.ok(!rows.some((d) => d.composition?.includes('nan')))
  const byId = (id) => rows.find((d) => d.id === id)
  const example = byId('PDP-43258')
  assert.equal(example.composition, 'CsFAPbBrI')
  assert.equal(example.pce, 20.01)
  assert.match(example.composition_note, /omits stoichiometric ratios/)
  assert.equal(example.architecture, 'Unspecified')
  assert.match(byId('PDP-43485').composition_note, /total 1/)
  assert.equal(byId('PDP-42824').composition, 'MA0.5FA0.5Pb(Br0.5I0.5)3')
  assert.equal(byId('PDP-43364').composition, 'Cs0.2FA0.8PbBr0.9I2.1')
  for (const i of [4, 5, 6]) assert.equal(byId('PERLA-26-00' + i).composition, null)
  assert.match(byId('PERLA-26-007').composition_note, /Descriptive/)
})
test('measured lifetimes, exposure, QC flags and source conflicts are distinct', () => {
  const measured = rows.filter((d) => d.stability)
  const t80 = find({ t80: true })
  assert.equal(measured.length, 7425)
  assert.equal(measured.filter((d) => d.duration != null).length, 7390)
  assert.equal(measured.filter((d) => d.t95 != null).length, 223)
  assert.equal(t80.length, 1834)
  assert.equal(publications(t80), 963)
  assert.equal(t80.filter((d) => d.t80_note).length, 17)
  assert.equal(t80.filter((d) => d.light === 'Dark').length, 1277)
  assert.equal(t80.filter((d) => d.bias === 'MPPT' && !d.t80_note).length, 134)
  assert.equal(median(t80.map((d) => d.t80)), 149.5)
  const conflict = find({ q: 'PDP-42461' })[0]
  assert.equal(conflict.stability, false)
  assert.equal(conflict.t80, 600)
  assert.match(conflict.t80_note, /unmeasured/)
  assert.ok(!t80.includes(conflict))
  const csv = serialize([t80[0]], 'csv').split('\r\n')[0]
  assert.match(csv, /t80_h,duration_h,t95_h,ts80_h,te80_h/)
  assert.match(csv, /temperature_C,atmosphere,humidity_pct/)
})
test('Materials medians use the available observations of each metric', () => {
  const ma = rows.filter((d) => d.composition === 'MAPbI3')
  const values = ma.map((d) => d.pce).filter((v) => v != null)
  assert.equal(ma.length, 26744)
  assert.equal(values.length, 26265)
  assert.equal(median(values), 12.3)
})
test('separate PERLA checkpoint CSV has verified checksum and no device-level T80 assignment', async () => {
  const info = manifest.perla_stability
  const csv = await asset('data/' + info.file)
  assert.equal(Buffer.from(await crypto.subtle.digest('SHA-256', csv)).toString('hex'), info.sha256)
  const [head, ...data] = csv.toString('utf8').trim().split(/\r?\n/)
  assert.equal(data.length, 208)
  const fields = head.split(',')
  const values = data.map((row) => row.split(','))
  const t80 = values.filter((v) => v[fields.indexOf('t80_h')])
  assert.equal(t80.length, 9)
  assert.ok(t80.every((v) => v[fields.indexOf('link_status')] === 'explicit_family_link'))
  assert.equal(values.filter((v) => v[fields.indexOf('organic_cell_control')] === 'yes').length, 2)
  assert.equal(new Set(values.map((v) => v.slice(0, 2).join(' '))).size, 107)
})

test('PCE Explorer selection matches the measured points for every published model', async () => {
  const devices = modelDevices(rows, 'pce')
  assert.equal(devices.length, 34011)
  assert.equal(publications(devices), 6153)
  const measured = devices.map((d) => d.pce)
  const models = JSON.parse(await asset('curves/pce-index.json'))
  assert.equal(models.length, 5)
  for (const { validation } of models) {
    const { points, columns } = JSON.parse(await asset('curves/' + validation))
    assert.equal(columns[0], 'measuredPCE')
    assert.equal(points.length, measured.length)
    assert.ok(
      points.every(([value], i) => Math.abs(value - measured[i]) < 0.00005),
      validation,
    )
  }
})

test('screening selection matches the supporting devices of each published stack', async () => {
  const devices = modelDevices(rows, 'screening')
  const { designs } = JSON.parse(await asset('curves/design.json'))
  const key = (d) => JSON.stringify([d.composition, d.architecture, d.etl, d.htl])
  const groups = Map.groupBy(devices, key)
  assert.equal(devices.length, 21234)
  assert.equal(groups.size, designs.length)
  for (const stack of designs) {
    const group = groups.get(key(stack))
    assert.equal(group.length, stack.records)
    assert.equal(publications(group), stack.papers)
    assert.ok(stack.papers >= 2)
  }
})
