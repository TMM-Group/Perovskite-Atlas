import { useMemo, useState, useRef, type ReactNode } from 'react'
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Download,
  ArrowDown,
  ArrowUp,
  RotateCcw,
} from 'lucide-react'
import { Pager, SearchBox } from './ui'
import { fmt, norm } from './data'
import { TracePlot, download } from './TracePlot'
import { csvText } from './curves'
import { cellSafe, type Info, type Series } from './expanded'
import './expanded.css'

type Val = string | number | null | undefined
type Column<T> = [string, (r: T) => Val]
type Filter<T> = [string, (r: T) => Val]
type Config<T> = {
  name: string
  data: T[]
  columns: Column<T>[]
  filters: Filter<T>[]
  source: string
  credit: string
  intro: ReactNode
  detail: (r: T, rows: T[]) => ReactNode
  search?: (r: T) => string
  initial?: string
  id: string
  summary?: (rows: T[]) => ReactNode
}
export function External({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="ex-ext" href={href} target="_blank" rel="noreferrer">
      {children} <ArrowUpRight size={14} />
    </a>
  )
}
export const val = (x: Val) => (x === null || x === undefined || x === '' ? '—' : String(x))
export function Numbers({ items }: { items: [string, Val][] }) {
  return (
    <div className="ex-numbers">
      {items.map(([label, v]) => (
        <div key={label}>
          <b>{val(v)}</b>
          <span>{label}</span>
        </div>
      ))}
    </div>
  )
}
export function Facts({ info, limit = 7 }: { info: Info; limit?: number }) {
  const fields = Object.entries(info).filter(([, v]) => v != null && v !== '')
  const render = (s: typeof fields) => (
    <dl className="ex-facts">
      {s.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  )
  return (
    <>
      {render(fields.slice(0, limit))}
      {fields.length > limit && (
        <details className="ex-more">
          <summary>{fields.length - limit} more fields</summary>
          {render(fields.slice(limit))}
        </details>
      )}
    </>
  )
}
export function Browser<T extends { id: string; info: Info }>({
  data,
  name,
  source,
  credit,
  columns,
  filters,
  search,
  summary,
  intro,
  detail,
  id,
  initial,
}: Config<T>) {
  const [q, query] = useState(''),
    [facets, apply] = useState<Record<string, string>>({}),
    [sort, order] = useState<[number, number]>([-1, 1])
  const [size, resize] = useState(10),
    [page, go] = useState(() =>
      initial
        ? Math.floor(
            Math.max(
              0,
              data.findIndex((r) => r.id === initial),
            ) / 10,
          ) + 1
        : 1,
    ),
    [pick, set] = useState(initial || '')
  const index = useMemo(
    () =>
      data.map((r) =>
        norm(
          [r.id, ...Object.values(r.info), ...columns.map(([, fn]) => fn(r)), search?.(r)].join(' '),
        ),
      ),
    [data, columns, search],
  )
  const needle = norm(q)
  const rows = useMemo(() => {
    const rs = data.filter(
      (r, i) =>
        (!needle || index[i].includes(needle)) &&
        filters.every(([k, fn]) => !facets[k] || facets[k] === val(fn(r))),
    )
    if (sort[0] >= 0) {
      const fn = columns[sort[0]][1]
      rs.sort((a, b) => {
        const x = fn(a),
          y = fn(b)
        if (x == null || y == null) return Number(x == null) - Number(y == null)
        return (
          sort[1] *
          (typeof x === 'number' && typeof y === 'number'
            ? x - y
            : String(x).localeCompare(String(y), 'en', { numeric: true }))
        )
      })
    }
    return rs
  }, [data, needle, index, facets, sort, columns, filters])
  const selected = Math.max(
    0,
    rows.findIndex((r) => r.id === pick),
  )
  const active = rows[selected],
    ref = useRef<HTMLDivElement>(null)
  function choose(n: number, scroll = false) {
    if (!rows[n]) return
    set(rows[n].id)
    go(Math.floor(n / size) + 1)
    if (scroll) ref.current?.scrollIntoView({ block: 'start' })
  }
  function reset() {
    apply({})
    query('')
    set('')
    go(1)
    order([-1, 1])
  }
  function csv() {
    const fields = Array.from(new Set(rows.flatMap((r) => Object.keys(r.info))))
    const header = [
      'Atlas row',
      ...columns.map((c) => c[0]),
      ...fields.map((f) => 'Source · ' + f),
      'Attribution and processing',
    ]
    const values = rows.map((r) =>
      [
        r.id,
        ...columns.map(([, fn]) => fn(r) ?? ''),
        ...fields.map((f) => r.info[f] ?? ''),
        credit,
      ].map(cellSafe),
    )
    download(
      'Atlas-' + id + '.csv',
      '\ufeff' +
        csvText(
          header.map((c) => String(cellSafe(c))),
          values,
        ),
      'text/csv;charset=utf-8',
    )
  }
  return (
    <section className="ex-browser">
      <div className="panel ex-head">
        <div className="ex-line">
          <h2>{name}</h2>
          <External href={source}>Original data</External>
        </div>
        <p>{intro}</p>
        <div className="ex-filter">
          <SearchBox
            q={q}
            set={(s) => {
              query(s)
              go(1)
              set('')
            }}
            placeholder="Search records or properties"
          />
          {filters.map(([key, fn]) => (
            <select
              key={key}
              aria-label={key}
              value={facets[key] || ''}
              onChange={(e) => {
                apply({ ...facets, [key]: e.target.value })
                go(1)
                set('')
              }}
            >
              <option value="">{key}</option>
              {Array.from(new Set(data.map((d) => val(fn(d)))))
                .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
                .map((s) => (
                  <option key={s} value={s}>
                    {s === '—' ? 'Unreported' : s}
                  </option>
                ))}
            </select>
          ))}
          <button className="btn small" onClick={reset}>
            <RotateCcw size={15} /> Reset
          </button>
        </div>
        <div className="ex-line ex-count">
          <span role="status">
            <b>{fmt(rows.length)}</b> of {fmt(data.length)} records {summary?.(rows)}
          </span>
          <button className="btn small" disabled={!rows.length} onClick={csv}>
            <Download size={15} /> Filtered CSV
          </button>
        </div>
      </div>
      {active ? (
        <>
          <div className="panel ex-record" ref={ref}>
            <div className="ex-line ex-record-title">
              <h3>{active.id}</h3>
              <div className="ex-arrows">
                <button
                  className="icon"
                  aria-label="Previous record"
                  disabled={!selected}
                  onClick={() => choose(selected - 1)}
                >
                  <ChevronLeft />
                </button>
                <select
                  aria-label="Selected record"
                  value={active.id}
                  onChange={(e) => choose(rows.findIndex((r) => r.id === e.target.value))}
                >
                  {(rows.length <= 1000
                    ? rows
                    : rows.slice(Math.max(0, selected - 50), selected + 51)
                  ).map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.id}
                    </option>
                  ))}
                </select>
                <button
                  className="icon"
                  aria-label="Next record"
                  disabled={selected === rows.length - 1}
                  onClick={() => choose(selected + 1)}
                >
                  <ChevronRight />
                </button>
              </div>
            </div>
            <div key={active.id}>{detail(active, rows)}</div>
          </div>
          <div className="panel ex-rows">
            <div className="tableScroll">
              <table>
                <thead>
                  <tr>
                    {columns.map(([label], k) => (
                      <th
                        key={label}
                        aria-sort={sort[0] === k ? (sort[1] > 0 ? 'ascending' : 'descending') : 'none'}
                      >
                        <button
                          onClick={() => {
                            order([k, sort[0] === k ? -sort[1] : -1])
                            go(1)
                            set('')
                          }}
                        >
                          {label}
                          {sort[0] === k ? (
                            sort[1] === 1 ? (
                              <ArrowUp size={14} />
                            ) : (
                              <ArrowDown size={14} />
                            )
                          ) : null}
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.slice((page - 1) * size, page * size).map((r, j) => (
                    <tr
                      key={r.id}
                      aria-selected={active === r}
                      onClick={() => choose((page - 1) * size + j, true)}
                    >
                      {columns.map(([label, fn], k) => (
                        <td key={label} title={val(fn(r))}>
                          {k ? val(fn(r)) : <button className="link">{val(fn(r))}</button>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager
              page={page}
              size={size}
              count={rows.length}
              go={(p) => {
                go(p)
                set(rows[(p - 1) * size]?.id ?? '')
              }}
              setSize={resize}
            />
          </div>
        </>
      ) : (
        <div className="panel ex-head">
          No matching measurements.{' '}
          <button className="link" onClick={reset}>
            Clear filters
          </button>
        </div>
      )}
      <p className="footnote">{credit}</p>
    </section>
  )
}
function unit(s: string) {
  return /\(([^()]*)\)$/.exec(s)?.[1] ?? ''
}
export function Traces({
  id,
  traces,
  credit,
  short,
}: {
  id: string
  traces: Series[]
  credit: string
  short: string
}) {
  const [i, select] = useState(0)
  const t = traces[i]
  if (!t || t.points.length < 2) return <p>No series available for this selection.</p>
  const filename = (id + '-' + (i + 1)).replace(/[^a-z0-9_.-]/gi, '-')
  const csv = () =>
    download(
      filename + '.csv',
      '\ufeff' +
        csvText(
          [t.x, t.y, 'Sample', 'Measurement', 'Credit'],
          t.points.map(([a, b]) => [a, b, cellSafe(id), cellSafe(t.label), credit]),
        ),
      'text/csv;charset=utf-8',
    )
  return (
    <div className="ex-trace">
      <div className="ex-pick">
        <select aria-label="Measurement" value={i} onChange={(e) => select(+e.target.value)}>
          {traces.map((s, k) => (
            <option key={k} value={k}>
              {s.label}
            </option>
          ))}
        </select>
        <button className="btn small" onClick={csv}>
          <Download size={16} /> CSV
        </button>
      </div>
      <TracePlot
        key={i}
        filename={filename}
        creditText={short}
        title={id + ' · ' + t.label}
        gap={t.gap}
        x={t.points.map((z) => z[0])}
        y={t.points.map((z) => z[1])}
        xTitle={t.x}
        yTitle={t.y}
        xUnit={unit(t.x)}
        unit={unit(t.y)}
      />
      <div className="ex-caption">
        {t.label} · {fmt(t.points.length)} points
      </div>
    </div>
  )
}
