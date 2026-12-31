import { RetentionGuide, type RetentionResults as Results } from './ModelGuide'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { ChartScatter, Clock3, Download, FileUp } from 'lucide-react'
import { Parity } from './Parity'
import {
  type RetentionModel,
  type RetentionChoice as Choice,
  predictRetention,
  parseRetentionCSV,
} from './retentionModels'
import { useModels, readAsset, asset } from './ModelPicker'
import { download } from './TracePlot'
import { csvText } from './curves'
type Import = { file: string; values: number[] }
type ModelData = { model: RetentionModel; results: Results }
async function loadRetention(choice: Choice, signal: AbortSignal): Promise<ModelData> {
  const [model, results] = await Promise.all([
    readAsset<RetentionModel>(choice.model, signal),
    readAsset<Results>(choice.validation, signal),
  ])
  if (
    model.n !== choice.n ||
    results.n !== choice.n ||
    !results.rows?.length ||
    Math.abs(results.mae - choice.mae) > 0.001
  )
    throw Error('Retention data mismatch')
  return { model, results }
}
type InputStatus = { onCustom: (custom: boolean) => void }
export function RetentionLab({ sid, onCustom }: { sid: string } & InputStatus) {
  const { ready, picker } = useModels('ret', loadRetention)
  const data = ready?.value
  const points = useMemo(
    () => data?.results.rows.flatMap((r): [number, number][] => (r ? [[r[1], r[0]]] : [])),
    [data],
  )
  if (!ready || !data || !points) return picker
  const { choice } = ready
  const r = data.results
  const valid = /^\d+$/.test(sid) && +sid < r.rows.length
  return (
    <div className="modelPage">
      <div className="modelPair">
        {valid ? (
          <TraceInput
            onCustom={onCustom}
            picker={picker}
            key={sid}
            choice={choice}
            sid={+sid}
            {...data}
          />
        ) : (
          <section className="panel modelBlock">
            {picker}
            <p>
              Trace unavailable. <a href="#retention/402">Open trace 402</a>
            </p>
          </section>
        )}
        <section className="panel modelBlock validation">
          <div className="modelTop">
            <h2>
              <ChartScatter size={20} />
              Measured vs predicted
            </h2>
          </div>
          <p className="labLead">Five-fold validation by consecutive blocks of trace IDs</p>
          <Parity kind="retention" points={points} key={choice.id} modelName={choice.name} />
        </section>
      </div>
      <RetentionGuide choice={choice} results={r} />
    </div>
  )
}
function TraceInput({
  sid,
  onCustom,
  model,
  results,
  choice,
  picker,
}: { sid: number; choice: Choice; picker: ReactNode } & ModelData & InputStatus) {
  const [input, set] = useState<Import>()
  const { upload, failure } = useMemo(() => {
    if (!input) return {}
    try {
      return { upload: { file: input.file, result: predictRetention(model, input.values) } }
    } catch (e) {
      return { failure: e instanceof Error ? e.message : 'Could not evaluate these readings.' }
    }
  }, [input, model])
  const [parseError, report] = useState('')
  const error = parseError || failure
  const [busy, wait] = useState(false)
  const custom = !!input || !!error || busy
  useEffect(() => {
    onCustom(custom)
    return () => onCustom(false)
  }, [custom, onCustom])
  const generation = useRef(0)
  const browse = useRef<HTMLInputElement>(null)
  const row = results.rows[sid]
  const sampleIds = Array.from(new Set([402, 271, 476, sid]))
  const clear = () => {
    generation.current++
    set(undefined)
    report('')
    wait(false)
  }
  const run = async (file: File) => {
    clear()
    const n = generation.current
    wait(true)
    try {
      if (file.size > 2 * 1024 * 1024) throw Error('Use a CSV file up to 2 MB.')
      const values = parseRetentionCSV(await file.text())
      if (generation.current === n) set({ file: file.name, values })
    } catch (e) {
      if (generation.current === n) report(e instanceof Error ? e.message : 'Could not read this file.')
    } finally {
      if (generation.current === n) wait(false)
    }
  }
  const prediction = upload?.result.predicted ?? row?.[0]
  const reference = upload?.result.reference ?? row?.[3]
  const last = upload?.result.persistence ?? row?.[2]
  const label = upload ? 'Uploaded data · full model' : 'Trace #' + sid + ' · held out'
  const exportResult = () =>
    download(
      'atlas-retention-' + choice.id + '.csv',
      '\ufeff' +
        csvText(
          [
            'input',
            'model',
            'validation_mae_pp',
            'predicted_retention_pct',
            'first_hour_pce_pct',
            'retention_at_24h_pct',
            'predicted_final_pce_pct',
            'observed_retention_pct',
            'source',
            'license',
          ],
          [
            [
              label,
              choice.name,
              choice.mae,
              prediction!,
              reference!,
              last!,
              (prediction! * reference!) / 100,
              upload ? '' : (row?.[1] ?? ''),
              results.source,
              results.license,
            ],
          ],
        ),
      'text/csv;charset=utf-8',
    )
  return (
    <section className="panel modelBlock predictor">
      <div className="modelTop withPicker">
        <h2>
          <Clock3 size={20} />
          Predict 150 h retention
        </h2>
        {picker}
      </div>
      <p className="labLead">First 24 h of MPPT</p>
      <div className="exampleRow">
        <label>
          Example
          <select
            aria-label="Example trace"
            value={upload || error || busy ? 'file' : sid}
            onChange={(e) => {
              clear()
              location.hash = 'retention/' + e.target.value
            }}
          >
            {(upload || error || busy) && (
              <option value="file" disabled>
                Custom file
              </option>
            )}
            {sampleIds.map((v) => (
              <option key={v} value={v}>
                Trace #{v}
              </option>
            ))}
          </select>
        </label>
        <button className="btn" onClick={() => browse.current?.click()}>
          <FileUp size={16} /> Choose CSV
        </button>
        <input
          type="file"
          hidden
          accept=".csv,text/csv"
          aria-label="MPPT CSV"
          ref={browse}
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void run(file)
          }}
        />
      </div>
      <p className="labSmall">
        Use absolute PCE (%) at 10-minute intervals. Only the first 144 readings are used. Files stay in
        your browser.
      </p>
      <p className="labLinks">
        <a href="./curves/early-mppt-402.csv" download>
          Example CSV #402 ↓
        </a>{' '}
        {!custom && (
          <>
            · <a href={'#curves/mppt/' + sid}>Inspect trace #{sid} →</a>
          </>
        )}
      </p>
      {busy ? (
        <p role="status">Reading CSV…</p>
      ) : error ? (
        <div className="inference unsupported" role="alert">
          {error}{' '}
          <button className="link" onClick={clear}>
            Return to example
          </button>
        </div>
      ) : prediction == null ? (
        <div className="inference unsupported">
          The mean PCE for the first six readings was below 1%. This trace was excluded.
        </div>
      ) : (
        <>
          <div className="inference" aria-live="polite">
            <div className="predictionNumbers">
              <div>
                <span>Predicted retention</span>
                <strong>{prediction.toFixed(1)}%</strong>
              </div>
              <div>
                <span>{upload ? 'Predicted final PCE' : 'Measured retention'}</span>
                <strong>{upload ? upload.result.finalPce.toFixed(2) : row![1].toFixed(1)}%</strong>
              </div>
            </div>
            <p>
              <b>{label}.</b> First-hour mean PCE {reference!.toFixed(2)}% · Retention at 24 h{' '}
              {last!.toFixed(1)}%.
            </p>
            {upload && <p>{upload.file} · 144 readings used</p>}
          </div>
          {upload && (
            <p className="labSmall">
              Imported files use the model fitted to all eligible traces. The built-in example holds out
              trace #402, so importing its CSV can give a different result.
            </p>
          )}
          {upload?.result.warnings.map((w) => (
            <p role="status" className="modelWarn" key={w}>
              {w}
            </p>
          ))}
          <div className="labButtons">
            <button className="btn" onClick={exportResult}>
              <Download size={16} /> Save prediction
            </button>
            {upload && (
              <button className="link" onClick={clear}>
                Clear file
              </button>
            )}
          </div>
        </>
      )}
      <details className="inputHelp">
        <summary>CSV format and reference</summary>
        <p>
          Use a single pce_percent column, or elapsed_h and pce_percent. Time is in hours. Enter 18.5
          for 18.5%. The mean of the first six readings must be at least 1%. The model uses this
          first-hour mean as the 100% reference. Maximum file size is 2 MB.
        </p>
      </details>
    </section>
  )
}
