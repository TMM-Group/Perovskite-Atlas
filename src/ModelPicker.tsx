import { useEffect, useState } from 'react'
import { CircleCheck, Circle, LoaderCircle } from 'lucide-react'
import type { RetentionChoice } from './retentionModels'
import './modelPicker.css'

export type Choice = RetentionChoice
export type Task = 'pce' | 'ret'
export const asset = (name: string) => './curves/' + name + '?v=1.4'
export async function readAsset<T>(name: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(asset(name), { signal })
  if (!response.ok) throw Error('Unable to read ' + name)
  return response.json()
}

export async function modelList(task: Task, signal: AbortSignal) {
  const choices = await readAsset<Choice[]>(task + '-index.json', signal)
  if (!choices.length || choices.some((c) => !Number.isFinite(c.mae) || c.n !== choices[0].n))
    throw Error('Invalid model list')
  return choices.sort((a, b) => a.mae - b.mae)
}

// Retain a choice when switching between the screen, curves and the prediction
// tabs. A fresh visit always starts with the lowest validation MAE.
const lastSelected: Partial<Record<Task, string>> = {}
export function selectedModel(task: Task, list: Choice[], id = lastSelected[task]) {
  return list.find((c) => c.id === id) ?? list[0]
}
export function useModels<T>(task: Task, load: (choice: Choice, signal: AbortSignal) => Promise<T>) {
  const [ready, setReady] = useState<{ choice: Choice; value: T; list: Choice[] }>()
  const [requested, select] = useState(lastSelected[task] ?? '')
  const [retry, again] = useState(0)
  const [failed, fail] = useState(false)
  const [busy, wait] = useState(true)
  useEffect(() => {
    const c = new AbortController()
    const run = async () => {
      const list = await modelList(task, c.signal)
      const choice = selectedModel(task, list, requested)
      const value = await load(choice, c.signal)
      if (!c.signal.aborted) {
        lastSelected[task] = choice.id
        setReady({ choice, value, list })
        wait(false)
      }
    }
    wait(true)
    fail(false)
    run().catch(() => {
      if (!c.signal.aborted) {
        fail(true)
        wait(false)
      }
    })
    return () => c.abort()
  }, [task, load, requested, retry])
  const message = failed ? (
    <p role="alert">
      Unable to load the selected model.{' '}
      <button className="link" onClick={() => again((x) => x + 1)}>
        Retry
      </button>
    </p>
  ) : null
  const picker = ready ? (
    <>
      <div
        className={'modelsBand panel n' + ready.list.length}
        role="group"
        aria-label="Prediction model"
        aria-busy={busy}
      >
        {ready.list.map((c, i) => {
          const active = c.id === ready.choice.id
          const Icon = busy && requested === c.id ? LoaderCircle : active ? CircleCheck : Circle
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={active}
              title={
                c.name +
                ' · MAE ' +
                c.mae.toFixed(3) +
                ' pp · RMSE ' +
                c.rmse.toFixed(2) +
                ' pp · R² ' +
                c.r2.toFixed(3)
              }
              onClick={() => {
                select(c.id)
                if (failed) again((x) => x + 1)
              }}
            >
              <span>
                <Icon size={16} />
                {c.name.replace('Histogram gradient boosting', 'Hist. gradient boosting')}
                {i === 0 && <small>Lowest MAE</small>}
              </span>
              <span className="scoreLine">
                MAE {c.mae.toFixed(2)} pp <i /> R² {c.r2.toFixed(3)}
              </span>
            </button>
          )
        })}
      </div>
      {message}
    </>
  ) : (
    (message ?? <p role="status">Loading models…</p>)
  )
  return { ready, picker }
}
