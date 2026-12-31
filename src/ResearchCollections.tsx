import { useEffect, useState } from 'react'
import { File } from './CollectionFile'
import { Browser, External, Facts, Numbers, Traces } from './CollectionBrowser'
import {
  type Series,
  type Point,
  type Solar,
  type Field,
  type Tandem,
  type Age,
  type Endpoint,
  parsePV,
  pvUrl,
  pvPaper,
  scanValues,
  solarHome,
  zenodo,
  paperLink,
  boundLabel,
  evidence,
} from './expanded'
import { fmt, median } from './data'
import { Formula } from './ui'

const root = './expanded/'
const solarCredit =
  'KRICT SolarChemDX and contributing research groups · ' +
  solarHome +
  ' · CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ · Atlas public subset, selected recipe fields and scan unit conversion.'
const tandemCredit =
  'J. O’Sullivan et al., Nature Reviews Physics 8, 344–364 (2026) · ' +
  pvPaper +
  ' · PVData, University of Oxford. Research use. Atlas selects and labels fields from the original table.'
const pvHome = 'https://johnosullivan887.github.io/pvdata/'
const cc = 'https://creativecommons.org/licenses/by/4.0/'
const nice = (n?: number | null) => (n == null ? '—' : Number(n.toFixed(3)))
function Tandems() {
  const [rows, load] = useState<Tandem[]>(),
    [err, fail] = useState(false),
    [n, retry] = useState(0)
  useEffect(() => {
    const c = new AbortController()
    async function request() {
      for (const url of [
        pvUrl,
        'https://raw.githubusercontent.com/johnosullivan887/pvdata/e67cd3a00fdb45235dd257d93516e04ba7c9717a/data/tandem.csv',
      ]) {
        const controller = new AbortController()
        const abort = () => controller.abort()
        c.signal.addEventListener('abort', abort, { once: true })
        const timer = setTimeout(abort, 15000)
        try {
          const r = await fetch(url, {
            signal: controller.signal,
            referrerPolicy: 'no-referrer',
            credentials: 'omit',
          })
          if (!r.ok) continue
          const parsed = parsePV(await r.text())
          if (!c.signal.aborted) load(parsed)
          return
        } catch {
          if (c.signal.aborted) return
        } finally {
          clearTimeout(timer)
          c.signal.removeEventListener('abort', abort)
        }
      }
      if (!c.signal.aborted) fail(true)
    }
    void request()
    return () => c.abort()
  }, [n])
  if (!rows)
    return (
      <div className="panel ex-head">
        <h2>Perovskite / silicon tandems</h2>
        {err ? (
          <>
            <p role="alert">
              Could not read the Oxford table. Retry the connection or open the original{' '}
              <a href={pvUrl}>tandem.csv</a> here.
            </p>
            <div className="ex-filter">
              <button
                className="btn"
                onClick={() => {
                  fail(false)
                  retry(n + 1)
                }}
              >
                Retry
              </button>
              <input
                type="file"
                aria-label="Open PVData CSV"
                accept=".csv"
                onChange={async (e) => {
                  const f = e.target.files?.[0]
                  if (!f) return
                  try {
                    load(parsePV(await f.text()))
                  } catch {
                    e.target.value = ''
                    fail(true)
                  }
                }}
              />
            </div>
          </>
        ) : (
          <p role="status">Reading tandem.csv from Oxford PVData…</p>
        )}
      </div>
    )
  return (
    <Browser<Tandem>
      data={rows}
      id="PVData"
      name="Perovskite / silicon tandems"
      source={pvHome}
      credit={tandemCredit}
      intro={
        <>
          Oxford PVData · Separate rows can describe different scans or controls from the same paper.{' '}
          <External href={pvPaper}>O’Sullivan et al.</External>
        </>
      }
      columns={[
        ['Record', (r) => r.id],
        ['Author', (r) => r.author],
        ['Year', (r) => r.year],
        ['Si cell', (r) => r.cell],
        ['Polarity', (r) => r.polarity],
        ['Front TCO', (r) => r.tco],
        ['PCE (%)', (r) => r.pce],
        ['Scan', (r) => r.scan],
        ['Certified', (r) => r.certified],
        ['Publication', (r) => r.url],
        ['Highlight', (r) => r.highlight],
      ]}
      filters={[
        ['Si technology', (r) => r.cell],
        ['Top polarity', (r) => r.polarity],
        ['Year', (r) => r.year],
        ['Certification', (r) => r.certified],
        ['Stability', (r) => (r.stability ? 'Result reported' : 'No result')],
      ]}
      search={(r) => r.url + ' ' + r.highlight}
      summary={(rs) => (
        <>
          {' '}
          · {new Set(rs.map((r) => r.url).filter(Boolean)).size} references ·{' '}
          {rs.filter((r) => r.stability).length} stability results
        </>
      )}
      detail={(r, rs) => (
        <>
          <Numbers
            items={[
              ['Tandem PCE (%)', r.pce],
              [
                'Median of selection (%)',
                nice(median(rs.flatMap((x) => (x.pce == null ? [] : [x.pce])))),
              ],
              ['Certification flag', r.certified],
              ['Measurement', r.scan],
            ]}
          />
          <div className="ex-grid">
            <div>
              <div className="ex-tandem">
                <div>
                  <strong>Perovskite</strong> {r.polarity} · {r.tco}
                </div>
                <div>{r.info['Inter-layer'] || r.info.interconnection}</div>
                <div>
                  <strong>Silicon</strong> {r.cell}
                </div>
              </div>
              {r.url && (
                <External href={r.url}>
                  {r.author} · {r.year}
                </External>
              )}
              <p>{r.highlight}</p>
              {r.stability && (
                <p>
                  <b>Stability</b>　{r.stability}
                </p>
              )}
            </div>
            <Facts info={r.info} limit={8} />
          </div>
        </>
      )}
    />
  )
}

type Scans = { id: string; scans: { label: string; points: Point[] }[] }[]
function SolarDevices({ curves }: { curves: boolean }) {
  return (
    <File<Solar[]> url={root + 'solar.json.gz'}>
      {(data) => (
        <Browser<Solar>
          name={curves ? 'SolarChemDX · J–V scans' : 'SolarChemDX · laboratory records'}
          id="SolarChemDX"
          data={curves ? data.filter((r) => r.count) : data}
          source={solarHome}
          credit={solarCredit}
          intro={
            <>
              Public device recipes and best-cell results from KRICT. The scan count covers the Atlas
              selection only.{' '}
              {curves ? (
                <a href="#solar">All lab devices</a>
              ) : (
                <a href="#curves/solar">Only devices with scans</a>
              )}
            </>
          }
          columns={[
            ['Device', (r) => r.id],
            ['Group', (r) => r.group],
            ['Architecture', (r) => r.info.Architecture],
            ['Absorber', (r) => r.info.Absorber],
            ['PCE (%)', (r) => r.pce],
            ['Voc (V)', (r) => r.voc],
            ['Jsc (mA/cm²)', (r) => r.jsc],
            ['FF (%)', (r) => r.ff],
            ['J–V scans', (r) => r.count],
          ]}
          filters={[
            ['Research group', (r) => r.group],
            ['Architecture', (r) => r.info.Architecture],
            ['Device type', (r) => r.info['Device type']],
            ...(!curves
              ? [
                  ['Scan coverage', (r: Solar) => (r.count ? 'In Atlas' : 'Summary only')] as [
                    string,
                    (r: Solar) => string,
                  ],
                ]
              : []),
          ]}
          summary={(rs) => <> · {fmt(rs.reduce((n, r) => n + r.count, 0))} J–V scans</>}
          detail={(r) => (
            <>
              <Numbers
                items={[
                  ['Best PCE (%)', nice(r.pce)],
                  ['Voc (V)', nice(r.voc)],
                  ['Jsc (mA/cm²)', nice(r.jsc)],
                  ['Fill factor (%)', nice(r.ff)],
                ]}
              />
              <div className="ex-grid">
                <div>
                  {r.chunk && r.count ? (
                    <File<Scans> url={root + r.chunk}>
                      {(pack) => (
                        <Traces
                          id={r.id}
                          credit={
                            solarCredit + ' Group ' + r.group + ' · ' + solarHome + 'device/' + r.id
                          }
                          short={'SolarChemDX · ' + r.group + ' · CC BY 4.0 · solar.chemdx.org'}
                          traces={(pack.find((v) => v.id === r.id)?.scans || []).map((s) => ({
                            ...s,
                            x: 'Voltage (V)',
                            y: 'Current density (mA/cm²)',
                          }))}
                        />
                      )}
                    </File>
                  ) : (
                    <>
                      <h3>Layer recipe</h3>
                      <div className="ex-layers">
                        {(r.info.Architecture === 'p-i-n'
                          ? ['Substrate', 'HTL', 'Absorber', 'ETL', 'Electrode']
                          : ['Substrate', 'ETL', 'Absorber', 'HTL', 'Electrode']
                        )
                          .filter((k) => r.info[k])
                          .map((k) => (
                            <div key={k}>
                              <span>{k}</span>
                              <strong>
                                {k === 'Absorber' ? r.info[k] : <Formula v={String(r.info[k])} />}
                              </strong>
                            </div>
                          ))}
                      </div>
                      <p>
                        Atlas holds a summary for this device. Check its source record for individual
                        scans.
                      </p>
                    </>
                  )}
                </div>
                <div>
                  <External href={solarHome + 'device/' + encodeURIComponent(r.id)}>
                    {r.group} · {r.id}
                  </External>
                  <Facts info={r.info} limit={10} />
                </div>
              </div>
            </>
          )}
        />
      )}
    </File>
  )
}
const fieldCredit =
  'Helmholtz-Zentrum Berlin · Farias-Basulto et al., Chakar et al., Erdil et al. and collaborators · HZB Data Service · CC0 1.0 · Atlas preserves sweep order and summarizes monitoring data by time interval.'
const testareCredit =
  'V. Paraskeva et al. · TESTARE · ' +
  zenodo(20923161) +
  ' · CC BY 4.0 ' +
  cc +
  ' · Original Pmax, irradiance, daily summaries and selected I–V loops.'
function Outdoor() {
  return (
    <File<Field[]> url={root + 'outdoor.json.gz'}>
      {(data) => (
        <Browser<Field>
          name="TESTARE · outdoor modules"
          data={data}
          id="TESTARE"
          initial={location.hash.split('/')[2]}
          credit={testareCredit}
          source={zenodo(20923161)}
          intro={
            <>
              Nicosia, Cyprus · 105,147 intermittent measurements across four logger IDs. Each row
              covers one year of a module’s history. The archive extends beyond the paper’s two-year
              analysis. <a href="#ageing/outdoor">Weekly power forecast</a>
            </>
          }
          filters={[
            ['Module', (r) => r.info.Module],
            ['Year', (r) => r.info.Year],
          ]}
          columns={[
            ['Series', (r) => r.id],
            ['Module', (r) => r.info.Module],
            ['Year', (r) => r.info.Year],
            ['Logged days', (r) => r.info['Days logged']],
            ['Measurements', (r) => r.info['Logged scans']],
            ['I–V loops', (r) => r.ivCount],
          ]}
          summary={(rs) => (
            <>
              {' '}
              · {fmt(rs.reduce((n, r) => n + Number(r.info['Logged scans']), 0))} measurements ·{' '}
              {fmt(rs.reduce((n, r) => n + r.ivCount, 0))} complete loops
            </>
          )}
          detail={(r) => (
            <div className="ex-grid">
              <File<Record<string, Series[]>> url={root + r.chunk}>
                {(pack) => (
                  <Traces
                    id={r.id}
                    traces={pack[r.id]}
                    credit={testareCredit + ' ' + r.label}
                    short="Paraskeva et al. · 10.5281/zenodo.20923161 · CC BY 4.0"
                  />
                )}
              </File>
              <div>
                <h3>{r.label}</h3>
                <External href="https://doi.org/10.1021/acsenergylett.4c01943">
                  Outdoor monitoring protocol
                </External>
                <Facts info={r.info} limit={10} />
              </div>
            </div>
          )}
        />
      )}
    </File>
  )
}
function Degradation({ series }: { series: Series[] }) {
  const [direction, set] = useState('forward')
  const scans = series.filter((t) => t.label.startsWith('J–V ·') && t.label.endsWith(' · ' + direction))
  if (scans.length < 2) return null
  const first = scans[0],
    last = scans.at(-1)!
  const start = scanValues(first.points),
    end = scanValues(last.points)
  return (
    <div className="ex-degrade">
      <div className="ex-line">
        <h3>Changes during ageing</h3>
        <select aria-label="Scan direction" value={direction} onChange={(e) => set(e.target.value)}>
          <option value="forward">Forward</option>
          <option value="reverse">Reverse</option>
        </select>
      </div>
      {start && end ? (
        <div className="tableScroll">
          <table>
            <thead>
              <tr>
                <th>Metric</th>
                <th>{first.label.split(' · ')[1]}</th>
                <th>{last.label.split(' · ')[1]}</th>
                <th>Change</th>
              </tr>
            </thead>
            <tbody>
              {['Voc (V)', '|Jsc| (mA/cm²)', 'Fill factor (%)', 'Peak (mW/cm²)'].map((label, i) => (
                <tr key={label}>
                  <td>{label}</td>
                  <td>{start[i].toFixed(3)}</td>
                  <td>{end[i].toFixed(3)}</td>
                  <td>{(100 * (end[i] / start[i] - 1)).toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>One scan lacks usable intercepts or a physical power maximum. No comparison is shown.</p>
      )}
      <p>
        Atlas interpolates intercepts and uses the largest measured power within the generation range.
        Compare voltage, current and fill factor before attributing a loss to a mechanism.{' '}
        <External href="https://data.helmholtz-berlin.de/pub/ND000015">
          Spatial PL measurements
        </External>
      </p>
    </div>
  )
}
function FieldLab({ ivOnly }: { ivOnly: boolean }) {
  return (
    <File<Field[]> url={root + 'field.json.gz'}>
      {(data) => (
        <Browser<Field>
          name={ivOnly ? 'HZB · J–V scans during ageing' : 'HZB · ageing and outdoor operation'}
          data={ivOnly ? data.filter((r) => r.ivCount) : data}
          id="HZB"
          credit={
            fieldCredit +
            ' https://doi.org/10.5442/ND000012 · https://doi.org/10.5442/ND000013 · https://doi.org/10.5442/ND000015'
          }
          source="https://data.helmholtz-berlin.de/pub/ND000013"
          intro={
            <>
              Compare ageing scans with monitored operation. Groups can represent a sample under one
              condition or a shared weather record. Scan direction and dark measurements follow the
              source.
            </>
          }
          columns={[
            ['Group', (r) => r.id],
            ['Archive', (r) => r.source],
            ['Test', (r) => r.label],
            ['I–V scans', (r) => r.ivCount],
            ['All series', (r) => r.count],
          ]}
          filters={[
            ['Archive', (r) => r.source],
            [
              'Environment',
              (r) =>
                r.id.includes('indoor') ? 'Indoor' : r.id.includes('weather') ? 'Weather' : 'Outdoor',
            ],
            ['Temperature', (r) => r.label.match(/\d+ °C/)?.[0]],
            ['Measurement', (r) => (r.ivCount ? 'Includes I–V' : 'Monitoring only')],
          ]}
          summary={(rs) => <> · {fmt(rs.reduce((n, r) => n + r.ivCount, 0))} J–V scans</>}
          detail={(r) => (
            <div className="ex-grid">
              <File<Record<string, Series[]>> url={root + r.chunk}>
                {(pack) => (
                  <div>
                    <Traces
                      id={r.id}
                      traces={ivOnly ? pack[r.id].filter((t) => t.label.startsWith('J–V')) : pack[r.id]}
                      credit={fieldCredit + ' https://doi.org/10.5442/' + r.source + ' · ' + r.label}
                      short={'HZB · 10.5442/' + r.source + ' · CC0 1.0'}
                    />
                    <Degradation series={pack[r.id]} />
                  </div>
                )}
              </File>
              <div>
                <h3>{r.label}</h3>
                <External href={'https://data.helmholtz-berlin.de/pub/' + r.source}>
                  {r.source} · HZB Data Service
                </External>
                <Facts info={r.info} limit={10} />
              </div>
            </div>
          )}
        />
      )}
    </File>
  )
}
const lifeCredit =
  'Hartono et al. · Accelerated Perovskite Solar Cells Ageing Dataset · CC BY 4.0 ' +
  cc +
  ' · Atlas sampled measured points, preserving cycling gaps.'
function Accelerated() {
  return (
    <File<Age[]> url={root + 'life-mppt.json.gz'}>
      {(data) => (
        <Browser<Age>
          data={data}
          id="accelerated"
          initial={location.hash.split('/')[2]}
          name="Accelerated ageing"
          source={zenodo(21242242)}
          credit={lifeCredit + ' ' + zenodo(10902908) + ' · ' + zenodo(21242242)}
          intro={
            <>
              Inspect cyclic MPPT efficiency at the recorded test temperature. Gaps separate light
              cycles. <a href="#ageing">Compare cycle 10 predictions</a> or try the separate{' '}
              <a href="#retention">150 h retention model</a>.
            </>
          }
          filters={[
            ['Temperature', (r) => r.temperature + ' °C'],
            ['Hole contact', (r) => r.layer],
            ['Archive', (r) => r.version],
          ]}
          columns={[
            ['Trace', (r) => r.id],
            ['Archive', (r) => r.version],
            ['Contact', (r) => r.layer],
            ['Temperature (°C)', (r) => r.temperature],
            ['Last reading (h)', (r) => nice(r.duration)],
            ['Plot points', (r) => r.count],
          ]}
          detail={(r) => {
            const source = zenodo(r.version === 'v1' ? 10902908 : 21242242)
            return (
              <div className="ex-grid">
                <File<Record<string, Point[]>> url={root + r.chunk}>
                  {(pack) => (
                    <Traces
                      id={r.id}
                      credit={lifeCredit + ' ' + source}
                      short={'Hartono et al. · ' + source.slice(16) + ' · CC BY 4.0'}
                      traces={[
                        {
                          label: r.layer + ' · ' + r.temperature + ' °C',
                          x: 'Elapsed time (h)',
                          y: 'MPPT efficiency (%)',
                          points: pack[r.id],
                          gap: r.gap,
                        },
                      ]}
                    />
                  )}
                </File>
                <div>
                  <h3>
                    {r.layer} · {r.temperature} °C
                  </h3>
                  <External href={source}>Hartono et al. · {r.version}</External>
                  <File<{ predictions: { id: string; observed: number }[] }>
                    url={root + 'life-model.json'}
                  >
                    {(s) => (
                      <p>
                        Measured cycle 10 retention ·{' '}
                        <b>{s.predictions.find((t) => t.id === r.id)?.observed.toFixed(2)}%</b> of cycle
                        1 PCE. <a href={'#ageing/' + r.id}>Compare with a held-out prediction →</a>
                      </p>
                    )}
                  </File>
                  <Facts info={r.info} />
                </div>
              </div>
            )
          }}
        />
      )}
    </File>
  )
}
const sustechCredit =
  'X. Peng & A. K. K. Kyaw · Southern University of Science and Technology · ' +
  zenodo(22158454) +
  ' · CC BY 4.0 ' +
  cc +
  ' · Perovskite endpoints selected by Atlas.'
function Bounds({ rows }: { rows: Endpoint[] }) {
  const [time, set] = useState(1000)
  const { above, reached, ambiguous } = evidence(rows, time),
    pct = (n: number) => (n * 100) / rows.length
  return (
    <div className="ex-bounds">
      <h3>Time to 80% efficiency · filtered records</h3>
      <label>
        At{' '}
        <select aria-label="Reference time" value={time} onChange={(e) => set(+e.target.value)}>
          {[100, 250, 500, 1000, 2000, 5000, 10000].map((h) => (
            <option key={h} value={h}>
              {fmt(h)} h
            </option>
          ))}
        </select>
      </label>
      <div className="ex-range" aria-hidden="true">
        {[above, ambiguous, reached].map((n, i) => (
          <span key={i} style={{ width: pct(n) + '%' }} />
        ))}
      </div>
      {['T₈₀ later than this time', 'Uncertain at this time', 'T₈₀ reached by this time'].map(
        (l, i) => (
          <div key={l} className="ex-key">
            <i />
            <span>{l}</span>
            <b>{fmt([above, ambiguous, reached][i])}</b>
          </div>
        ),
      )}
      <p>
        The bounds leave {pct(above).toFixed(1)}–{pct(above + ambiguous).toFixed(1)}% of the selection
        potentially above 80% at {fmt(time)} h. Protocols differ. This range reflects censoring within
        the selected sample.
      </p>
    </div>
  )
}
function Endpoints() {
  const outcome = (r: Endpoint) =>
    ({
      left_censored: 'Left-censored',
      right_censored: 'Right-censored',
      interval_event: 'Interval',
      exact_event: 'Exact',
    })[r.status]
  return (
    <File<Endpoint[]> url={root + 'life-t80.json.gz'}>
      {(data) => (
        <Browser<Endpoint>
          data={data}
          name="SUSTech · T₈₀ evidence"
          source={zenodo(22158454)}
          credit={sustechCredit}
          id="SUSTech"
          intro={
            <>
              Right-censored tests give a lower bound on T₈₀. Left-censored tests give an upper bound.
              An interval brackets the crossing between two measurements.{' '}
              <a href="#survival">Predict T₈₀ from test conditions →</a>
            </>
          }
          filters={[
            ['Cohort', (r) => r.cohort],
            ['Observation', outcome],
            ['Test mode', (r) => String(r.info['Test mode'] || '').replaceAll('_', ' ')],
            ['Protocol', (r) => r.info['Protocol standard']],
          ]}
          columns={[
            ['Record', (r) => r.id],
            ['Cohort', (r) => r.cohort],
            ['Time (h)', boundLabel],
            ['Lower (h)', (r) => r.lower],
            ['Upper (h)', (r) => r.upper],
            ['Outcome', outcome],
            ['Source DOI', (r) => r.doi],
          ]}
          summary={(rs) => <> · {new Set(rs.map((r) => r.doi)).size} papers</>}
          detail={(r, rs) => (
            <>
              <Numbers
                items={['Exact', 'Interval', 'Left-censored', 'Right-censored'].map((label) => [
                  label,
                  rs.filter((a) => outcome(a) === label).length,
                ])}
              />
              <div className="ex-grid">
                <Bounds rows={rs} />
                <div>
                  <h3>
                    {boundLabel(r)} h · {outcome(r)}
                  </h3>
                  {paperLink(r.doi) && <External href={paperLink(r.doi)}>{r.doi}</External>}
                  <Facts info={r.info} />
                </div>
              </div>
            </>
          )}
        />
      )}
    </File>
  )
}
export default function ResearchCollections({ mode }: { mode: string }) {
  if (mode === 'tandems') return <Tandems />
  if (mode === 'outdoor') return <Outdoor />
  if (mode === 'field' || mode === 'hzb-jv') return <FieldLab ivOnly={mode === 'hzb-jv'} />
  if (mode === 'accelerated') return <Accelerated />
  if (mode === 'endpoints') return <Endpoints />
  return <SolarDevices curves={mode === 'scans'} />
}
