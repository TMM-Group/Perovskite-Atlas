import React, { useEffect, useState, useMemo, useDeferredValue } from 'react'
import { createRoot } from 'react-dom/client'
import { Scale, Sun, Moon, CircleHelp, SlidersHorizontal } from 'lucide-react'
import './style.css'
import { atlasName, contactEmail, groupHome } from './site'
import {
  type Query,
  type Device,
  filterRows,
  loadData,
  publications,
  reset,
  fmt,
  GIT,
  DATA,
} from './data'
import { Dialog, Filters, Results, Inspect, Export } from './ui'
import { Overview, Materials, Downloads, Help } from './pages'
import Landscape from './Landscape'
import { Stability } from './Stability'
import { Curves } from './Curves'
import { Design } from './Design'
import { RetentionLab } from './RetentionLab'
import './revision.css'
import './collections.css'

const pages = {
  overview: 'Overview',
  explorer: 'Device Explorer',
  materials: 'Materials',
  curves: 'Curves',
  stability: 'Stability',
  design: 'PCE prediction',
  retention: 'Retention prediction',
  screening: 'Design screening',
  download: 'Download',
}
type Page = keyof typeof pages
const devicePages = ['explorer', 'materials', 'stability'] as const
const modelPages = ['design', 'retention', 'screening'] as const
const primary = [
  ['overview', 'Overview'],
  ['explorer', 'Devices'],
  ['curves', 'Curves'],
  ['design', 'Models'],
  ['download', 'Download'],
] as const
function Subnav({ keys, page, source }: { keys: readonly Page[]; page: Page; source: string }) {
  return (
    <div className="sectionBar">
      <div
        className="sectionLinks"
        role="navigation"
        aria-label={keys === devicePages ? 'Device views' : 'Model views'}
      >
        {keys.map((k) => (
          <a href={'#' + k} key={k} aria-current={k === page ? 'page' : undefined}>
            {k === 'explorer'
              ? 'Explorer'
              : k === 'design'
                ? 'PCE prediction'
                : k === 'screening'
                  ? 'Design screening'
                  : pages[k]}
          </a>
        ))}
      </div>
      <a className="sectionSource" href="#download">
        <span>{keys === devicePages ? 'Device data' : 'Training data'}</span>
        {source}
      </a>
    </div>
  )
}
const pageNow = (): Page =>
  Object.hasOwn(pages, location.hash.slice(1).split('/')[0])
    ? (location.hash.slice(1).split('/')[0] as Page)
    : 'overview'
function App() {
  const [page, setPage] = useState(pageNow)
  const deviceView = devicePages.some((k) => k === page)
  const modelView = modelPages.some((k) => k === page)
  const section = deviceView ? 'explorer' : modelView ? 'design' : page
  const [dark, setDark] = useState(() => localStorage.getItem('atlas-theme') === 'dark')
  const [popup, show] = useState<'help' | 'compare' | 'filters' | Device | null>(null)
  const [all, setAll] = useState<Device[]>([]),
    [error, setError] = useState(false)
  const [chosen, choose] = useState<Device[]>([]),
    [f, setFilters] = useState<Query>(reset)
  const applied = useDeferredValue(f)
  const rows = useMemo(() => filterRows(all, applied), [all, applied])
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
  const filters = <Filters {...{ all, rows, f, patch }} />
  useEffect(() => {
    loadData()
      .then(setAll)
      .catch((e) => {
        console.error(e)
        setError(true)
      })
    const change = () => {
      setPage(pageNow())
      show(null)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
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
            Perovskite Atlas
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
      <main className={'container atlasMain route-' + page}>
        <h1 className="visuallyHidden">{pages[page]}</h1>
        {deviceView && (
          <Subnav
            page={page}
            keys={devicePages}
            source={page === 'stability' ? 'PDP · reported tests' : 'PDP + PERLA'}
          />
        )}
        {modelView && (
          <Subnav
            page={page}
            keys={modelPages}
            source={page === 'retention' ? 'Hartono et al. · Zenodo' : 'PDP v1.0.1'}
          />
        )}
        {page === 'curves' ? (
          <Curves />
        ) : page === 'retention' ? (
          <RetentionLab />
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
        ) : page === 'download' ? (
          <Downloads {...{ all, rows }} />
        ) : (
          <>
            <div className="heading">
              <div>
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
                  Reported values include different illumination conditions, scan directions and device
                  types. Select a record to check its measurement details.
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
          <a href="#download">Data sources &amp; licenses</a>
          <a href={'mailto:' + contactEmail} title={contactEmail}>Contact</a>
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
