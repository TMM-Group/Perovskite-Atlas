import { useState } from 'react'
import { Dialog } from './ui'
import type { InputSpec, Settings } from './pceModels'
import { SlidersHorizontal, ArrowUpRight } from 'lucide-react'
type Props = {
  spec: InputSpec
  values: Settings
  custom: boolean
  preset?: { id: string; doi: string }
  save: (v: Settings | null) => void
  predict: (v: Settings) => number | null
}
export function ProcessInputs({ spec, values, save, predict, custom, preset }: Props) {
  const [draft, edit] = useState<Settings>()
  const close = () => edit(undefined)
  const x = draft ? predict(draft) : null
  const filled = spec.fields.filter(({ key }) => values[key]).length
  const invalid =
    !!draft &&
    spec.fields.some(({ key, options, low, high }) => {
      if (!draft[key] || options) return false
      const n = Number(draft[key])
      return !Number.isFinite(n) || n < low! || n > high!
    })
  return (
    <>
      <div className="procTrigger">
        <div>
          <b>Device &amp; process settings</b>
          <br />
          {custom ? 'Custom values' : preset ? 'Example · ' + preset.id : 'No stack preset'} · {filled}{' '}
          of {spec.fields.length} set
        </div>
        <button
          type="button"
          onClick={() => edit({ ...values })}
          aria-label="Edit device and process settings"
        >
          <SlidersHorizontal size={15} /> Edit
        </button>
      </div>
      {draft && (
        <Dialog title="Device & process settings" wide close={close}>
          <form
            className="processForm"
            onSubmit={(e) => {
              e.preventDefault()
              if (!invalid) {
                save(draft)
                close()
              }
            }}
          >
            <p>
              {preset && (
                <>
                  The example comes from{' '}
                  <a href={'https://doi.org/' + encodeURI(preset.doi)} target="_blank" rel="noreferrer">
                    {preset.id} <ArrowUpRight size={14} />
                  </a>
                  , a reported device with this stack.{' '}
                </>
              )}
              Leave missing fields blank. For multistep annealing, use the last step. Only common process
              labels are offered.
            </p>
            {['Device dimensions and annealing', 'Materials and deposition'].map((heading, index) => (
              <div key={heading}>
                <h3>{heading}</h3>
                <div className="predictFields">
                  {spec.fields
                    .filter((f) => Boolean(f.options) === !!index)
                    .map(({ key, label, options, unit, low, high }) => {
                      const change = (v: string) => edit({ ...draft, [key]: v })
                      return (
                        <label key={key}>
                          <span>
                            {label}
                            {unit ? ' (' + unit + ')' : ''}
                          </span>
                          {options ? (
                            <select value={draft[key] || ''} onChange={(e) => change(e.target.value)}>
                              <option value="">Unspecified</option>
                              {options.map((v) => (
                                <option key={v} value={v}>
                                  {v.replace(/\b(?:nan|Unknown)\b/gi, 'Unreported')}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type="number"
                              placeholder="Unspecified"
                              step="any"
                              min={low}
                              max={high}
                              value={draft[key] || ''}
                              onChange={(e) => change(e.target.value)}
                            />
                          )}
                        </label>
                      )
                    })}
                </div>
              </div>
            ))}
            <div className="processBar">
              <span aria-live="polite">
                {invalid ? (
                  'Value outside training range'
                ) : x === null ? (
                  'Estimate unavailable'
                ) : (
                  <>
                    Predicted PCE <b>{x.toFixed(2)}%</b>
                  </>
                )}
              </span>
              <div className="labButtons">
                {preset && (
                  <button
                    type="button"
                    className="link"
                    onClick={() => {
                      save(null)
                      close()
                    }}
                  >
                    Restore example
                  </button>
                )}
                <button type="button" className="btn" onClick={() => edit({})}>
                  Clear
                </button>
                <button type="submit" className="btn primary">
                  Apply settings
                </button>
              </div>
            </div>
          </form>
        </Dialog>
      )}
    </>
  )
}
