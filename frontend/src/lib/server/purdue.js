import { todayISO } from '#lib/format.js'

const API_BASE = 'https://api.hfs.purdue.edu/menus/v2'
const MINUTE = 60 * 1000
const cache = new Map()
const pending = new Map()

function ttlFor(path) {
  if (path === '/locations') return 30 * MINUTE
  const day = decodeURIComponent(path.split('/').at(-1) || '')
  const today = todayISO()
  if (day < today) return 12 * 60 * MINUTE
  if (day > today) return 15 * MINUTE
  return 3 * MINUTE
}

export function maxAgeFor(path) {
  return Math.round(ttlFor(path) / 1000)
}

export function cacheHeaders(path, hit) {
  const age = maxAgeFor(path)
  return {
    'cache-control': `public, max-age=${age}`,
    'netlify-cdn-cache-control': `public, durable, max-age=${age}, stale-while-revalidate=${age}`,
    'x-cache': hit ? 'HIT' : 'MISS',
  }
}

function readFresh(path) {
  const entry = cache.get(path)
  if (!entry || entry.expires <= Date.now()) return null
  return entry.value
}

function remember(path, value) {
  cache.delete(path)
  cache.set(path, { expires: Date.now() + ttlFor(path), value })
  while (cache.size > 40) cache.delete(cache.keys().next().value)
}

async function load(path) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'purdue-menu-filter/0.1',
    },
    signal: AbortSignal.timeout(8000),
  })
  const body = await response.text()
  if (!response.ok) {
    return {
      data: {
        error: "Purdue's menu API returned an error.",
        detail: body.slice(0, 300),
      },
      status: response.status,
    }
  }
  const value = { data: JSON.parse(body), status: response.status }
  remember(path, value)
  return value
}

function refresh(path) {
  const existing = pending.get(path)
  if (existing) return existing
  const job = load(path).finally(() => pending.delete(path))
  pending.set(path, job)
  return job
}

export async function fetchPurdue(path) {
  const fresh = readFresh(path)
  if (fresh) return { ...fresh, hit: true }

  const stale = cache.get(path)?.value
  if (stale) {
    refresh(path).catch(() => {})
    return { ...stale, hit: true }
  }

  try {
    return { ...(await refresh(path)), hit: false }
  } catch (err) {
    return {
      data: {
        error: "Could not reach Purdue's menu API.",
        detail: err instanceof Error ? err.message : String(err),
      },
      status: 502,
      hit: false,
    }
  }
}
