export type Curve = {
  id: string
  kind: 'jv' | 'eqe'
  label: string
  group: string | null
  source: string
  x: number[]
  y: number[]
  xUnit: string
  yUnit: string
  notes: string
}
export type Test = {
  id: string
  device: string
  label: string
  doi: string
  url: string
  day: number[]
  pce: number[]
  voc: number[]
  jsc: number[]
  ff: number[]
}
export type Index = {
  count: number
  samples: number
  hours: number
  chunkSize: number
  rows: {
    id: number
    peak: number
    end: number
    loss: number
    first: number
    retained: number
    m80: number | null
    m95: number | null
  }[]
}
export type Mode = 'jv' | 'eqe' | 'mppt' | 'lifetime'
export const samplesPerHour = 6
export const agePath = (n: number) => './curves/age/' + String(n).padStart(3, '0') + '.json.gz'
export const elapsed = (i: number) => i / samplesPerHour
export function crossing(y: number[], level: number) {
  if (!y.length || y[0] <= 0 || !Number.isFinite(y[0])) return null
  return y.findIndex((v) => v <= (y[0] * level) / 100)
}
export function retention(y: number[]) {
  if (!(y[0] > 0)) return null
  return y.map((p) => (100 * p) / y[0])
}
function zero(x: number[], y: number[]) {
  for (let i = 0; i < x.length; i++) {
    if (x[i] === 0) return y[i]
    if (i && x[i - 1] * x[i] < 0) return y[i - 1] - (x[i - 1] * (y[i] - y[i - 1])) / (x[i] - x[i - 1])
  }
  return null
}
export function metrics(x: number[], y: number[], illumination = 100) {
  const voc = zero(y, x),
    j = zero(x, y)
  if (!voc || voc <= 0 || !j || j >= 0 || illumination <= 0 || x.length !== y.length) return null
  const power = x.map((v, i) => (v >= 0 && v <= voc ? -v * y[i] : -Infinity))
  const max = Math.max(...power),
    i = power.indexOf(max)
  if (!(max > 0)) return null
  return {
    voc,
    j,
    jsc: -j,
    max,
    vm: x[i],
    jm: y[i],
    i,
    ff: (100 * max) / (-voc * j),
    pce: (100 * max) / illumination,
  }
}
export function csvText(headers: string[], rows: (string | number)[][]) {
  const field = (x: string | number) =>
    typeof x === 'number' ? String(x) : '"' + x.replaceAll('"', '""') + '"'
  return [headers, ...rows].map((r) => r.map(field).join(',')).join('\r\n') + '\r\n'
}
export const camCredit =
  'D. Kim et al. (2025), Molecular Dipole Buffer Layer Enabling Compact Interfaces in Perovskite Solar Cells, Cambridge Apollo. https://doi.org/10.17863/CAM.120938 · CC BY-NC 4.0 https://creativecommons.org/licenses/by-nc/4.0/ · Atlas worksheet selection and format conversion.'
export const ageCredit =
  'N. T. P. Hartono et al. (2023), Perovskite Solar Cells Ageing Dataset v1.0. https://doi.org/10.5281/zenodo.8185883 · CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ · Atlas elapsed hours from first reading, original cleaned PCE.'
export const lifeCredit =
  'S. Shabih et al., PERLA Extract v2, https://doi.org/10.48550/arXiv.2601.17807 · Study https://doi.org/10.1021/acsaem.9b01928 · Atlas daily checkpoint selection, hours converted to days.'
