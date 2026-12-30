// Atlas v1.3. Keep the feature order aligned with scripts/build_forecast.py.
// All inputs are absolute PCE percentages. A gain can produce retention >100%.
type Split = [number, number, number, number]
export type RetentionModel = {
  n: number
  early: number
  samples: number
  binsPerHour: number
  minReference: number
  bounds: [number[], number[]]
  maxPce: number
  intercept: number
  trees: (number | Split)[][]
}
export type RetentionPrediction = {
  predicted: number
  reference: number
  persistence: number
  finalPce: number
  warnings: string[]
}

const count = 144
const perHour = 6
const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?$/

// Support the single-line CSV dialect used by Atlas, including quoted credits.
function fields(line: string) {
  const cells: string[] = []
  let i = 0
  while (i <= line.length) {
    while (line[i] === ' ' || line[i] === '\t') i++
    let value = ''
    if (line[i] === '"') {
      i++
      while (true) {
        if (i === line.length) throw Error('Unclosed quote in CSV row.')
        const c = line[i++]
        if (c !== '"') value += c
        else if (line[i] === '"') {
          value += '"'
          i++
        } else break
      }
      while (line[i] === ' ' || line[i] === '\t') i++
      if (i < line.length && line[i] !== ',') throw Error('Invalid quoted CSV field.')
    } else {
      const start = i
      while (i < line.length && line[i] !== ',') i++
      value = line.slice(start, i)
      if (value.includes('"')) throw Error('Invalid quote in CSV row.')
    }
    cells.push(value.trim())
    i++
  }
  return cells
}

function referencePce(pce: readonly number[]) {
  if (pce.length < count) throw Error('Provide at least 144 readings at 10-minute intervals.')
  for (let i = 0; i < count; i++) {
    if (!Number.isFinite(pce[i]) || pce[i] < 0 || pce[i] > 100)
      throw Error('Reading ' + (i + 1) + ' must be a PCE percentage between 0 and 100.')
  }
  const ref = mean(pce.slice(0, perHour))
  if (ref < 1)
    throw Error(
      'The first six readings must average at least 1% PCE. Use percentages, e.g. 18.5 for 18.5%.',
    )
  return ref
}

/** Parse only bins 1–144. Ignoring later rows prevents endpoint leakage. */
export function parseRetentionCSV(text: string): number[] {
  const lines = text.trim().split(/\r\n?|\n/, count + 1)
  const header = fields(lines[0]).map((h) => h.toLowerCase())
  const indexed = header.includes('pce_percent')
  let pce = header.indexOf('pce_percent')
  let time = header.findIndex((h) => h === 'elapsed_h' || h === 'time_h')
  const trace = header.indexOf('trace_id')
  const sample = header.indexOf('sample_1_based')
  if (!indexed) {
    if (header.length > 2 || !header.every((h) => numeric.test(h)))
      throw Error('Use a pce_percent column, optionally preceded by elapsed_h or time_h.')
    pce = header.length - 1
    time = pce === 1 ? 0 : -1
  } else if (
    new Set(header).size !== header.length ||
    header.includes('') ||
    (header.includes('elapsed_h') && header.includes('time_h')) ||
    (time < 0 && header.length !== 1)
  ) {
    throw Error('Provide one pce_percent column and at most one time column in hours.')
  }
  const offset = indexed ? 1 : 0
  if (lines.length - offset < count) throw Error('Provide at least 144 readings at 10-minute intervals.')
  const series: number[] = []
  let firstTime = 0
  let id = ''
  for (let i = 0; i < count; i++) {
    const row = fields(lines[i + offset])
    if (row.length !== header.length || !numeric.test(row[pce]))
      throw Error('Missing or invalid PCE at reading ' + (i + 1) + '.')
    if (trace >= 0) {
      if (i === 0) id = row[trace]
      if (!id || row[trace] !== id) throw Error('Provide one trace with a consistent trace ID.')
    }
    if (sample >= 0 && (!/^\d+$/.test(row[sample]) || +row[sample] !== i + 1))
      throw Error('Atlas sample numbers must start at 1 and be consecutive.')
    if (time >= 0) {
      const t = Number(row[time])
      if (!numeric.test(row[time]) || !Number.isFinite(t) || t < 0)
        throw Error('Invalid time in hours at reading ' + (i + 1) + '.')
      if (i === 0) firstTime = t
      // Allow times rounded to two decimal hours without accumulating drift.
      if (Math.abs(t - firstTime - i / perHour) > 0.01001)
        throw Error('Use uninterrupted 10-minute intervals in hours. Check reading ' + (i + 1) + '.')
    }
    series.push(Number(row[pce]))
  }
  referencePce(series)
  return series
}
const mean = (values: readonly number[]) => values.reduce((total, v) => total + v, 0) / values.length

export function retentionFeatures(values: readonly number[]) {
  const reference = referencePce(values)
  const early = values.slice(0, count)
  const last = early[count - 1]
  const persistence = (100 * last) / reference
  const r = Array.from(
    { length: 24 },
    (_, i) => (mean(early.slice(i * perHour, (i + 1) * perHour)) * 100) / reference,
  )
  const recent = r.slice(18)
  const avg = mean(recent)
  const x = [
    reference,
    last,
    persistence,
    r[1],
    r[2],
    r[5],
    r[11],
    r[17],
    r[23],
    r[23] - r[17],
    r[23] - r[11],
    r[23] - r[5],
    Math.sqrt(mean(recent.map((v) => (v - avg) ** 2))),
    Math.max(...r) - r[23],
  ]
  return { reference, early, persistence, x }
}

export function predictRetention(model: RetentionModel, values: readonly number[]): RetentionPrediction {
  if (
    model.early !== count ||
    model.binsPerHour !== perHour ||
    model.minReference !== 1 ||
    model.samples !== 900 ||
    model.trees.length !== 80
  )
    throw Error('Incompatible retention model. Reload the page.')
  const input = retentionFeatures(values)
  const predicted = Math.max(0, input.persistence + treeDelta(model, input.x))
  return retentionResult(input, model, predicted)
}

export function treeDelta(model: RetentionModel, x: number[]) {
  let delta = model.intercept
  for (const tree of model.trees) {
    let node = tree[0]
    let steps = 0
    while (Array.isArray(node)) {
      const [feature, threshold, left, right] = node
      if (++steps > tree.length || x[feature] === undefined) throw Error('Invalid retention tree.')
      node = tree[x[feature] <= threshold ? left : right]
    }
    delta += node
  }
  return delta
}

export function retentionResult(
  { reference, early, persistence, x }: ReturnType<typeof retentionFeatures>,
  model: Pick<RetentionModel, 'maxPce' | 'bounds'>,
  predicted: number,
): RetentionPrediction {
  const finalPce = (predicted * reference) / 100
  if (!Number.isFinite(finalPce) || finalPce > 100)
    throw Error('The estimated PCE is outside physical bounds. Check input units and sampling.')
  const warnings: string[] = []
  if (
    Math.max(...early) > model.maxPce ||
    x.some((v, i) => v < model.bounds[0][i] - 1e-8 || v > model.bounds[1][i] + 1e-8)
  )
    warnings.push(
      'At least one input is outside the training range. Treat this estimate as extrapolation.',
    )
  if (early.every((v) => v === early[0]))
    warnings.push('All readings are identical. Check for repeated or missing data.')
  if (predicted > 100)
    warnings.push('Retention above 100% means a gain relative to the first-hour mean.')
  return { predicted, reference, persistence, finalPce, warnings }
}
