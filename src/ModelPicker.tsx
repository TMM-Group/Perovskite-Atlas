import { useEffect, useId, useState } from 'react'
import { ChevronDown, LoaderCircle } from 'lucide-react'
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

async function modelList(task: Task, signal: AbortSignal) {
  const choices = await readAsset<Choice[]>(task + '-index.json', signal)
  if (!choices.length || choices.some((c) => !Number.isFinite(c.mae) || c.n !== choices[0].n))
    throw Error('Invalid model list')
  return choices.sort((a, b) => a.mae - b.mae)
}

// Retain a choice when switching between the screen, curves and the prediction
// tabs. A fresh visit always starts with the lowest validation MAE.
const lastSelected: Partial<Record<Task, string>> = {}
export function useModels<T>(task: Task, load: (choice: Choice, signal: AbortSignal) => Promise<T>) {
  const selectId = useId()
  const [ready, setReady] = useState<{ choice: Choice; value: T; list: Choice[] }>()
  const [requested, select] = useState(lastSelected[task] ?? '')
  const [retry, again] = useState(0)
  const [failed, fail] = useState(false)
  const [busy, wait] = useState(true)
  useEffect(() => {
    const c = new AbortController()
    const run = async () => {
      const list = await modelList(task, c.signal)
      const choice = list.find((item) => item.id === requested) ?? list[0]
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
    <p className="modelLoadError" role="alert">
      Unable to load the selected model.{' '}
      <button className="link" onClick={() => again((x) => x + 1)}>
        Retry
      </button>
    </p>
  ) : null
  if (!ready) return { ready, picker: message ?? <p role="status">Loading models…</p> }

  const { choice, list } = ready
  const picker = (
    <>
      <div className="modelField" aria-busy={busy}>
        <label htmlFor={selectId} title="Machine learning model">
          ML model
        </label>
        <div className="modelPicker">
          <select
            className="modelSelect"
            id={selectId}
            value={choice.id}
            title={choice.name + ' · MAE ' + choice.mae.toFixed(2) + ' pp · R² ' + choice.r2.toFixed(3)}
            onChange={(e) => {
              select(e.currentTarget.value)
              if (failed) again((x) => x + 1)
            }}
          >
            {list.map((item, i) => (
              <option key={item.id} value={item.id}>
                {item.name}
                {i === 0 ? ' (default)' : ''} · MAE {item.mae.toFixed(2)} pp · R² {item.r2.toFixed(3)}
              </option>
            ))}
          </select>
          <span aria-hidden="true">{choice.name}</span>
          {busy ? (
            <LoaderCircle size={15} className="modelSpinner" aria-hidden="true" />
          ) : (
            <ChevronDown size={16} aria-hidden="true" />
          )}
        </div>
        <span className="visuallyHidden" role="status">
          {busy ? 'Loading model…' : choice.name + ' selected'}
        </span>
      </div>
      {message}
    </>
  )
  return { ready, picker }
}
