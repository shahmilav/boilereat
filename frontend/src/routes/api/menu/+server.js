import { json } from '@sveltejs/kit'
import { fetchPurdue, maxAgeFor } from '#lib/server/purdue.js'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function validLocation(name) {
  if (!name || name.length > 80) return false
  return !/[/\\?#\n\r\t]/.test(name)
}

export async function GET({ url }) {
  const location = (url.searchParams.get('location') || '').trim()
  const day = (url.searchParams.get('date') || '').trim()
  if (!validLocation(location)) return json({ error: 'Pick a dining location.' }, { status: 400 })
  if (!DATE_RE.test(day)) return json({ error: 'Use a date in YYYY-MM-DD form.' }, { status: 400 })

  const path = `/locations/${encodeURIComponent(location)}/${day}`
  const { data, status, hit } = await fetchPurdue(path)
  const headers = status === 200
    ? { 'cache-control': `public, max-age=${maxAgeFor(path)}`, 'x-cache': hit ? 'HIT' : 'MISS' }
    : undefined
  return json(data, { status, headers })
}
