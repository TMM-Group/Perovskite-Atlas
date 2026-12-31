// Data and fitted models from scripts/build_cycle_models.py. Predictions stored
// on each model are held out. Calculator coefficients use the whole cohort.
export type CycleMetrics = { mae: number; rmse: number; r2: number }
export type CyclePrediction = {
  id: string
  observed: number
  predicted: number
  baseline: number
  group: string
  temperature: number
}
type BinaryTree = number | [feature: number, threshold: number, left: BinaryTree, right: BinaryTree]
type SymmetricTree = [splits: [number, number][], leaves: number[]]
type Fit =
  | { id: 'ridge'; intercept: number; coeff: number[] }
  | { id: 'xgb'; intercept: number; trees: BinaryTree[] }
  | { id: 'lgb' | 'rf'; trees: BinaryTree[] }
  | { id: 'cat'; intercept: number; trees: SymmetricTree[] }
export type CycleModel = Fit & {
  name: string
  description: string
  metrics: CycleMetrics
  predictions: CyclePrediction[]
  byTemperature: {
    temperature: number
    n: number
    metrics: CycleMetrics
    baseline: CycleMetrics
  }[]
  nativeSha256: string
}
export type CycleModels = {
  models: CycleModel[]
  features: string[]
  n: number
  groups: number
  baseline: CycleMetrics
  validation: string
  sourceSha256: string
  target: string
  data: string
  limits: string
  versions: Record<string, string>
  seed: number
}

function leaf(tree: BinaryTree, x: readonly number[], strict: boolean): number {
  while (typeof tree !== 'number') {
    const value = x[tree[0]]
    // XGBoost uses strict '<' on float32 thresholds. Other binary trees use
    // '<=' with double precision thresholds, including sklearn random forests.
    const left = strict ? value < Math.fround(tree[1]) : value <= tree[1]
    tree = left ? tree[2] : tree[3]
  }
  return tree
}

/**
 * Predict segment 10 median PCE as a percentage of segment 1 median PCE.
 * The calculator checks archive-specific ranges before calling this function.
 * Order: temperature, initial PCE, retention in segments 2 and 3 (both % of
 * segment 1), then the NiOx, NiOx-SAM, and v2 binary flags. No clipping.
 */
export function predictCycle(model: CycleModel, values: readonly number[]): number {
  if (values.length !== 7 || !values.every(Number.isFinite) || values[1] <= 0) {
    throw Error('Expected seven finite cycle features and a positive initial PCE.')
  }
  const [temperature, , , , nio, hybrid, v2] = values
  if (
    ![25, 35, 45, 55, 65].includes(temperature) ||
    ![nio, hybrid, v2].every((f) => f === 0 || f === 1) ||
    nio + hybrid + v2 > 1 ||
    (temperature === 65 && !v2)
  ) {
    throw Error('Unknown temperature, contact or archive combination.')
  }
  let output = 0
  if (model.id === 'ridge') {
    output = model.intercept + model.coeff.reduce((total, w, j) => total + w * values[j], 0)
  } else if (model.id === 'cat') {
    // CatBoost uses float32 feature values and little-endian leaf indices.
    const x = values.map(Math.fround)
    for (const [splits, leaves] of model.trees) {
      let index = 0
      for (const [bit, [feature, border]] of splits.entries()) {
        if (x[feature] > border) index |= 1 << bit
      }
      output += leaves[index]
    }
    output += model.intercept
  } else if (model.id === 'xgb') {
    // Match the CPU predictor's float32 accumulation at each boosting round.
    const x = values.map(Math.fround)
    output = Math.fround(model.intercept)
    for (const tree of model.trees) output = Math.fround(output + Math.fround(leaf(tree, x, true)))
  } else if (model.id === 'rf' || model.id === 'lgb') {
    const x = model.id === 'rf' ? values.map(Math.fround) : values
    for (const tree of model.trees) output += leaf(tree, x, false)
    if (model.id === 'rf') output /= model.trees.length
  } else {
    throw Error('Unknown cycle model.')
  }
  if (!Number.isFinite(output)) throw Error('Invalid cycle estimate.')
  return output
}
