import { useMemo, useState, type ReactNode } from 'react'
import {
  Database,
  BookMarked,
  BookOpen,
  Link2,
  Search,
  FileDown,
  ChevronDown,
  ExternalLink,
  Download,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { GIT, fmt, type Device } from './data'
import { version } from '../package.json'
import { contactEmail, groupHome, atlasHome } from './site'
import { totalSeries } from './SourceNav'
import { CopyButton } from './ui'
import { download } from './TracePlot'
import counts from './collectionCounts.json'
import {
  sourceGroups,
  matchingSources,
  distinctReferences,
  bibliography,
  creditLine,
  by,
  nc,
  cc0,
  type SourceGroup,
  type Reference,
} from './sourceCatalog'
import './sources.css'

const team = 'Tang Materials Modeling Group'
const institute = 'Beijing Institute of Technology'
const citation =
  team + '. Perovskite Atlas (v' + version + ') [software]. ' + institute + '. ' + atlasHome
const thanks =
  'We acknowledge the ' +
  team +
  ' at ' +
  institute +
  ' for providing Perovskite Atlas (' +
  atlasHome +
  '), which we used to analyze perovskite solar cell data.'

function Link({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {children} <ExternalLink aria-hidden size={13} />
    </a>
  )
}
function Credits() {
  return (
    <aside className="sourceSide" aria-label="Credits and contact">
      <section className="panel" id="sources/cite" tabIndex={-1}>
        <h2>
          <BookMarked aria-hidden size={21} />
          Cite the platform
        </h2>
        <p>{citation}</p>
        <CopyButton text={citation} label="Copy citation" />
        <h3>Suggested acknowledgment</h3>
        <p>{thanks}</p>
        <CopyButton text={thanks} label="Copy acknowledgment" />
      </section>
      <section className="panel">
        <h2>
          <BookOpen aria-hidden size={21} />
          Cite the data
        </h2>
        <p>
          Credit the original authors, link the license and describe your changes. Check each source for
          its terms, including <Link href={by[1]}>{by[0]}</Link> and <Link href={cc0[1]}>{cc0[0]}</Link>
          .
        </p>
        <p>
          Cambridge data are for noncommercial use under <Link href={nc[1]}>{nc[0]}</Link>. Oxford
          PVData is for research use under the{' '}
          <Link href="https://johnosullivan887.github.io/pvdata/">authors’ terms</Link>.
        </p>
        <p>Some BibTeX entries have partial metadata. Use their DOIs to retrieve full citations.</p>
      </section>
      <section className="panel sourceContact" id="sources/contact" tabIndex={-1}>
        <h2>
          <Link2 aria-hidden size={21} />
          Contact
        </h2>
        <p>
          <strong>{team}</strong>
          <br />
          {institute}
        </p>
        <a href={'mailto:' + contactEmail}>{contactEmail}</a>
        <Link href={groupHome}>TMM Group website</Link>
        <Link href={GIT}>Perovskite Atlas on GitHub</Link>
      </section>
    </aside>
  )
}
function Paper({ item }: { item: Reference }) {
  const href = 'https://doi.org/' + item.doi
  return (
    <div className="paperRow">
      <div>
        <p>{creditLine(item)}</p>
        <div className="sourceActions">
          <Link href={href}>{item.doi}</Link>
          {item.href && (
            <a href={item.href}>{item.id !== undefined ? 'View T₈₀ record' : 'View devices'} →</a>
          )}
          {item.files?.map((f) => (
            <Link key={f.url} href={f.url}>
              {f.label} · original file
            </Link>
          ))}
        </div>
      </div>
      <CopyButton label="Copy DOI" text={item.doi} />
    </div>
  )
}
function Group({ group: g, searching }: { group: SourceGroup; searching: boolean }) {
  const [page, go] = useState(0)
  const limit = 8
  const pages = Math.ceil(g.items.length / limit)
  const n = g.items.length
  return (
    <details className="sourceGroup" open={searching}>
      <summary>
        <span>
          <strong>{g.name}</strong>
          <small>{g.summary}</small>
        </span>
        <span className="sourceTotal">
          {!searching || !n ? g.size : ''}
          {!searching && n > 0 ? ' · ' : ''}
          {n > 0 && fmt(n) + ' DOI' + (n === 1 ? '' : 's')}
        </span>
        <ChevronDown size={17} aria-hidden />
      </summary>
      <div className="sourceBody">
        <p>{g.note}</p>
        <div className="sourceActions">
          <a href={g.view}>Explore data →</a>
          <a href={'#sources/' + g.download}>
            <Download aria-hidden size={14} /> Downloads
          </a>
          <Link href={g.license[1]}>{g.license[0]}</Link>
          {g.links?.map(([title, url]) =>
            url.startsWith('#') ? (
              <a key={url} href={url}>
                {title}
              </a>
            ) : (
              <Link href={url} key={url}>
                {title}
              </Link>
            ),
          )}
        </div>
        {g.items.slice(page * limit, (page + 1) * limit).map((item) => (
          <Paper key={item.doi} item={item} />
        ))}
        {pages > 1 && (
          <div className="sourcePages">
            <button
              type="button"
              className="btn small"
              aria-label={'Previous references for ' + g.name}
              disabled={!page}
              onClick={() => go(page - 1)}
            >
              <ChevronLeft size={16} />
            </button>
            <span role="status">
              {fmt(1 + page * limit)}–{fmt(Math.min(n, (page + 1) * limit))} of {fmt(n)}
            </span>
            <button
              type="button"
              className="btn small"
              aria-label={'Next references for ' + g.name}
              disabled={page + 1 === pages}
              onClick={() => go(page + 1)}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        )}
      </div>
    </details>
  )
}
export function Sources({ all, children }: { all: Device[]; children: ReactNode }) {
  const [term, search] = useState('')
  const groups = useMemo(() => sourceGroups(all), [all])
  const refs = useMemo(() => distinctReferences(groups), [groups])
  const hits = useMemo(() => matchingSources(groups, term), [groups, term])
  return (
    <div
      className="sourcesGrid"
      onClick={(e) => {
        // Reopen a manually collapsed section even when its hash is already active.
        const a = (e.target as HTMLElement).closest('a')
        if (
          a &&
          a.hash === location.hash &&
          a.hash.startsWith('#sources/') &&
          !e.ctrlKey &&
          !e.metaKey &&
          !e.shiftKey
        ) {
          const panel = document.getElementById(a.hash.slice(1))
          const parent = panel?.closest('details')
          if (parent) parent.open = true
        }
      }}
    >
      <section className="panel sourcePanel" id="sources/sources" tabIndex={-1}>
        <div className="sourceIntro">
          <div className="sourceHeading">
            <h2>
              <Database aria-hidden size={21} />
              Data sources
            </h2>
            <a className="btn small" href="#sources/downloads">
              <Download aria-hidden size={16} />
              Downloads
            </a>
            <button
              type="button"
              className="btn small"
              title="Download all references, including Atlas"
              onClick={() =>
                download(
                  'perovskite-atlas.bib',
                  bibliography(refs, version, atlasHome),
                  'application/x-bibtex;charset=utf-8',
                )
              }
            >
              <FileDown size={16} aria-hidden />
              BibTeX
            </button>
          </div>
          <div className="sourceStats">
            <a href="#explorer">{fmt(all.length)} devices</a> ·{' '}
            <a href="#solar">{fmt(counts.solar)} lab records</a> ·{' '}
            <a href="#curves">{fmt(totalSeries)} series</a> ·{' '}
            <span title="Unique DOIs of source archives, related articles and original studies">
              {fmt(refs.length)} DOIs
            </span>
          </div>
          <label className="sourceSearch">
            <Search size={18} aria-hidden />
            <input
              type="search"
              aria-label="Search data sources"
              placeholder="Source, material, author or DOI"
              value={term}
              onChange={(e) => search(e.target.value)}
            />
            <span role="status" aria-label="Matching sources">
              {hits.length} / {groups.length}
            </span>
          </label>
        </div>
        {hits.map((g) => (
          <Group key={g.name + term} group={g} searching={!!term.trim()} />
        ))}
        {!hits.length && (
          <div className="sourceEmpty">
            No matching sources. Try a material, author or DOI.{' '}
            <button className="link" onClick={() => search('')}>
              Clear search
            </button>
          </div>
        )}
        <details className="sourceFiles" id="sources/downloads" tabIndex={-1}>
          <summary>
            Original files and Atlas downloads <ChevronDown size={18} aria-hidden />
          </summary>
          {children}
        </details>
        <div className="sourceActions sourceNotes">
          <Link href={GIT + '/blob/main/scripts/build_data.py'}>Device preparation</Link>
          <Link href={GIT + '/tree/main/scripts'}>Curve extraction</Link>
          <Link href={GIT + '/blob/main/METHODS.md'}>Methods</Link>
          <Link href="./expanded/manifest.json">Processing and checksums</Link>
        </div>
      </section>
      <Credits />
    </div>
  )
}
