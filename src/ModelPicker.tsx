import { type KeyboardEvent, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, BookOpen, Check, ChevronDown, LoaderCircle, Star } from 'lucide-react'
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
      <ModelPicker
        choice={choice}
        list={list}
        busy={busy}
        onSelect={(id) => {
          select(id)
          if (failed) again((x) => x + 1)
        }}
      />
      {message}
    </>
  )
  return { ready, picker }
}

type PickerItem = Pick<Choice, 'id' | 'name' | 'mae' | 'r2'>
type PickerProps = {
  choice: PickerItem
  list: PickerItem[]
  defaultId?: string
  busy: boolean
  onSelect: (id: string) => void
}

export function ModelPicker({ choice, list, busy, onSelect, defaultId }: PickerProps) {
  const id = useId()
  const field = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const rows = useRef<(HTMLButtonElement | null)[]>([])
  const [active, setActive] = useState<number | null>(null)
  const open = active !== null
  const selected = list.findIndex((item) => item.id === choice.id)

  useLayoutEffect(() => {
    if (!open) return
    const host = field.current!
    const popup = panel.current!
    // Align the right edges when there is room. In narrow cards the popup
    // may extend past the card, but it must stay within the viewport.
    function place() {
      const r = host.getBoundingClientRect()
      const margin = 12
      const spaceBelow = window.innerHeight - r.bottom - margin - 6
      const spaceAbove = r.top - margin - 6
      const top = spaceBelow < popup.scrollHeight + 2 && spaceAbove > spaceBelow
      popup.style.maxHeight = Math.max(100, top ? spaceAbove : spaceBelow) + 'px'
      popup.style.top = top ? 'auto' : 'calc(100% + 6px)'
      popup.style.bottom = top ? 'calc(100% + 6px)' : 'auto'
      const left = Math.min(
        r.right - popup.offsetWidth,
        document.documentElement.clientWidth - popup.offsetWidth - margin,
      )
      popup.style.left = Math.max(margin, left) - r.left + 'px'
    }
    function dismiss(e: Event) {
      if (!host.contains(e.target as Node)) setActive(null)
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(host)
    document.addEventListener('pointerdown', dismiss, true)
    document.addEventListener('focusin', dismiss)
    window.addEventListener('resize', place)
    return () => {
      observer.disconnect()
      document.removeEventListener('pointerdown', dismiss, true)
      document.removeEventListener('focusin', dismiss)
      window.removeEventListener('resize', place)
    }
  }, [open])

  useLayoutEffect(() => {
    if (active === null) return
    const row = rows.current[active]
    row?.focus({ preventScroll: true })
    row?.scrollIntoView({ block: 'nearest' })
  }, [active])

  function close() {
    setActive(null)
    trigger.current?.focus({ preventScroll: true })
  }

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    switch (e.key) {
      case 'Escape':
        if (!open) return
        close()
        break
      case 'Home':
        setActive(0)
        break
      case 'End':
        setActive(list.length - 1)
        break
      case 'ArrowDown':
      case 'ArrowUp':
        setActive(
          active === null
            ? selected
            : (active + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length,
        )
        break
      default:
        return
    }
    e.preventDefault()
    e.stopPropagation()
  }

  function jumpToGuide() {
    setActive(null)
    const guide = document.getElementById('model-guide')
    guide?.focus({ preventScroll: true })
    guide?.scrollIntoView({ block: 'start' })
  }

  return (
    <div className="modelField" ref={field} aria-busy={busy} onKeyDown={onKey}>
      <button
        className="modelPicker"
        type="button"
        data-model={choice.id}
        ref={trigger}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        title={
          'Machine learning model · ' +
          choice.name +
          ' · MAE ' +
          choice.mae.toFixed(2) +
          ' pp · R² ' +
          choice.r2.toFixed(3)
        }
        onClick={() => (open ? close() : setActive(selected))}
      >
        {defaultId ? (
          <span>ML Model · {choice.name}</span>
        ) : (
          <>
            <span className="modelLabel">ML model</span>
            <span className="modelName">{choice.name}</span>
          </>
        )}
        {busy ? (
          <LoaderCircle size={15} className="modelSpinner" aria-hidden="true" />
        ) : (
          <ChevronDown size={16} aria-hidden="true" />
        )}
      </button>
      {open && (
        <div ref={panel} className="modelMenu">
          <div className="modelColumns modelHeading" aria-hidden="true">
            <span>ML model</span>
            <span title="Lower mean absolute error is better">
              MAE (pp) <ArrowDown size={13} />
            </span>
            <span title="Higher R² is better">
              R² <ArrowUp size={13} />
            </span>
          </div>
          <div role="listbox" id={id} aria-label="Machine learning models by validation error">
            {list.map((item, i) => (
              <button
                type="button"
                role="option"
                key={item.id}
                data-model={item.id}
                ref={(node) => {
                  rows.current[i] = node
                }}
                className="modelColumns modelOption"
                tabIndex={active === i ? 0 : -1}
                aria-selected={item.id === choice.id}
                aria-label={
                  item.name +
                  (i === 0 ? ', lowest MAE' : '') +
                  (item.id === (defaultId ?? list[0].id) ? ', default' : '') +
                  ', MAE ' +
                  item.mae.toFixed(2) +
                  ' percentage points, R² ' +
                  item.r2.toFixed(3)
                }
                onClick={() => {
                  close()
                  onSelect(item.id)
                }}
              >
                <span className="modelOptionName">
                  <span>{item.name}</span>
                  {i === 0 && (
                    <span className="modelBest" title="Lowest validation MAE">
                      <Star size={14} fill="currentColor" aria-hidden="true" />
                    </span>
                  )}
                </span>
                <span>{item.mae.toFixed(2)}</span>
                <span>{item.r2.toFixed(3)}</span>
                {item.id === choice.id && (
                  <Check className="modelCheck" size={16} strokeWidth={2.6} aria-hidden="true" />
                )}
              </button>
            ))}
          </div>
          <button className="modelGuideJump" type="button" onClick={jumpToGuide}>
            <BookOpen size={15} aria-hidden="true" /> View model guide &amp; references
          </button>
        </div>
      )}
      <span className="visuallyHidden" role="status">
        {busy ? 'Loading model…' : choice.name + ' selected'}
      </span>
    </div>
  )
}
