import React, { useEffect, useLayoutEffect, useState, useMemo, useDeferredValue } from 'react'
import { createRoot } from 'react-dom/client'
import { Scale, Sun, Moon, CircleHelp, SlidersHorizontal, ArrowRight } from 'lucide-react'
import './style.css'
import { ExtraView } from './SourceNav'
import counts from './collectionCounts.json'
import { atlasName, contactEmail, groupHome } from './site'
import {
  type Query,
  type Device,
  filterRows,
  loadData,
  modelDevices,
  publications,
  reset,
  fmt,
  GIT,
  DATA,
} from './data'
import { Dialog, Filters, Results, Inspect, Export } from './ui'
import { Sources } from './Sources'
import { Overview, Materials, SourceDownloads, Help } from './pages'
import Landscape from './Landscape'
import { Stability } from './Stability'
import { Curves } from './Curves'
import { Design } from './Design'
import { RetentionLab } from './RetentionLab'
import './revision.css'
import './collections.css'

const AgeModel = React.lazy(() => import('./AgeModel'))
const Survival = React.lazy(() => import('./Survival'))
const pages = {
  survival: 'T₈₀ survival',
  ageing: 'Ageing & field',
  overview: 'Overview',
  explorer: 'Device Explorer',
  solar: 'Lab devices',
  tandems: 'Tandems',
  endpoints: 'T₈₀ evidence',
  materials: 'Materials',
  curves: 'Curves',
  stability: 'Stability',
  design: 'Device PCE',
  retention: '150 h retention',
  screening: 'Design screening',
  sources: 'Sources & Credits',
}
type Page = keyof typeof pages
const devicePages = ['explorer', 'solar', 'tandems', 'materials', 'stability', 'endpoints'] as const
const modelPages = ['design', 'retention', 'ageing', 'survival', 'screening'] as const
const primary = [
  ['overview', 'Overview'],
  ['explorer', 'Devices'],
  ['curves', 'Curves'],
  ['design', 'Models'],
  ['sources', pages.sources],
] as const
function Subnav({
  keys,
  page,
  source,
  experiments,
}: {
  keys: readonly Page[]
  page: Page
  source: string
  experiments?: string
}) {
  return (
    <div className="sectionBar">
      <div
        className="sectionLinks"
        role="navigation"
        aria-label={keys === devicePages ? 'Device views' : 'Model views'}
      >
        {keys
          .filter((k) => k !== 'endpoints' || counts.t80)
          .map((k) => (
            <a href={'#' + k} key={k} aria-current={k === page ? 'page' : undefined}>
              {k === 'explorer' ? 'Explorer' : pages[k]}
            </a>
          ))}
      </div>
      <a className="sectionSource" href={experiments ?? '#sources'}>
        <span>{experiments ? 'Experimental data' : 'Device data'}</span>
        {source}
        {experiments && <ArrowRight size={15} aria-hidden="true" />}
      </a>
    </div>
  )
}
// Retain inbound links in papers, older READMEs and saved bookmarks.
function canonical(hash: string) {
  return hash.replace(/^#download(?=\/|$)/, '#sources')
}
function deviceQuery(hash: string): Query {
  if (hash === '#explorer/pdp' || hash === '#explorer/perla')
    return { ...reset, sources: [hash.split('/')[1].toUpperCase()] }
  if (!hash.startsWith('#explorer/doi/')) return reset
  try {
    return { ...reset, q: decodeURIComponent(hash.slice('#explorer/doi/'.length)) }
  } catch {
    return reset
  }
}
function pageFor(hash: string): Page {
  const key = hash.slice(1).split('/')[0]
  return Object.hasOwn(pages, key) ? (key as Page) : 'overview'
}
function scopeFor(hash: string): 'pce' | 'screening' | undefined {
  if (hash === '#explorer/pce') return 'pce'
  if (hash === '#explorer/screening') return 'screening'
}

function modelEvidence(page: Page, hash: string, trace: string, custom: boolean) {
  if (page === 'survival') return { source: 'SUSTech', experiments: '#endpoints' }
  if (page === 'ageing')
    return hash === '#ageing/outdoor'
      ? { source: 'TESTARE', experiments: '#curves/outdoor' }
      : { source: 'Hartono et al.', experiments: '#curves/accelerated' }
  if (page === 'retention') {
    if (custom || !/^\d+$/.test(trace) || +trace >= 2245)
      return { source: 'Hartono et al.', experiments: '#curves/mppt' }
    return { source: 'Hartono · Trace #' + Number(trace), experiments: '#curves/mppt/' + Number(trace) }
  }
  return {
    source: 'PDP v1.0.1',
    experiments: page === 'screening' ? '#explorer/screening' : '#explorer/pce',
  }
}
function App() {
  const [hash, setHash] = useState(() => canonical(location.hash))
  const page = pageFor(hash)
  const deviceView = devicePages.some((k) => k === page)
  const modelView = modelPages.some((k) => k === page)
  const section = deviceView ? 'explorer' : modelView ? 'design' : page
  const [dark, setDark] = useState(() => localStorage.getItem('atlas-theme') === 'dark')
  const [popup, show] = useState<'help' | 'compare' | 'filters' | Device | null>(null)
  const [all, setAll] = useState<Device[]>([]),
    [error, setError] = useState(false)
  const [chosen, choose] = useState<Device[]>([]),
    [f, setFilters] = useState<Query>(() => deviceQuery(hash))
  const trace = hash.split('/')[1] ?? '402'
  const [customTrace, setCustomTrace] = useState(false)
  // Keep the Explorer selection available in Sources & Credits.
  const [scope, setScope] = useState(() => scopeFor(hash))
  const devices = useMemo(() => (scope ? modelDevices(all, scope) : all), [all, scope])
  const applied = useDeferredValue(f)
  const rows = useMemo(() => filterRows(devices, applied), [devices, applied])
  const pubs = useMemo(() => publications(rows), [rows])
  const toggle = (d: Device) =>
    choose((list) =>
      list.includes(d) ? list.filter((x) => x !== d) : list.length === 4 ? list : [...list, d],
    )
  const patch = (v: Partial<Query>) => setFilters((prev) => ({ ...prev, ...v }))
  const explore = (v: Partial<Query>) => {
    setFilters({ ...reset, ...v })
    location.hash = 'explorer'
  }
  const filters = <Filters all={devices} {...{ rows, f, patch }} />
  useEffect(() => {
    loadData()
      .then(setAll)
      .catch((e) => {
        console.error(e)
        setError(true)
      })
    const change = (event: HashChangeEvent) => {
      if (pageFor(location.hash) === 'explorer') {
        const next = scopeFor(location.hash)
        setScope(next)
        const linkedQuery = deviceQuery(location.hash)
        if (linkedQuery !== reset) setFilters(linkedQuery)
        else if (next && !canonical(new URL(event.oldURL).hash).startsWith('#sources'))
          setFilters(reset)
      }
      setHash(canonical(location.hash))
      show(null)
    }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  // Download panels mount after the dataset loads. Also restore focus on Back/Forward.
  const panelId = all.length && hash.startsWith('#sources/') ? hash.slice(1) : ''
  useLayoutEffect(() => {
    const panel = panelId && document.getElementById(panelId)
    if (panel) {
      const files = panel.closest('details')
      if (files) files.open = true
      panel.focus({ preventScroll: true })
      panel.scrollIntoView({ block: 'start' })
    } else {
      window.scrollTo(0, 0)
    }
  }, [hash, panelId])
  useEffect(() => {
    document.title = 'Perovskite Atlas · ' + pages[page]
    const selected = document.querySelector<HTMLElement>('nav a[aria-current]')
    if (selected && selected.parentElement)
      selected.parentElement.scrollLeft = selected.offsetLeft - selected.parentElement.offsetLeft - 24
  }, [page])
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem('atlas-theme', dark ? 'dark' : 'light')
  }, [dark])
  return (
    <>
      <header className="top">
        <div className="container">
          <a className="brand" href="#overview">
            <img width="37" height="37" src="./crystal.svg" alt="" />
            <span>
              Perovskite <span className="brandAccent">Atlas</span>
            </span>
          </a>
          <nav aria-label="Primary">
            {primary.map(([key, name]) => (
              <a key={key} href={'#' + key} aria-current={key === section ? 'page' : undefined}>
                {name}
              </a>
            ))}
          </nav>
          <div className="utils">
            <button className="icon" aria-label="Help" onClick={() => show('help')}>
              <CircleHelp />
            </button>
            <button
              className="icon"
              aria-label={dark ? 'Light mode' : 'Dark mode'}
              onClick={() => setDark(!dark)}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
          </div>
        </div>
      </header>
      <main id={page} className={'container atlasMain route-' + page}>
        <h1 className="visuallyHidden">{pages[page]}</h1>
        {deviceView && (
          <Subnav
            page={page}
            keys={devicePages}
            source={
              page === 'explorer' && scope
                ? 'PDP v1.0.1'
                : page === 'solar'
                  ? 'SolarChemDX'
                  : page === 'tandems'
                    ? 'Oxford PVData'
                    : page === 'endpoints'
                      ? 'SUSTech'
                      : page === 'stability'
                        ? 'PDP · reported tests'
                        : 'PDP + PERLA'
            }
          />
        )}
        {modelView && (
          <Subnav page={page} keys={modelPages} {...modelEvidence(page, hash, trace, customTrace)} />
        )}
        {page === 'curves' ? (
          <Curves />
        ) : page === 'solar' || page === 'tandems' || page === 'endpoints' ? (
          <ExtraView mode={page} />
        ) : page === 'retention' ? (
          <RetentionLab sid={trace} onCustom={setCustomTrace} />
        ) : page === 'ageing' ? (
          <React.Suspense fallback={<p>Loading model…</p>}>
            <AgeModel key={hash} initial={hash.split('/')[1]} />
          </React.Suspense>
        ) : page === 'survival' ? (
          <React.Suspense fallback={<p>Loading model…</p>}>
            <Survival />
          </React.Suspense>
        ) : page === 'design' || page === 'screening' ? (
          <Design explore={explore} screening={page === 'screening'} />
        ) : !all.length ? (
          <div className="empty" role="status">
            {error ? (
              <>
                <h2>Could not verify the dataset</h2>
                <button className="link" onClick={() => location.reload()}>
                  Retry
                </button>
                <a href={DATA} download>
                  Download Parquet
                </a>
              </>
            ) : (
              <>
                <div className="spin" />
                Opening device records…
              </>
            )}
          </div>
        ) : page === 'overview' ? (
          <Overview {...{ all, explore }} />
        ) : page === 'materials' ? (
          <Materials {...{ all, explore }} />
        ) : page === 'stability' ? (
          <Stability {...{ all, chosen, toggle }} open={show} compare={() => show('compare')} />
        ) : page === 'sources' ? (
          <Sources all={all}>
            <SourceDownloads {...{ all, rows }} explorer={scope ? '#explorer/' + scope : '#explorer'} />
          </Sources>
        ) : (
          <>
            <div className="heading">
              <div>
                {scope && (
                  <div className="modelSelection">
                    <strong>
                      {scope === 'pce'
                        ? 'Experimental devices used for PCE prediction'
                        : 'Published stacks reported by at least two papers'}
                    </strong>
                    <a href={scope === 'pce' ? '#design' : '#screening'}>
                      {scope === 'pce' ? 'PCE model' : 'Design screening'} →
                    </a>
                    <a href="#explorer" onClick={() => setFilters(reset)}>
                      All devices →
                    </a>
                  </div>
                )}
                <p role="status">
                  {fmt(rows.length)} device record{rows.length === 1 ? '' : 's'} · {fmt(pubs)}{' '}
                  publication DOI{pubs === 1 ? '' : 's'}
                </p>
              </div>
              <div className="actions">
                <button className="btn mobileFilters" onClick={() => show('filters')}>
                  <SlidersHorizontal size={18} />
                  Filters
                </button>
                <button className="btn" onClick={() => show('compare')}>
                  <Scale size={20} />
                  Compare ({chosen.length})
                </button>
                <Export rows={rows} full={rows.length === all.length} />
              </div>
            </div>
            <div className="layout">
              <aside>{filters}</aside>
              <div className="stack">
                <Landscape rows={rows} onPick={show} dark={dark} />
                <Results {...{ rows, chosen, toggle, patch, f }} open={show} />
                <p className="footnote">
                  {scope
                    ? 'All devices in this selection were measured under AM 1.5 at 100 mW/cm².'
                    : 'Reported values include different illumination conditions, scan directions and device types.'}{' '}
                  Select a record to check its measurement details.
                </p>
              </div>
            </div>
          </>
        )}
      </main>
      <footer className="container">
        <span>
          {atlasName} · <a href={groupHome}>TMM Group</a>
        </span>
        <div>
          <a href="#sources">Sources &amp; Credits</a>
          <a href="#sources/cite" className="citeLink">
            Cite Perovskite Atlas
          </a>
          <a href={'mailto:' + contactEmail} title={contactEmail}>
            Contact
          </a>
          <a href={GIT} target="_blank" rel="noreferrer">
            GitHub
          </a>
        </div>
      </footer>
      {popup && (
        <Dialog
          title={
            popup === 'help'
              ? 'Help'
              : popup === 'compare'
                ? 'Compare devices'
                : popup === 'filters'
                  ? 'Filter devices'
                  : popup.id
          }
          close={() => show(null)}
          wide={popup === 'compare'}
        >
          {popup === 'help' ? (
            <Help />
          ) : popup === 'filters' ? (
            <>
              {filters}
              <button className="btn primary showResults" onClick={() => show(null)}>
                Show {fmt(rows.length)} records
              </button>
            </>
          ) : (
            <Inspect
              rows={popup === 'compare' ? chosen : [popup]}
              compare={popup === 'compare'}
              {...{ toggle, chosen }}
            />
          )}
        </Dialog>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
