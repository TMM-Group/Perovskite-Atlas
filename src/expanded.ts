// Keep source identifiers and measurement units intact across all collection views.
export type Info = Record<string, string | number>
export type Point = [number, number]
export type Series = { label: string; x: string; y: string; points: Point[]; gap?: number }
export type Field = {
  id: string
  source: string
  label: string
  info: Info
  chunk: string
  count: number
  ivCount: number
}
export type Solar = {
  id: string
  group?: string
  pce?: number
  voc?: number
  jsc?: number
  ff?: number
  info: Info
  count: number
  chunk?: string
}
export type Age = {
  id: string
  version: string
  temperature: number
  layer: string
  gap: number
  duration: number
  count: number
  chunk: string
  info: Info
}
export type Endpoint = {
  id: string
  cohort: string
  doi: string
  lower: number
  upper: number | null
  status: 'exact_event' | 'interval_event' | 'left_censored' | 'right_censored'
  t80: number | null
  censored: boolean | null
  info: Info
}
export const pvUrl = 'https://johnosullivan887.github.io/pvdata/data/tandem.csv'
export const pvPaper = 'https://doi.org/10.1038/s42254-026-00938-5'
export const zenodo = (id: number) => 'https://doi.org/10.5281/zenodo.' + id
export const solarHome = 'https://solar.chemdx.org/'
export const cleanUrl = (s: string) => (/^https?:\/\//i.test(s) ? s : '')
export const paperLink = (s: string) =>
  cleanUrl(s) || (/^10\.\d{4,9}\//.test(s) ? 'https://doi.org/' + s : '')
export function csvRows(raw: string) {
  const rows: string[][] = []
  let row: string[] = [],
    field = '',
    quoted = false
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i]
    if (c === '"') {
      if (quoted && raw[i + 1] === '"') {
        field += '"'
        i++
      } else quoted = !quoted
    } else if (!quoted && (c === ',' || c === '\n' || c === '\r')) {
      row.push(field.trim())
      field = ''
      if (c !== ',') {
        if (row.some(Boolean)) rows.push(row)
        row = []
        if (c === '\r' && raw[i + 1] === '\n') i++
      }
    } else field += c
  }
  if (quoted) throw Error('Unclosed CSV quotation')
  if (field || row.length) rows.push([...row, field.trim()])
  return rows
}
export function parsePV(raw: string) {
  const [keys, ...rows] = csvRows(raw)
  if (
    !keys ||
    !rows.length ||
    keys[0] !== 'Author' ||
    keys[78] !== 'n tandem' ||
    keys[54] !== 'Perovskite polarity' ||
    keys[83] !== 'Stability result'
  )
    throw Error('Unexpected PVData format')
  return rows.map((r, i) => {
    const year = Number(r[4]),
      pce = r[78] ? Number(r[78]) : null
    if (r.length < 84 || !year || (pce != null && !Number.isFinite(pce)))
      throw Error('Invalid tandem row ' + (i + 2))
    const info: Info = {}
    // Repeated process headings are separate columns in the Oxford table.
    keys.forEach((key, j) => {
      if (!r[j] || !key || [0, 1, 2, 4, 5, 54, 78, 81].includes(j)) return
      const name = key === 'Voc tandem' ? 'Tandem Voc (source value)' : key.replace(/©/g, '(°C)')
      info[keys.indexOf(key) === keys.lastIndexOf(key) ? name : name + ' · col ' + (j + 1)] = r[j]
    })
    return {
      id: 'PV-' + String(i + 1).padStart(4, '0'),
      author: r[0],
      url: cleanUrl(r[1]),
      year,
      cell: r[5],
      polarity: r[54],
      pce,
      certified: r[81],
      scan: r[73],
      tco: r[64],
      highlight: r[2],
      stability: r[83],
      info,
    }
  })
}
export type Tandem = ReturnType<typeof parsePV>[number]

// Bounds on the fraction still above the threshold at a chosen time.
// Avoid imputing an exact event for a censored or interval observation.
export function evidence(rows: Pick<Endpoint, 'lower' | 'upper'>[], h: number) {
  const above = rows.filter((r) => r.lower > h).length
  const reached = rows.filter((r) => r.upper !== null && r.upper <= h).length
  return { above, reached, ambiguous: rows.length - above - reached }
}
export function boundLabel(r: Pick<Endpoint, 'lower' | 'upper' | 'status'>) {
  return r.status === 'right_censored'
    ? '≥ ' + r.lower
    : r.status === 'left_censored'
      ? '≤ ' + r.upper
      : r.status === 'interval_event'
        ? r.lower + '–' + r.upper
        : String(r.lower)
}
export const cellSafe = (s: string | number) =>
  typeof s === 'string' && /^[\s]*[=+@-]/.test(s) ? "'" + s : s

// Compare illuminated curves only within the same source-defined series,
// using sign at short circuit. Preserve the raw acquisition order and sign.
export function scanValues(points: Point[]) {
  function intercept(data: Point[]) {
    for (let i = 0; i < data.length; i++) {
      const [x, y] = data[i]
      if (!x) return y
      if (i && x * data[i - 1][0] < 0) {
        const [a, b] = data[i - 1]
        return b - (a * (y - b)) / (x - a)
      }
    }
    return null
  }
  const j = intercept(points)
  if (!j) return null
  const ordered = points.slice().sort((a, b) => a[0] - b[0])
  const voc = intercept([[j, 0], ...ordered.filter(([v]) => v > 0).map(([v, y]): Point => [y, v])])
  if (!voc || voc <= 0) return null
  const peak = Math.max(...points.map(([v, y]) => (v >= 0 && v <= voc ? v * y * Math.sign(j) : 0)))
  const ff = (100 * peak) / (voc * Math.abs(j))
  if (!(peak > 0 && ff <= 100)) return null
  return [voc, Math.abs(j), ff, peak]
}
