import { parquetReadObjects } from 'hyparquet'

type S = string | null
type N = number | null
type B = boolean | null
export type Device = {
  id: string
  source: 'PDP' | 'PERLA'
  dataset: string
  source_id: string
  sample: S
  composition: S
  composition_raw: S
  composition_note: S
  short: S
  architecture: string
  design: S
  pce: N
  voc: N
  jsc: N
  ff: N
  gap: N
  gap_basis: S
  etl: S
  htl: S
  stack: S
  additives: S
  year: N
  doi: S
  author: S
  journal: S
  area: N
  flexible: B
  semitransparent: B
  lead_free: B
  module: B
  spectra: S
  intensity: N
  certified: B
  scan: S
  stability: B
  t80: N
  t80_note: S
  duration: N
  t95: N
  ts80: N
  te80: N
  protocol: S
  light: S
  bias: S
  temperature: S
  atmosphere: S
  humidity: N
  linked: S
  license: string
}
export const GIT = 'https://github.com/TMM-Group/Perovskite-Atlas'
export const PERLA =
  'https://github.com/lamalab-org/perla-extract/tree/f4302f916cd66ea8bfdba3427bcab340ff4696f6/data/study_extraction/ground_truth/v2'
export const DATA = './data/atlas-v1.parquet?v=1.1'
export const MANIFEST = './data/manifest.json?v=1.1'
export const architectures = ['n-i-p', 'p-i-n', 'Other', 'Unspecified']
export const sourceNames = { PDP: 'Perovskite Database Project', PERLA: 'PERLA Extract v2' }
export const reportedT80 = (d: Device) => d.stability === true && d.t80 != null
export const fmt = (n: number) => n.toLocaleString('en-US')
export const publications = (rows: Device[]) => new Set(rows.map((d) => d.doi).filter(Boolean)).size
// Mirror scripts/build_design.py cohort(). The PDP source flag alone also includes other releases.
function pceDevice(d: Device) {
  return (
    d.dataset === 'PDP v1.0.1' &&
    d.module === false &&
    d.flexible === false &&
    d.semitransparent === false &&
    d.spectra === 'AM 1.5' &&
    d.intensity === 100 &&
    ['n-i-p', 'p-i-n'].includes(d.architecture) &&
    d.composition_note == null &&
    d.pce != null &&
    d.pce >= 0 &&
    d.pce <= 100 &&
    [d.composition, d.etl, d.htl].every(
      (v) => v != null && !['', 'none', 'unknown', 'unspecified'].includes(v.trim().toLowerCase()),
    ) &&
    /^10\.\d{4,9}\/\S+$/.test(d.doi?.trim() ?? '')
  )
}

export function modelDevices(all: Device[], scope: 'pce' | 'screening') {
  const records = all.filter(pceDevice)
  if (scope === 'pce') return records
  // The screening catalogue contains only stacks reported by at least two distinct papers.
  const firstPaper = new Map<string, string>()
  const supported = new Set<string>()
  const key = (d: Device) => [d.composition, d.architecture, d.etl, d.htl].join('\t')
  for (const d of records) {
    const stack = key(d)
    const doi = d.doi!.trim().toLowerCase()
    if (!firstPaper.has(stack)) firstPaper.set(stack, doi)
    else if (firstPaper.get(stack) !== doi) supported.add(stack)
  }
  return records.filter((d) => supported.has(key(d)))
}

export function median(nums: number[]) {
  if (!nums.length) return null
  const a = nums.slice().sort((x, y) => x - y)
  return (a[Math.floor((a.length - 1) / 2)] + a[Math.floor(a.length / 2)]) / 2
}
export const norm = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/https?:\/\/(dx\.)?doi\.org\//g, '')
    .trim()
const searchIndex = new WeakMap<Device, string>()
export async function loadData() {
  const [file, meta] = await Promise.all([fetch(DATA), fetch(MANIFEST)])
  if (!file.ok || !meta.ok) throw Error('Snapshot unavailable')
  const data = await file.arrayBuffer(),
    m = await meta.json()
  if (data.byteLength !== m.bytes) throw Error('Incomplete download')
  if (globalThis.crypto?.subtle) {
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data)))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
    if (hash !== m.sha256) throw Error('Snapshot checksum mismatch')
  }
  const rows = (await parquetReadObjects({ file: data })) as Device[]
  if (rows.length !== m.records) throw Error('Record count mismatch')
  return rows
}
export type MaterialKey = 'composition' | 'etl' | 'htl' | 'additives'
export type Query = {
  q: string
  sources: string[]
  arches: string[]
  pce: [number, number]
  year: [number, number]
  gap: [number, number]
  oneSun: boolean
  certified: boolean
  flexible: boolean
  semitransparent: boolean
  lead_free: boolean
  t80: boolean
  material?: { key: MaterialKey; value: string }
}
export const reset: Query = {
  q: '',
  sources: [],
  arches: [],
  pce: [0, 37],
  year: [2009, 2025],
  gap: [1, 3.3],
  oneSun: false,
  certified: false,
  flexible: false,
  semitransparent: false,
  lead_free: false,
  t80: false,
}
export function filterRows(all: Device[], f: Query) {
  const terms = norm(f.q).split(/\s+/).filter(Boolean)
  const exact = terms.length === 1 ? terms[0] : ''
  const id = /^(pdp-[0-9]+|perla-[0-9]{2}-[0-9]{3})$/.test(exact)
  const doi =
    exact.startsWith('10.') &&
    exact.includes('/') &&
    (/doi\.org\//i.test(f.q) || all.some((r) => r.doi === exact))
  const inside = (v: N, k: 'pce' | 'gap' | 'year') =>
    (f[k][0] === reset[k][0] && f[k][1] === reset[k][1]) || (v != null && v >= f[k][0] && v <= f[k][1])
  return all.filter((d) => {
    if (
      (f.sources.length && !f.sources.includes(d.source)) ||
      (f.arches.length && !f.arches.includes(d.architecture))
    )
      return false
    if (!inside(d.pce, 'pce') || !inside(d.year, 'year') || !inside(d.gap, 'gap')) return false
    if (
      (f.oneSun && (d.spectra !== 'AM 1.5' || d.intensity !== 100)) ||
      (f.t80 && !reportedT80(d)) ||
      (f.flexible && !d.flexible) ||
      (f.certified && !d.certified) ||
      (f.semitransparent && !d.semitransparent) ||
      (f.lead_free && !d.lead_free)
    )
      return false
    if (f.material && d[f.material.key] !== f.material.value) return false
    if (id) return d.id.toLowerCase() === exact || d.linked?.split(' ')[0]?.toLowerCase() === exact
    if (doi) return d.doi === exact
    if (terms.length) {
      let text = searchIndex.get(d)
      if (!text) {
        text = norm(
          [
            d.id,
            d.doi,
            d.composition,
            d.short,
            d.design,
            d.protocol,
            d.atmosphere,
            d.bias,
            d.light,
            d.author,
            d.journal,
            d.etl,
            d.htl,
            d.stack,
            d.additives,
            d.source_id,
            d.linked,
            d.sample,
          ].join(' '),
        )
        searchIndex.set(d, text)
      }
      return terms.every((term) => text!.includes(term))
    }
    return true
  })
}
export function sortRows(rows: Device[], key: keyof Device, asc: boolean) {
  return rows.slice().sort((a, b) => {
    const x = a[key],
      y = b[key]
    if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1
    if (x === y)
      return key === 'year'
        ? Number(!!b.composition) - Number(!!a.composition) || (b.pce ?? -1) - (a.pce ?? -1)
        : 0
    return (x < y ? -1 : 1) * (asc ? 1 : -1)
  })
}
const headers: Partial<Record<keyof Device, string>> = {
  pce: 'pce_pct',
  voc: 'voc_V',
  jsc: 'jsc_mA_cm2',
  ff: 'ff_pct',
  gap: 'gap_eV',
  area: 'area_cm2',
  intensity: 'intensity_mW_cm2',
  t80: 't80_h',
  t95: 't95_h',
  ts80: 'ts80_h',
  te80: 'te80_h',
  duration: 'duration_h',
  temperature: 'temperature_C',
  humidity: 'humidity_pct',
}
function csv(v: unknown) {
  if (v == null) return ''
  if (typeof v !== 'string') return String(v)
  const protectedValue = /^[\s]*[=+@-]/.test(v) ? "'" + v : v
  return '"' + protectedValue.replace(/"/g, '""') + '"'
}
export function serialize(rows: Device[], type: 'csv' | 'json') {
  if (!rows.length) return type === 'json' ? '[]' : ''
  if (type === 'json') return JSON.stringify(rows)
  const keys = Object.keys(rows[0]) as (keyof Device)[]
  return (
    '\ufeff' +
    keys.map((k) => headers[k] || k).join(',') +
    '\r\n' +
    rows.map((d) => keys.map((k) => csv(d[k])).join(',')).join('\r\n')
  )
}
export function save(rows: Device[], type: 'csv' | 'json') {
  if (!rows.length) return
  const url = URL.createObjectURL(
    new Blob([serialize(rows, type)], {
      type: type === 'csv' ? 'text/csv;charset=utf-8' : 'application/json',
    }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download = 'Perovskite-Atlas-' + rows.length + '.' + type
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
