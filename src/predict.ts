// The option indices and interaction coefficients follow scripts/build_design.py.
// Validation predictions are intentionally separate from this full-data fit.
const fields = ['composition', 'architecture', 'etl', 'htl'] as const
type Field = (typeof fields)[number]
export type DesignInput = Record<Field, string>

type Metrics = {
  records: number
  papers: number
  first: number
  last: number
  mae: number
  rmse: number
  r2: number
  baselineMae: number
  baselineR2: number
  source: string
  license: string
  dataSha256: string
}
export type DesignParity = Metrics & { points: [number, number, number][] }
export type DesignModel = Metrics & {
  algorithm: string
  example: DesignInput
  options: Record<Field, string[]>
  counts: Record<Field, number[]>
  intercept: number
  coefficients: Record<Field, number[]>
  interactions: {
    left: Field
    right: Field
    terms: Record<string, [weight: number, architectureMask: number]>
  }[]
  minFrequency: number
  evidence: Record<string, [records: number, papers: number, observed: number]>
  designs: (DesignInput & {
    records: number
    papers: number
    observed: number
    estimate: number
    doi: string
  })[]
}
export type DesignPrediction = {
  pce: number | null
  records: number
  papers: number
  observed: number | null
  support: 'published' | 'single-paper' | 'unseen' | 'unsupported'
  reason: string
}

function unsupported(reason: string): DesignPrediction {
  return { pce: null, records: 0, papers: 0, observed: null, support: 'unsupported', reason }
}

export function predictPCE(
  model: DesignModel,
  input: DesignInput,
  processPce?: number,
): DesignPrediction {
  const index = {} as Record<Field, number>
  let value = model.intercept
  let pooled = false
  for (const key of fields) {
    const i = model.options[key].indexOf(input[key])
    if (i < 0) return unsupported('Choose a listed value for each of the four design fields.')
    index[key] = i
    value += model.coefficients[key][i]
    if (model.counts[key][i] < model.minFrequency) pooled = true
  }
  let matchingPairs = 0
  for (const { left, right, terms } of model.interactions) {
    const term = terms[[index[left], index[right]].join(',')]
    // An unknown pair contributes zero, matching OneHotEncoder(handle_unknown='ignore').
    if (!term) continue
    value += term[0]
    if (term[1] & (1 << index.architecture)) matchingPairs++
  }
  const key = fields.map((k) => index[k]).join(',')
  const evidence = model.evidence[key]
  if (!evidence && (matchingPairs < 2 || pooled)) {
    return unsupported(
      'Limited evidence. A new stack needs at least five records per material and two material pairs previously used in this architecture.',
    )
  }
  if (processPce !== undefined) value = processPce
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    return {
      ...unsupported(
        'The fitted value falls outside the physical PCE range. Try a different combination.',
      ),
      records: evidence?.[0] ?? 0,
      papers: evidence?.[1] ?? 0,
      observed: evidence?.[2] ?? null,
    }
  }
  if (!evidence) {
    return {
      pce: value,
      records: 0,
      papers: 0,
      observed: null,
      support: 'unseen',
      reason:
        'No exact match in the training cohort. This estimate extrapolates from related material pairs.',
    }
  }
  const [records, papers, observed] = evidence
  return {
    pce: value,
    records,
    papers,
    observed,
    support: papers >= 2 ? 'published' : 'single-paper',
    reason:
      (papers >= 2
        ? 'This combination appears in multiple training papers.'
        : 'Only one training paper reports this combination.') +
      (pooled && processPce === undefined ? ' The model pools rare material labels.' : ''),
  }
}
