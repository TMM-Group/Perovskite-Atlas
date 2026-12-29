import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { before, test } from 'node:test'
import {
  DATA,
  filterRows,
  loadData,
  median,
  norm,
  publications,
  reset,
  serialize,
  sortRows,
} from '../src/data.ts'

const asset = (path) => readFile(new URL('../public/' + path, import.meta.url))
const bytes = await asset(DATA)
const manifest = JSON.parse(await asset('data/manifest.json'))
let rows
const find = (changes) => filterRows(rows, { ...reset, ...changes })

// Exercise the same loader and checksum path as the browser, fully offline.
async function readSnapshot(t, file = bytes, meta = manifest) {
  const fetch = t.mock.method(globalThis, 'fetch', async (path) => {
    if (path === DATA) return new Response(file)
    assert.equal(path, './data/manifest.json')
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
    sources: ['Manual'],
    year: [2015, 2015],
    lead_free: true,
  })
  assert.ok(hits.some((d) => d.id === 'PDP-1'))
  assert.ok(
    hits.every(
      (d) =>
        d.htl === 'Spiro-MeOTAD' &&
        d.source === 'Manual' &&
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
  assert.equal(find({ t80: true }).length, rows.filter((d) => d.t80 != null).length)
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
