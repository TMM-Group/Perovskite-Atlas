import type { DesignInput } from './predict.ts'

type Node = number | [number, number, Node, Node]
type Symmetric = [[number, number][], number[]]
export type ProcessField = {
  key: string
  label: string
  unit?: string
  low?: number
  high?: number
  options?: string[]
}
export type Settings = Record<string, string>
export type InputSpec = {
  dataSha256: string
  fields: ProcessField[]
  refs: { id: string; doi: string }[]
  presets: (string | number)[][]
  features: [string, 'has' | 'eq' | 'num', string][]
}
export type ExtraModel = {
  id: string
  dataSha256: string
  estimates: number[]
  bias: number
  weights?: number[]
  trees?: Node[]
  oblivious?: Symmetric[]
  factor?: number
}
export function presetFor(spec: InputSpec, index: number): Settings {
  return Object.fromEntries(
    spec.fields.map(({ key }, j) => [key, String(spec.presets[index]?.[j] ?? '')]),
  )
}

export function runProcessModel(
  fit: ExtraModel,
  spec: InputSpec,
  device: DesignInput,
  settings: Settings,
) {
  const source: Record<string, string> = { ...device, ...settings }
  const x = spec.features.map(([key, op, s]) => {
    const v = source[key] ?? ''
    if (op === 'num') return v === '' ? -1 : Math.fround(Number(v))
    return Number(op === 'has' ? v.includes(s) : v === s)
  })
  let pce = fit.bias
  if (fit.weights) pce += fit.weights.reduce((sum, w, i) => sum + w * x[i], 0)
  for (const root of fit.trees ?? []) {
    let node = root
    while (typeof node !== 'number') node = x[node[0]] <= node[1] ? node[2] : node[3]
    pce += node
  }
  for (const [splits, leaves] of fit.oblivious ?? []) {
    let leaf = 0
    for (const [j, [k, c]] of splits.entries()) if (x[k] > c) leaf |= 1 << j
    pce += leaves[leaf]
  }
  return pce * (fit.factor ?? 1)
}
