import { lazy, Suspense } from 'react'
import { ArrowUpRight } from 'lucide-react'
import counts from './collectionCounts.json'
import { fmt } from './data'
import { pvPaper, solarHome, zenodo } from './expanded'
const Collections = lazy(() => import('./ResearchCollections'))
export function ExtraView({ mode }: { mode: string }) {
  return (
    <Suspense fallback={<p role="status">Loading collection…</p>}>
      <Collections key={mode} mode={mode} />
    </Suspense>
  )
}
export const totalJV = 3 + counts.solarScans + counts.hzbScans
export const totalSeries =
  2259 + counts.openEQE + counts.solarScans + counts.hzbSeries + counts.age + counts.outdoorSeries
const collections = [
  [
    'solar',
    'SolarChemDX',
    fmt(counts.solar) + ' lab records',
    solarHome,
    'KRICT and contributing groups · CC BY 4.0. Selected public recipes and best-cell metrics. ' +
      fmt(counts.solarScans) +
      ' scans from ' +
      fmt(counts.solarSubset) +
      ' records, converted to V and mA/cm².',
  ],
  [
    'tandems',
    'PVData',
    '1,057 tandem rows',
    pvPaper,
    'O’Sullivan et al., University of Oxford. Read directly from the authors’ CSV for research use. Row IDs follow the source order.',
  ],
  [
    'curves/field',
    'HZB',
    fmt(counts.hzbScans) + ' J–V scans',
    'https://doi.org/10.5442/ND000013',
    'Farias-Basulto, Chakar, Erdil et al. · HZB Data Service · CC0 1.0. Original scans, sampled power, daily peak and hourly median series.',
  ],
  ...(counts.age
    ? [
        [
          'curves/accelerated',
          'Hartono',
          fmt(counts.age) + ' cyclic MPPT',
          zenodo(21242242),
          'Hartono et al. · CC BY 4.0. Measured points sampled by light cycle.',
        ],
      ]
    : []),
  ...(counts.t80
    ? [
        [
          'endpoints',
          'SUSTech',
          fmt(counts.t80) + ' outcomes',
          zenodo(22158454),
          'Peng & Kyaw · CC BY 4.0. Perovskite T₈₀ observations and censoring flags.',
        ],
      ]
    : []),
  ...(counts.outdoorSeries
    ? [
        [
          'curves/outdoor',
          'TESTARE',
          '105,147 measurements',
          zenodo(20923161),
          'V. Paraskeva et al. · CC BY 4.0. 105,147 measurements and 754 selected I–V loops.',
        ],
      ]
    : []),
]
export function SourceStrip() {
  return (
    <section className="panel sourceStrip" aria-label="Experimental collections">
      {collections.map(([hash, title, n]) => (
        <a key={hash} href={'#' + hash}>
          <strong>
            {title} <ArrowUpRight size={14} />
          </strong>
          <span>{n}</span>
        </a>
      ))}
    </section>
  )
}
export function CollectionCredits() {
  return (
    <div className="ex-credits">
      <h3>Experimental collections &amp; acknowledgements</h3>
      <p>
        We thank the researchers who shared their measurements and the teams who curated these data.
        Cite the relevant original datasets and papers alongside Atlas.{' '}
        <a href="#download/collections">Download collections and copy citations →</a>
      </p>
      {collections.map(([hash, title, , href, credit]) => (
        <p key={hash}>
          <a href={'#' + hash}>{title}</a> · {credit}{' '}
          <a target="_blank" rel="noreferrer" href={href}>
            Source ↗
          </a>
          {title === 'HZB' && (
            <>
              {' '}
              · <a href="https://doi.org/10.5442/ND000012">ND000012</a> ·{' '}
              <a href="https://doi.org/10.5442/ND000015">ND000015</a>
            </>
          )}
          {title === 'SolarChemDX' && (
            <>
              {' '}
              · <a href="./expanded/solar-notice.json">Group credits</a>
            </>
          )}
          {title === 'Hartono' && counts.v1 > 0 && (
            <>
              {' '}
              · <a href={zenodo(10902908)}>v1</a>
            </>
          )}
        </p>
      ))}
      <p>
        <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> ·{' '}
        <a href="https://creativecommons.org/publicdomain/zero/1.0/">CC0 1.0</a> ·{' '}
        <a href="./expanded/manifest.json" download>
          Download collection manifest
        </a>
      </p>
    </div>
  )
}
