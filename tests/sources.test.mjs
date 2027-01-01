import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { parquetReadObjects } from 'hyparquet'
import {
  sourceGroups,
  matchingSources,
  distinctReferences,
  bibliography,
} from '../src/sourceCatalog.ts'
import index from '../src/sourceIndex.json' with { type: 'json' }
import pkg from '../package.json' with { type: 'json' }

const read = (name) => readFile(new URL('../public/' + name, import.meta.url))
const bytes = await read('data/atlas-v1.parquet')
const rows = await parquetReadObjects({
  file: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
})
const groups = sourceGroups(rows)
const refs = distinctReferences(groups)
test('Source totals count datasets and papers only once across collections', () => {
  assert.equal(groups.length, 12)
  assert.equal(refs.length, 7586)
  assert.equal(new Set(refs.map((r) => r.doi.toLowerCase())).size, refs.length)
  const ids = new Set(refs.map((r) => r.doi.toLowerCase()))
  assert.ok(rows.every((r) => !r.doi || ids.has(r.doi.toLowerCase())))
  const sourceIds = new Set(groups.flatMap((g) => g.references.map((r) => r.doi.toLowerCase())))
  assert.equal(sourceIds.size, 22)
  assert.equal(groups.find((g) => g.download === 'pvdata').license[0], 'Research use only')
  assert.equal(groups.find((g) => g.name.includes('Apollo')).license[0], 'CC BY-NC 4.0')
})
test('Source index preserves both original files with a shared DOI and every lifetime study', async () => {
  const papers = JSON.parse(gunzipSync(await read('expanded/life-t80.json.gz')))
  assert.equal(index.t80.length, 127)
  for (const p of index.t80) {
    const records = papers.filter((row) => row.doi.toLowerCase() === p.doi)
    assert.equal(p.n, records.length)
    assert.equal(p.id, records[0].id)
  }
  const eqe = JSON.parse(await read('expanded/eqe-notice.json'))
  assert.deepEqual(
    index.eqe.flatMap((r) => r.files.map((f) => f.url)).sort(),
    eqe.sources.map((s) => s.download).sort(),
  )
  assert.equal(index.eqe.length, 5)
  assert.equal(index.solar.length, 11)
})
test('Author, DOI, source and subscript searches follow the matching records', () => {
  const lookup = (q) => matchingSources(groups, q)
  const [match] = lookup('https://doi.org/10.1021/jp5126624')
  assert.equal(match.items.length, 1)
  assert.equal(match.items[0].href, '#explorer/doi/10.1021%2Fjp5126624')
  assert.ok(lookup('MAPbI₃').length > 0)
  assert.equal(lookup('MAPbI₃')[0].items.length, lookup('MAPbI3')[0].items.length)
  assert.equal(lookup('Armadorou zenodo')[0].items[0].files.length, 2)
  assert.equal(lookup('10.5442/nd000012')[0].items.length, 1)
  assert.equal(lookup('UNIST_passivation')[0].name, 'SolarChemDX')
  assert.equal(lookup('NotADataSource').length, 0)
})
test('BibTeX contains each DOI once plus software and the contributor archive', () => {
  const bib = bibliography(refs, pkg.version, 'https://tmm-group.github.io/Perovskite-Atlas/')
  const keys = Array.from(bib.matchAll(/^@misc\{([^,]+),/gm), (m) => m[1])
  assert.equal(new Set(keys).size, refs.length + 2)
  assert.ok(bib.includes('version = {' + pkg.version + '}'))
  assert.equal((bib.match(/^  doi = /gm) || []).length, refs.length)
  assert.ok(bib.includes('SolarChemDX'))
  assert.equal((bib.match(/\{/g) || []).length, (bib.match(/\}/g) || []).length)
})
