import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Download, Files } from 'lucide-react'
import { fmt } from './data'
import counts from './collectionCounts.json'
import { pvPaper, pvUrl, solarHome, zenodo } from './expanded'
import { atlasHome, atlasName } from './site'
import { CopyButton } from './ui'
import './collectionDownloads.css'

type Source = {
  key: string
  title: string
  view: string
  scope: string
  credit: string
  citation: string
  license: keyof typeof terms
  references: [string, string][]
  index: string
  chunks?: string
  notice?: string
  models?: [string, string][]
}
type Entry = {
  path: string
  sha256: string
  bytes: number
  rawSha256?: string
  sourceSha256?: string
  sourceBytes?: number
}
type Manifest = { snapshot: string; documentation: string; dataFiles: Entry[] }
type Progress = { key: string; message: string; failed?: boolean }

const base = './expanded/'
const terms = {
  'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/',
  'CC0 1.0': 'https://creativecommons.org/publicdomain/zero/1.0/',
}
const collections: Source[] = [
  {
    key: 'solar',
    title: 'SolarChemDX',
    view: '#solar',
    scope:
      fmt(counts.solar) +
      ' records and ' +
      fmt(counts.solarScans) +
      ' J–V scans from ' +
      fmt(counts.solarSubset) +
      ' selected records.',
    citation:
      'Korea Research Institute of Chemical Technology (KRICT) and contributing groups. SolarChemDX. ' +
      solarHome +
      ' Contributors retain ownership. Cite the original groups listed with each record.',
    credit: 'Credit KRICT and the original contributing groups.',
    license: 'CC BY 4.0',
    references: [
      ['SolarChemDX', solarHome],
      ['Group credits', base + 'solar-notice.json'],
    ],
    index: 'solar.json.gz',
    chunks: 'solar',
    notice: 'solar-notice.json',
  },
  {
    key: 'field',
    title: 'HZB Data Service',
    view: '#curves/field',
    scope: fmt(counts.hzbScans) + ' J–V scans, monitoring data and time series summaries.',
    citation: [
      'G. A. Farias-Basulto et al. (2025). Perovskite-CIGS and CIGS reference solar cells data measured outdoors through MPP-tracking, Berlin 2023. HZB Data Service. https://doi.org/10.5442/ND000012',
      'J. Chakar et al. (2025). Bridging Indoor and Outdoor Perovskite Degradation Using Physics Modeling and Bayesian Analysis. HZB Data Service. https://doi.org/10.5442/ND000013',
      'U. Erdil et al. (2026). Accelerated Aging Replicates Spatially Non-Uniform Degradation Modes Observed in Outdoor-Aged Perovskite Solar Cells. HZB Data Service. https://doi.org/10.5442/ND000015',
    ].join('\n'),
    credit: 'Farias-Basulto et al., Chakar et al. and Erdil et al.',
    license: 'CC0 1.0',
    references: [
      ['ND000012', 'https://doi.org/10.5442/ND000012'],
      ['ND000013', 'https://doi.org/10.5442/ND000013'],
      ['ND000015', 'https://doi.org/10.5442/ND000015'],
    ],
    index: 'field.json.gz',
    chunks: 'field',
  },
  {
    key: 'life',
    title: 'Hartono · Accelerated ageing',
    view: '#curves/accelerated',
    scope:
      fmt(counts.age) +
      ' cyclic MPPT traces at 25–65 °C. Plot samples preserve light segments and extrema.',
    citation:
      'N. T. P. Hartono et al. Accelerated Perovskite Solar Cells Ageing Dataset. Zenodo. v1 (2024) ' +
      zenodo(10902908) +
      ' and v2 (2026) ' +
      zenodo(21242242),
    credit: 'N. T. P. Hartono et al., Zenodo (2024, 2026).',
    license: 'CC BY 4.0',
    references: [
      ['v1 · 10902908', zenodo(10902908)],
      ['v2 · 21242242', zenodo(21242242)],
    ],
    index: 'life-mppt.json.gz',
    chunks: 'life',
    notice: 'life-mppt-notice.json',
    models: [
      ['Cycle 10 models', 'cycle-models.json.gz'],
      ['Inputs and ridge fit', 'life-model.json'],
    ],
  },
  {
    key: 'outdoor',
    title: 'TESTARE · Outdoor modules',
    view: '#curves/outdoor',
    scope: '105,147 power and irradiance measurements with 754 selected I–V loops.',
    citation:
      'V. Paraskeva et al. (2026). Data for Diurnal Changes and Machine Learning Analysis of Perovskite Modules Based on Two Years of Outdoor Monitoring. TESTARE, Zenodo. ' +
      zenodo(20923161) +
      '\nAssociated study https://doi.org/10.1021/acsenergylett.4c01943',
    credit: 'V. Paraskeva et al., TESTARE (2026).',
    license: 'CC BY 4.0',
    references: [
      ['Zenodo 20923161', zenodo(20923161)],
      ['Study', 'https://doi.org/10.1021/acsenergylett.4c01943'],
    ],
    index: 'outdoor.json.gz',
    chunks: 'outdoor',
    models: [['Weekly power benchmark', 'outdoor-model.json']],
  },
  {
    key: 't80',
    title: 'SUSTech · T₈₀ evidence',
    view: '#endpoints',
    scope:
      fmt(counts.t80) +
      ' perovskite outcomes from 127 papers, including exact times and censoring bounds.',
    citation:
      'X. Peng and A. K. K. Kyaw (2026). Evidence-pipeline benchmark for literature-trained perovskite solar-cell stability prediction, v2.1.0. Zenodo. ' +
      zenodo(22158454),
    credit: 'X. Peng and A. K. K. Kyaw, SUSTech (2026). Cite the original studies you use.',
    license: 'CC BY 4.0',
    references: [['Zenodo 22158454', zenodo(22158454)]],
    index: 'life-t80.json.gz',
    notice: 'life-t80-notice.json',
    models: [['Survival model', 'survival-model.json']],
  },
]

const pvCitation =
  'J. O’Sullivan, M. Wright, B. V. Stefani et al. (2026). Transparent conducting electrodes for perovskite–silicon tandem solar cells. Nature Reviews Physics 8, 344–364. ' +
  pvPaper +
  '\nOxford PVData, tandem table. ' +
  pvUrl +
  '\nResearch use under the authors’ terms at https://johnosullivan887.github.io/pvdata/'

function citation(source: Source) {
  return [
    source.citation,
    source.license + ' ' + terms[source.license],
    'Processed selection and derived data from ' + atlasName + ', TMM Group. ' + atlasHome,
  ].join('\n')
}

async function read(url: string, signal: AbortSignal): Promise<Uint8Array<ArrayBuffer>> {
  const result = await fetch(url, { signal, cache: 'no-cache' })
  if (!result.ok) throw Error('Download unavailable')
  return new Uint8Array(await result.arrayBuffer())
}

async function sha256(bytes: Uint8Array<ArrayBuffer>) {
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(hash), (v) => v.toString(16).padStart(2, '0')).join('')
}

async function verifiedFile(file: Entry, signal: AbortSignal) {
  let bytes = await read(base + file.path, signal)
  const digest = await sha256(bytes)
  // Some hosts set Content-Encoding: gzip for the .gz file itself.
  // Fetch then returns decoded JSON. Verify those bytes independently
  // before reapplying gzip, and retain both checksums in the package.
  if (file.path.endsWith('.gz') && digest === file.rawSha256) {
    bytes =
      typeof CompressionStream === 'function'
        ? new Uint8Array(
            await new Response(
              new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip')),
            ).arrayBuffer(),
          )
        : new Uint8Array((await import('fflate')).gzipSync(bytes, { level: 3, mtime: 0 }))
    file.sourceSha256 = file.sha256
    file.sourceBytes = file.bytes
    file.sha256 = await sha256(bytes)
    file.bytes = bytes.length
  } else if (bytes.length !== file.bytes || digest !== file.sha256) {
    throw Error('Checksum mismatch')
  }
  return bytes
}

// Keep original compressed files and relative chunk paths so consumers can
// resolve row.chunk directly against the unpacked index directory.
async function packageSource(source: Source, signal: AbortSignal, progress: (message: string) => void) {
  const decoder = new TextDecoder()
  const [{ zipSync, gunzipSync }, raw, notices] = await Promise.all([
    import('fflate'),
    read(base + 'manifest.json', signal),
    read('./notices.txt', signal),
  ])
  const inventory: Manifest = JSON.parse(decoder.decode(raw))
  const required = [source.index, ...(source.models ?? []).map(([, name]) => name)]
  if (source.notice) required.push(source.notice)
  const files = inventory.dataFiles.filter(
    ({ path }) =>
      required.includes(path) ||
      (source.chunks &&
        path.startsWith(source.chunks + '/') &&
        /^[\w-]+\/[\w-]+\.json\.gz$/.test(path)) ||
      (source.key === 'outdoor' && /^outdoor-models?\.json(\.gz)?$/.test(path)),
  )
  const paths = new Set(files.map((f) => f.path))
  if (paths.size !== files.length || required.some((p) => !paths.has(p))) {
    throw Error('Incomplete file inventory')
  }
  const contents: Record<string, Uint8Array> = { 'notices.txt': notices }
  let completed = 0
  // Limit simultaneous requests on mobile connections.
  for (let i = 0; i < files.length; i += 4) {
    await Promise.all(
      files.slice(i, i + 4).map(async (file) => {
        contents[file.path] = await verifiedFile(file, signal)
        progress('Verified ' + ++completed + ' of ' + files.length + ' files')
      }),
    )
  }
  if (source.chunks) {
    const rows: { chunk?: string }[] = JSON.parse(decoder.decode(gunzipSync(contents[source.index])))
    const chunks = new Set(rows.map((r) => r.chunk).filter(Boolean))
    if (!chunks.size || rows.some((r) => r.chunk && !paths.has(r.chunk))) {
      throw Error('Missing measurement files')
    }
  }
  const manifest = {
    collection: source.title,
    atlas: atlasName,
    snapshot: inventory.snapshot,
    documentation: inventory.documentation,
    scope: source.scope,
    credit: source.credit,
    citation: citation(source),
    license: terms[source.license],
    references: source.references.map(([label, url]) => ({
      label,
      url: url.startsWith(base) ? url.slice(base.length) : url,
    })),
    index: source.index,
    terms: 'notices.txt',
    dataFiles: [
      ...files,
      { path: 'notices.txt', bytes: notices.length, sha256: await sha256(notices) },
    ],
  }
  contents['manifest.json'] = new TextEncoder().encode(JSON.stringify(manifest, null, 2) + '\n')
  progress('Packing ZIP…')
  // Most input files already use gzip. Store their bytes unchanged in the ZIP.
  const zip = zipSync(contents, { level: 0 })
  return new Blob([new Uint8Array(zip)], { type: 'application/zip' })
}

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}

function Ref({ label, href }: { label: string; href: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {label}
      <ArrowUpRight size={12} aria-hidden="true" />
    </a>
  )
}

export default function CollectionDownloads() {
  const [state, setState] = useState<Progress | null>(null)
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  const [busy, setBusy] = useState(false)
  async function start(source?: Source, modelFile?: string) {
    if (controller.current) return
    const operation = new AbortController()
    controller.current = operation
    setBusy(true)
    const key = source?.key ?? 'pvdata'
    const progress = (message: string) => {
      if (!operation.signal.aborted) setState({ key, message })
    }
    progress(source ? 'Reading file list…' : 'Fetching the original CSV…')
    try {
      if (source && modelFile) {
        const raw = await read(base + 'manifest.json', operation.signal)
        const inventory: Manifest = JSON.parse(new TextDecoder().decode(raw))
        const entry = inventory.dataFiles.find((file) => file.path === modelFile)
        if (!entry) throw Error('Missing model')
        const bytes = await verifiedFile(entry, operation.signal)
        const type = modelFile.endsWith('.gz') ? 'application/gzip' : 'application/json'
        if (!operation.signal.aborted) save(new Blob([bytes], { type }), modelFile)
      } else if (source) {
        const blob = await packageSource(source, operation.signal, progress)
        if (!operation.signal.aborted) save(blob, 'perovskite-atlas-' + source.key + '.zip')
      } else {
        // Fetch the live PVData table only on request, preserving every byte.
        const data = await read(pvUrl, operation.signal)
        if (!new TextDecoder().decode(data.slice(0, 100)).startsWith('Author,Reference,')) {
          throw Error('Unexpected CSV response')
        }
        if (!operation.signal.aborted) save(new Blob([data], { type: 'text/csv' }), 'tandem.csv')
      }
      progress('Download started.')
    } catch {
      if (!operation.signal.aborted) {
        operation.abort()
        setState({
          key,
          failed: true,
          message: source
            ? 'Could not verify all files. Retry or use the source links.'
            : 'Could not fetch the live table. Use the original CSV link.',
        })
      }
    } finally {
      controller.current = null
      setBusy(false)
    }
  }
  function action(key: string, title: string) {
    const selected = state?.key === key
    const csv = key === 'pvdata'
    return (
      <div className="collection-action">
        <button
          type="button"
          className="dlFile"
          data-collection-download={key}
          disabled={busy}
          aria-label={'Download ' + title + (csv ? ' original CSV' : ' ZIP')}
          onClick={() => void start(collections.find((s) => s.key === key))}
        >
          <Download size={15} aria-hidden="true" /> {csv ? 'CSV' : 'ZIP'}
        </button>
        {selected && busy && (
          <button
            type="button"
            className="link"
            onClick={() => {
              controller.current?.abort()
              setState(null)
            }}
          >
            Cancel
          </button>
        )}
      </div>
    )
  }
  function result(key: string) {
    if (!state || state.key !== key) return null
    return (
      <p role={state.failed ? 'alert' : 'status'} className="collection-status">
        {state.message}
        {state.failed && key === 'pvdata' && (
          <>
            {' '}
            <Ref href={pvUrl} label="Original CSV" />
          </>
        )}
      </p>
    )
  }
  return (
    <section
      className="ex-download"
      id="sources/collections"
      tabIndex={-1}
      aria-labelledby="collection-download-title"
    >
      <div className="dlHeading">
        <h2 id="collection-download-title">
          <Files size={19} aria-hidden="true" />
          Experimental collections
        </h2>
        <a className="link" href={base + 'manifest.json'} download>
          Files and checksums
        </a>
      </div>
      <p>
        Each ZIP contains the complete Atlas selection for one source, with compressed JSON, available
        models, credits and SHA-256 checksums.
      </p>
      {collections.map((source) => (
        <div
          key={source.key}
          id={'sources/' + source.key}
          tabIndex={-1}
          className="collection-download-row"
        >
          <div>
            <h3>
              <a href={source.view}>{source.title}</a>
            </h3>
            <p>{source.scope}</p>
            <p>{source.credit}</p>
            <div className="collection-refs">
              {source.references.map(([label, url]) => (
                <Ref key={url} href={url} label={label} />
              ))}
              <Ref href={terms[source.license]} label={source.license} />
              <CopyButton label="Copy citation" text={citation(source)} />
            </div>
            {source.models && (
              <div className="collection-models">
                {source.models.map(([label, name]) => (
                  <a
                    key={name}
                    download
                    href={base + name}
                    onClick={(event) => {
                      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
                      event.preventDefault()
                      void start(source, name)
                    }}
                  >
                    <Download size={13} aria-hidden="true" /> {label}
                  </a>
                ))}
              </div>
            )}
            {result(source.key)}
          </div>
          {action(source.key, source.title)}
        </div>
      ))}
      <div id="sources/pvdata" tabIndex={-1} className="collection-download-row">
        <div>
          <h3>
            <a href="#tandems">Oxford PVData</a>
          </h3>
          <p>
            Live tandem table from the authors. For research use, cite O’Sullivan, Wright, Stefani et
            al. (2026).
          </p>
          <div className="collection-refs">
            <Ref href={pvPaper} label="Nature Reviews Physics" />
            <Ref href="https://johnosullivan887.github.io/pvdata/" label="Source and terms" />
            <CopyButton label="Copy citation" text={pvCitation} />
          </div>
          {result('pvdata')}
        </div>
        {action('pvdata', 'Oxford PVData')}
      </div>
      <p className="collection-help">
        Unzip the archive, then decompress the .json.gz files. The index links each measurement group to
        its file.{' '}
        <a href="./notices.txt" target="_blank" rel="noreferrer">
          Attribution and licenses
        </a>
      </p>
    </section>
  )
}
