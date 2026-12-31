import { useEffect, useState, type ReactNode } from 'react'
const files = new Map<string, Promise<unknown>>()
async function fetchSource(url: string) {
  const resp = await fetch(url)
  if (!resp.ok) throw Error('Data unavailable')
  if (!url.endsWith('.gz')) return resp.json()
  const data = await resp.arrayBuffer()
  // A host may already have applied Content-Encoding: gzip.
  if (new Uint8Array(data)[0] !== 31) return JSON.parse(new TextDecoder().decode(data))
  return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
}
export function File<T>({ url, children }: { url: string; children: (x: T) => ReactNode }) {
  const [n, retry] = useState(0)
  const [state, put] = useState<{ url: string; value?: T; error?: boolean }>()
  useEffect(() => {
    let active = true
    if (!files.has(url)) {
      if (files.size >= 8) files.delete(files.keys().next().value!)
      files.set(url, fetchSource(url))
    }
    files
      .get(url)!
      .then((value) => {
        if (active) put({ url, value: value as T })
      })
      .catch(() => {
        files.delete(url)
        if (active) put({ url, error: true })
      })
    return () => {
      active = false
    }
  }, [url, n])
  if (state?.url !== url)
    return (
      <p className="cv-loading" role="status">
        Loading experimental data…
      </p>
    )
  if (state.error)
    return (
      <p role="alert">
        Could not load this collection.{' '}
        <button
          className="link"
          onClick={() => {
            put(undefined)
            retry(n + 1)
          }}
        >
          Retry
        </button>{' '}
        or{' '}
        <a href={url} download>
          download the file
        </a>
        .
      </p>
    )
  return <>{children(state.value!)}</>
}
