import { useState } from 'react'
import { ArrowUpRight, Download } from 'lucide-react'
import { File } from './CollectionFile'
import { TracePlot } from './TracePlot'
import {
  candidates,
  fields,
  nextProfile,
  predictionTime,
  survivalCurve,
  type Study,
  type Field,
} from './survival'
import './expanded.css'
import './curves.css'
import './survival.css'

const file = './expanded/survival-model.json'
const names: Record<Field, string> = {
  protocol: 'Test protocol',
  atmosphere: 'Atmosphere',
  encapsulation: 'Encapsulation',
  temperature: 'Temperature (°C)',
}
const fmt = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 })
const credit = 'Adapted from Peng & Kyaw · 10.5281/zenodo.22158454 · CC BY 4.0'

export default function Survival() {
  return <File<Study> url={file}>{(study) => <Calculator study={study} />}</File>
}

function Calculator({ study: s }: { study: Study }) {
  const [profile, pick] = useState(
    () =>
      s.profiles.find(
        (p) =>
          p.protocol === 'MPP or near MPP' &&
          p.temperature === 25 &&
          p.atmosphere === 'Air' &&
          p.encapsulation === 'Encapsulated',
      ) ?? s.profiles[0],
  )
  const [raw, setTime] = useState('1000')
  const hours = predictionTime(raw, s.horizon)
  const curve = survivalCurve(s, profile, hours)
  const mid = fmt(Math.round(curve.median)) + ' h'
  const at = hours === null ? 'selected time' : fmt(hours) + ' h'
  const description = [
    profile.protocol,
    profile.atmosphere,
    profile.encapsulation,
    profile.temperature === null ? 'Temperature unreported' : profile.temperature + ' °C',
  ].join(' · ')
  return (
    <div className="ex-model sv-model">
      <section className="panel ex-head">
        <div className="ex-line">
          <h2>T₈₀ survival prediction</h2>
          <span className="sv-method">Weibull accelerated failure time (AFT) model</span>
        </div>
        <p>
          T₈₀ is the time when efficiency first falls to 80% of its initial value. Estimate the
          probability that a test will pass the selected time without reaching that threshold.
        </p>
        <div className="sv-grid">
          <div className="sv-inputs">
            <h3>Test conditions</h3>
            <div className="sv-controls">
              {fields.map((field) => {
                const values = [
                  ...new Set(candidates(s.profiles, profile, field).map((p) => p[field])),
                ]
                if (field === 'temperature')
                  values.sort((a, b) => Number(a ?? Infinity) - Number(b ?? Infinity))
                return (
                  <label key={field}>
                    {names[field]}
                    <select
                      aria-label={names[field]}
                      value={String(profile[field])}
                      onChange={(e) =>
                        pick(nextProfile(s.profiles, profile, field, e.target.value))
                      }
                    >
                      {values.map((v) => (
                        <option value={String(v)} key={String(v)}>
                          {v ?? 'Unreported'}
                        </option>
                      ))}
                    </select>
                  </label>
                )
              })}
            </div>
            <label>
              Prediction time (h)
              <input
                type="number"
                aria-label="Prediction time (h)"
                min={0}
                max={s.horizon}
                aria-invalid={hours === null}
                step="any"
                value={raw}
                onChange={(e) => setTime(e.target.value)}
              />
            </label>
            {hours === null && <p role="alert">Enter a time from 0 to {fmt(s.horizon)} hours.</p>}
            <p>
              Choices update to match conditions in the training data. This combination appears in{' '}
              <strong>
                {profile.count} {profile.count === 1 ? 'record' : 'records'}
              </strong>{' '}
              from {profile.papers} {profile.papers === 1 ? 'paper' : 'papers'}.
            </p>
            <p className="sv-note">
              <b>Exploratory estimate.</b> The simpler baseline scored better on independent papers.
              The model cannot account for differences in device materials or fabrication.
            </p>
          </div>
          <div className="sv-output" aria-live="polite">
            <div>
              <span>Predicted median T₈₀</span>
              <output aria-label="Median T80">{mid}</output>
            </div>
            <div>
              <span>Probability T₈₀ exceeds {at}</span>
              <output aria-label="Survival probability">
                {curve.probability === null ? '—' : curve.probability.toFixed(1) + '%'}
              </output>
            </div>
          </div>
          <div className="sv-chart">
            <div className="sv-legend">
              <span>Selected conditions</span>
              <span>Baseline</span>
              <span>50% probability</span>
            </div>
            <TracePlot
              key={description + hours}
              filename="atlas-t80-survival"
              creditText={credit}
              title={'Predicted T₈₀ survival · ' + description}
              x={curve.x}
              y={curve.y}
              second={curve.second}
              start={curve.start}
              labels={['Model', 'Baseline']}
              xTitle="Test time (h)"
              yTitle="Probability T₈₀ exceeds test time (%)"
              unit="%"
              xUnit="h"
              threshold={50}
              markers={[{ x: curve.median, y: 50, label: mid }]}
            />
          </div>
        </div>
        <div className="sv-principle">
          <h3>How the prediction works</h3>
          <p>
            The model adds the effects of protocol, temperature, atmosphere and encapsulation on the
            log time scale. These effects stretch or compress a common Weibull survival curve. An
            exact crossing contributes its probability density to the likelihood. A censored test
            contributes the probability of crossing before, after or between its reported bounds.{' '}
            <a href="#download/sources">Methods and sources →</a>
          </p>
        </div>
      </section>
      <Validation study={s} />
    </div>
  )
}

function Validation({ study: s }: { study: Study }) {
  const [cv, independent] = s.metrics
  const g = s.groups
  return (
    <section className="panel ex-head">
      <div className="ex-line">
        <h2>Validation on held-out papers</h2>
        <a href="#endpoints">
          View reported T₈₀ bounds <ArrowUpRight size={15} />
        </a>
      </div>
      <p>
        Lower mean negative log likelihood is better. The baseline fits one Weibull curve without
        test conditions. Adding conditions slightly reduced loss in five-fold validation but
        increased it on {independent.n} independent records from {independent.papers} papers.
      </p>
      <div className="tableScroll">
        <table>
          <thead>
            <tr>
              <th>Evaluation</th>
              <th>Papers</th>
              <th>Records</th>
              <th>Model loss</th>
              <th>Baseline loss</th>
            </tr>
          </thead>
          <tbody>
            {s.metrics.map((r, i) => (
              <tr key={r.label}>
                <td>
                  {i > 1 ? '↳ ' : ''}
                  {r.label}
                </td>
                <td>{r.papers}</td>
                <td>{r.n}</td>
                <td>{r.model.toFixed(3)}</td>
                <td>{r.baseline.toFixed(3)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        Each DOI stayed in a single fold. The calculator uses the {cv.n} development records from{' '}
        {cv.papers} papers. Renewal and External form the independent set. Their records never
        entered training. Compare scores within each row because the types of bounds vary.
      </p>
      <details>
        <summary>How to interpret T₈₀ and the reported bounds</summary>
        <p>
          The median T₈₀ is the time at which the model gives a 50% probability that efficiency has
          yet to fall to 80% of its initial value. The estimate describes a group of tests. It does
          not establish an individual cell’s lifetime or the effect of changing one condition.
        </p>
        <p>
          Across all cohorts, {g.exact_event} tests give an exact crossing time, {g.right_censored}{' '}
          give a lower bound (right-censored), {g.left_censored} give an upper bound
          (left-censored), and {g.interval_event} place the crossing in an interval. Time is
          measured in hours.
        </p>
        <p>
          The model uses a common Weibull shape and regularizes the effects of the test conditions.
          Test protocol groups include electrical bias. MPP means maximum power point. Reported
          temperature ranges use their midpoint. Missing temperatures have a separate indicator. All
          time bounds enter as reported.
        </p>
        <p>
          Published studies vary in measurement schedules and definitions. Censoring is assumed
          independent of the crossing time after accounting for the recorded conditions. Predictions
          can extend beyond follow-up for the selected conditions.
        </p>
      </details>
      <p className="sv-links">
        <a href={file} download>
          <Download size={15} /> Model and validation scores
        </a>
        <a href="https://doi.org/10.5281/zenodo.22158454">Peng &amp; Kyaw (2026) · SUSTech</a>
        <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>
      </p>
    </section>
  )
}
