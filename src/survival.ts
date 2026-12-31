// Prediction only. Training, protocol normalization and censoring likelihood
// live in scripts/build_survival.py. No measured outcome enters the calculator.
export const fields = ['protocol', 'atmosphere', 'encapsulation', 'temperature'] as const
export type Field = (typeof fields)[number]
export type Profile = {
  protocol: string
  atmosphere: string
  encapsulation: string
  temperature: number | null
  count: number
  papers: number
}
export type Fit = { coefficients: number[]; shape: number }
export type Study = {
  levels: Record<Exclude<Field, 'temperature'>, string[]>
  profiles: Profile[]
  fit: { model: Fit; baseline: Fit }
  horizon: number
  metrics: { label: string; n: number; papers: number; model: number; baseline: number }[]
  groups: Record<string, number>
}

export function survivalScale(study: Study, row: Profile) {
  const features = [
    1,
    row.temperature === null ? 0 : (row.temperature - 45) / 20,
    Number(row.temperature === null),
  ]
  for (const key of ['protocol', 'atmosphere', 'encapsulation'] as const) {
    const levels = study.levels[key]
    if (!levels.includes(row[key])) throw Error('Unknown survival model input')
    features.push(...levels.slice(1).map((level) => Number(row[key] === level)))
  }
  const beta = study.fit.model.coefficients
  if (features.length !== beta.length) throw Error('Unexpected survival model dimensions')
  return Math.exp(features.reduce((v, x, i) => v + beta[i] * x, 0))
}
export function survivalAt(scale: number, shape: number, hours: number) {
  return Math.exp(-Math.pow(hours / scale, shape))
}
export function medianT80(scale: number, shape: number) {
  return scale * Math.pow(Math.LN2, 1 / shape)
}
export function predictionTime(raw: string, max: number) {
  const hours = Number(raw)
  return raw.trim() && Number.isFinite(hours) && hours >= 0 && hours <= max ? hours : null
}

// Each selection narrows subsequent choices to profiles from the training
// papers. Preserve the next settings where possible, or choose the most common.
export function candidates(profiles: Profile[], row: Profile, field: Field) {
  const earlier = fields.slice(0, fields.indexOf(field))
  return profiles.filter((p) => earlier.every((key) => p[key] === row[key]))
}
export function nextProfile(profiles: Profile[], row: Profile, field: Field, raw: string) {
  let matches = candidates(profiles, row, field).filter((p) => String(p[field]) === raw)
  for (const key of fields.slice(fields.indexOf(field) + 1)) {
    const keep = matches.filter((p) => p[key] === row[key])
    if (keep.length) matches = keep
  }
  return matches[0] ?? row
}

export function survivalCurve(study: Study, row: Profile, at: number | null) {
  const { model, baseline } = study.fit
  const scale = survivalScale(study, row)
  const base = Math.exp(baseline.coefficients[0])
  const median = medianT80(scale, model.shape)
  const baseMedian = medianT80(base, baseline.shape)
  const end = Math.min(
    study.horizon,
    500 * Math.ceil(Math.max(2000, 2 * median, 2 * baseMedian, (at ?? 0) * 1.1) / 500),
  )
  // Quadratically spaced samples resolve the steep initial segment for shape < 1.
  const grid = Array.from({ length: 201 }, (_, k) => end * (k / 200) ** 2)
  const x = [...new Set([...grid, median, at ?? median])].sort((a, b) => a - b)
  const y = x.map((t) => 100 * survivalAt(scale, model.shape, t))
  const second = x.map((t) => 100 * survivalAt(base, baseline.shape, t))
  const start = x.indexOf(at ?? median)
  return { x, y, second, start, median, probability: at === null ? null : y[start] }
}
