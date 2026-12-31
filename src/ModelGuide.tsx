import { type ReactNode } from 'react'
import { ArrowUpRight, BookOpen } from 'lucide-react'
import { fmt, GIT } from './data'
import { CopyButton } from './ui'
import { asset, type Choice, type Task } from './ModelPicker'
import type { DesignModel } from './predict'
import { atlasName } from './site'
import './modelGuide.css'

type Citation = {
  label: string
  title: string
  credit: string
  href: string
}

const cat: Citation = {
  label: 'CatBoost',
  title: 'CatBoost: unbiased boosting with categorical features',
  credit: 'L. Prokhorenkova et al. · NeurIPS 2018',
  href: 'https://proceedings.neurips.cc/paper/2018/hash/14491b756b3a51daac41c24863285549-Abstract.html',
}
const lgb: Citation = {
  label: 'LightGBM',
  title: 'LightGBM: A Highly Efficient Gradient Boosting Decision Tree',
  credit: 'G. Ke et al. · NIPS 2017',
  href: 'https://proceedings.neurips.cc/paper/2017/hash/6449f44a102fde848669bdd9eb6b76fa-Abstract.html',
}
const ridge: Citation = {
  label: 'Ridge regression',
  title: 'Ridge Regression: Biased Estimation for Nonorthogonal Problems',
  credit: 'A. E. Hoerl & R. W. Kennard · Technometrics 1970',
  href: 'https://doi.org/10.1080/00401706.1970.10488634',
}
const sklearn: Citation = {
  label: 'scikit-learn',
  title: 'Scikit-learn: Machine Learning in Python',
  credit: 'F. Pedregosa et al. · JMLR 2011',
  href: 'https://jmlr.org/papers/v12/pedregosa11a.html',
}
const dpt: Citation = {
  label: 'TabDPT',
  title: 'TabDPT: Scaling Tabular Foundation Models on Real Data',
  credit: 'J. Ma et al. · NeurIPS 2025',
  href: 'https://proceedings.neurips.cc/paper_files/paper/2025/hash/fc0e3f908a2116ba529ad0a1530a3675-Abstract-Conference.html',
}
const icl: Citation = {
  label: 'TabICL',
  title: 'TabICL: A Tabular Foundation Model for In-Context Learning on Large Data',
  credit: 'J. Qu et al. · ICML 2025',
  href: 'https://proceedings.mlr.press/v267/qu25d.html',
}
const icl2: Citation = {
  label: 'TabICLv2',
  title: 'TabICLv2: A Better, Faster, Scalable, and Open Tabular Foundation Model',
  credit: 'J. Qu et al. · ICML 2026',
  href: 'https://proceedings.mlr.press/v306/qu26a.html',
}
const datasets: Record<Task, Citation> = {
  pce: {
    label: 'PDP v1.0.1',
    title: 'The Perovskite Database (Archive), v1.0.1',
    credit: 'T. J. Jacobsson et al. · Zenodo 2022',
    href: 'https://doi.org/10.5281/zenodo.5837035',
  },
  ret: {
    label: 'MPPT ageing data',
    title: 'Perovskite Solar Cells Ageing Dataset v1.0',
    credit: 'N. T. P. Hartono et al. · Zenodo 2023',
    href: 'https://doi.org/10.5281/zenodo.8185883',
  },
}

const methods: Record<string, Citation[]> = {
  blend: [cat, lgb],
  cat: [cat],
  lgb: [lgb],
  ridge: [ridge],
  base: [ridge],
  dpt: [dpt, sklearn],
  distill: [icl2, icl, sklearn],
  hist: [sklearn],
}
const explanations: Record<Task, Record<string, string>> = {
  pce: {
    blend:
      'Atlas averages the PCE estimates from CatBoost and LightGBM. Each model gets equal weight and uses the layer stack and available fabrication settings.',
    cat: 'CatBoost uses a sequence of decision trees to learn how the layer stack and fabrication settings work together. Each tree corrects errors from earlier trees.',
    lgb: 'LightGBM bins input values and adds decision trees. Each step splits the leaf that most reduces the loss on the training data.',
    ridge:
      'This linear model combines material and processing effects. It limits the size of the fitted coefficients to reduce sensitivity to small changes in the training data.',
    base: 'Ridge regression fits a linear combination of the stack labels and their interactions. A penalty shrinks large coefficients. Fabrication settings have no effect on this estimate.',
  },
  ret: {
    dpt: 'Atlas trained a small tree model using TabDPT v1.3 predictions and measured retention. Only the tree model runs in your browser.',
    distill:
      'Atlas trained a small tree model using TabICLv2 predictions and measured retention. Only the tree model runs in your browser.',
    cat: 'CatBoost fits a sequence of symmetric trees. Each tree corrects errors in the predicted change from the mean efficiency in hour 24.',
    lgb: 'LightGBM bins the early measurements and grows decision trees one leaf at a time to reduce error in the predicted change from hour 24.',
    hist: 'The model groups similar readings into intervals and uses a sequence of decision trees to estimate the change from the last reading in the first 24 hours.',
  },
}

function Link({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  )
}

function Guide({
  task,
  choice,
  license,
  interpretation,
  children,
}: {
  task: Task
  choice: Choice
  license: string
  interpretation: ReactNode
  children: ReactNode
}) {
  const pce = task === 'pce'
  const references = [...(methods[choice.id] ?? []), datasets[task]]
  const citation = [
    'TMM Group (2026). ' +
      atlasName +
      '. ' +
      (pce ? 'Device PCE' : '150 h retention') +
      ' prediction with ' +
      choice.name +
      '. ' +
      GIT,
    ...references.map((r) => r.credit + '. ' + r.title + '. ' + r.href),
    'Data licensed under CC BY 4.0 (' +
      license +
      '). Atlas selected records, prepared inputs and trained and evaluated the models.',
  ].join('\n')
  const script = pce
    ? choice.id === 'base'
      ? 'design'
      : 'pce_models'
    : choice.id === 'hist'
      ? 'retention'
      : 'retention_models'
  return (
    <section
      id="model-guide"
      tabIndex={-1}
      className="panel modelBlock modelGuide"
      aria-label="Model guide and references"
    >
      <div className="guideColumns">
        <div>
          <h3>
            <BookOpen size={18} aria-hidden="true" />
            How the model works
          </h3>
          <p>
            <strong>{choice.name}</strong> · {explanations[task][choice.id] ?? choice.description}
          </p>
          <p>{interpretation}</p>
        </div>
        <div className="guideReferences">
          <div className="guideTitle">
            <h3>References</h3>
            <CopyButton key={choice.id} label="Copy references" text={citation} />
          </div>
          <ul>
            {references.map((ref) => (
              <li key={ref.href}>
                <a href={ref.href} title={ref.title} target="_blank" rel="noreferrer">
                  {ref.label}
                  <ArrowUpRight size={14} aria-hidden="true" />
                </a>
                <span>{ref.credit}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <details>
        <summary>Training, validation and downloads</summary>
        {children}
        <p>
          <strong>Reading the scores.</strong> Mean absolute error (MAE) is the average size of a
          prediction error. A prediction of 18% for a measurement of 20% misses by 2 percentage points
          (pp). R² compares squared errors with those from always predicting the observed mean. A
          perfect fit scores 1. The default has the lowest MAE on these same five folds. Small
          differences may not carry over to new experiments.
        </p>
        <p>
          Atlas prepared the data, fitted the models and evaluated the predictions. The
          <Link href={datasets[task].href}> original data</Link> carry a{' '}
          <Link href={license}>CC BY 4.0 license</Link>.
        </p>
        <div className="guideFiles">
          <Link href={GIT + '/blob/main/scripts/build_' + script + '.py'}>Training code</Link>
          <Link href={GIT + '/blob/main/METHODS.md#comparing-models'}>Model comparison</Link>
          <a href={asset(choice.model)} download>
            Model (JSON)
          </a>
          <a href={asset(choice.validation)} download>
            Validation data (JSON)
          </a>
          {pce && choice.id !== 'base' && (
            <>
              <a href={asset('pce-inputs.json')} download>
                Input definitions (JSON)
              </a>
              <a href={asset('design.json')} download>
                Stack labels and evidence (JSON)
              </a>
            </>
          )}
        </div>
      </details>
    </section>
  )
}

export function PceGuide({
  choice,
  model,
  screening = false,
}: {
  choice: Choice
  model: DesignModel
  screening?: boolean
}) {
  return (
    <Guide
      task="pce"
      choice={choice}
      license={model.license}
      interpretation={
        <>
          On devices from papers held out during training, the average absolute error was{' '}
          <strong>{choice.mae.toFixed(2)} percentage points</strong>.
          {screening
            ? ' The error describes individual devices. The table averages predictions by paper, so close rankings need experimental confirmation.'
            : ' Use the estimate to prioritize experiments. Small predicted gains need experimental confirmation.'}
        </>
      }
    >
      <p>
        The training set covers {fmt(model.records)} rigid, opaque single cells from {fmt(model.papers)}{' '}
        publications ({model.first}–{model.last}) measured under AM 1.5 at 100 mW/cm². Atlas excludes
        rows with missing stack fields or flagged compositions. Each paper belongs to just one of five
        groups. The model predicts each group after training on the other four. Each fold uses its own
        encoder. The training median alone gave MAE {model.baselineMae.toFixed(2)} pp and R²{' '}
        {model.baselineR2.toFixed(3)}.
      </p>
      <p>
        {choice.description}{' '}
        {choice.id !== 'base' &&
          'Atlas joins four stack labels and 14 optional device and fabrication fields by PDP record ID. Blank values are encoded as missing. '}
        Publication year, DOI and measured J–V outputs are excluded from inputs. The interactive
        predictor uses all eligible records. For a new stack, each material needs at least five training
        records and at least two material pairs must have appeared in that architecture. This check
        cannot establish physical compatibility. Validation retains negative predictions. The live
        estimator withholds nonphysical PCE values.
      </p>
    </Guide>
  )
}

export type RetentionResults = {
  n: number
  mae: number
  naiveMae: number
  medianAe: number
  minReference: number
  above100: number
  source: string
  license: string
  rows: ([number, number, number, number] | null)[]
}

export function RetentionGuide({ choice, results: r }: { choice: Choice; results: RetentionResults }) {
  return (
    <Guide
      task="ret"
      choice={choice}
      license={r.license}
      interpretation={
        <>
          The first 24 h of MPPT predict how much of the first hour’s mean PCE remains at 150 h. The
          average absolute error was <strong>{r.mae.toFixed(2)} percentage points</strong> across{' '}
          {fmt(r.n)} held-out traces. This prediction does not estimate T₈₀.
        </>
      }
    >
      <p>
        The first six measurements set the reference. Features from the first 144 ten-minute readings
        include hourly means, recent variation and early changes. The target is reading 900 divided by
        the reference and expressed as a percentage. The first and last readings are 149 h 50 min apart.
        The Curves page uses the first reading alone for threshold times.
      </p>
      <p>
        {choice.description}{' '}
        {(choice.teacher || choice.id === 'hist') && (
          <Link href="https://scikit-learn.org/1.8/modules/generated/sklearn.ensemble.HistGradientBoostingRegressor.html">
            Histogram boosting documentation
          </Link>
        )}
      </p>
      {choice.teacher && (
        <p>
          Atlas ran the <Link href={choice.teacher.source}>{choice.teacher.name}</Link> teacher offline
          (<Link href={choice.teacher.license}>license</Link>). Its standalone MAE was{' '}
          {choice.teacher.mae.toFixed(2)} pp. The teacher excluded the block receiving its predictions.
          Both models excluded the entire outer test block.
        </p>
      )}
      <p>
        Atlas excluded {r.rows.length - r.n} traces below {r.minReference}% mean PCE in the first hour.
        Five consecutive blocks of trace IDs were held out in turn. Carrying the last early reading
        forward gave MAE {r.naiveMae.toFixed(2)} pp. The selected model’s median absolute error was{' '}
        {r.medianAe.toFixed(2)} pp. Retention exceeded 100% in {r.above100} traces. High gains strongly
        affect R². These tests are internal. Source interpolation may use later values and ID blocks may
        share batches.
      </p>
      <p>
        Built-in examples show held-out predictions. Uploaded files use a model fitted to all eligible
        traces. Reimporting a training trace cannot provide an independent evaluation.
      </p>
    </Guide>
  )
}
