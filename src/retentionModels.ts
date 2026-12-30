import {
  type RetentionModel as Baseline,
  type RetentionPrediction,
  predictRetention as predictBaseline,
  retentionFeatures,
  retentionResult,
  treeDelta,
} from './retention.ts'

export { parseRetentionCSV, type RetentionPrediction } from './retention.ts'

type Scores = { name: string; mae: number; rmse: number; r2: number }
export type RetentionChoice = Scores & {
  id: string
  model: string
  validation: string
  n: number
  description: string
  teacher?: Scores & { source: string; license: string }
}
type SymmetricTree = [splits: [number, number][], leaves: number[]]
export type RetentionModel =
  | (Baseline & { kind?: 'distill' | 'lgb' })
  | (Omit<Baseline, 'trees'> & { kind: 'cat'; trees: SymmetricTree[] })

const mean = (x: number[]) => x.reduce((a, v) => a + v, 0) / x.length
const sd = (x: number[]) => {
  const center = mean(x)
  return Math.sqrt(mean(x.map((v) => (v - center) ** 2)))
}
const diff = (x: number[]) => x.slice(1).map((v, i) => v - x[i])

// Exact feature order from scripts/build_retention_models.py. The first 14
// entries retain their original definitions for the v1.3 baseline.
function enhanced({ early, x }: ReturnType<typeof retentionFeatures>) {
  const hourly = Array.from({ length: 24 }, (_, i) => mean(early.slice(6 * i, 6 * i + 6)))
  const last = Math.max(hourly[23], 0.001)
  const r = hourly.map((v) => (100 * v) / last)
  x.push(
    last,
    Math.max(...hourly),
    r[1],
    r[5],
    r[11],
    r[17],
    r[20],
    r[22],
    Math.max(...r),
    Math.min(...r),
    100 - r[11] - (r[11] - r[0]),
  )
  for (const n of [4, 8, 12, 18, 24]) {
    const h = r.slice(-n)
    const t = h.map((_, i) => i - (n - 1) / 2)
    const slope = h.reduce((sum, v, i) => sum + v * t[i], 0) / t.reduce((sum, v) => sum + v * v, 0)
    const d = diff(h)
    const a = d.map(Math.abs)
    x.push(slope, sd(h.map((v, i) => v - slope * t[i])), mean(a), Math.max(...a), sd(d))
  }
  for (const n of [36, 72, 144]) {
    const a = diff(early.slice(-n)).map(Math.abs)
    const avg = mean(a),
      peak = Math.max(...a)
    // The first difference has odd length for all three windows.
    const median = a.sort((v, w) => v - w)[n / 2 - 1]
    x.push(avg, peak, avg / last, peak / last, median / last)
  }
  return x
}

export function predictRetention(model: RetentionModel, values: readonly number[]): RetentionPrediction {
  if (!model.kind) return predictBaseline(model, values)
  if (
    model.early !== 144 ||
    model.binsPerHour !== 6 ||
    model.minReference !== 1 ||
    model.samples !== 900 ||
    model.bounds[0].length !== 65 ||
    model.trees.length !== { cat: 200, lgb: 100, distill: 80 }[model.kind]
  ) {
    throw Error('Incompatible retention model. Reload the page.')
  }
  const input = retentionFeatures(values)
  const x = enhanced(input)
  const end = x[8]
  let raw: number
  if (model.kind === 'cat') {
    // CatBoost quantizes input features as float32 and uses little-endian
    // split order. The leaves already include shrinkage.
    let delta = model.intercept
    for (const [splits, leaves] of model.trees) {
      let index = 0
      splits.forEach(([feature, border], bit) => {
        if (Math.fround(x[feature]) > border) index |= 1 << bit
      })
      delta += leaves[index]
    }
    raw = end + Math.max(10, end) * delta
  } else {
    const base = model.kind === 'distill' ? input.persistence : end
    raw = base + treeDelta(model, x)
  }
  return retentionResult(input, model, Math.max(0, raw))
}
