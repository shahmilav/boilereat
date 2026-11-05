import { json } from '@sveltejs/kit'
import { fetchPurdue, maxAgeFor } from '#lib/server/purdue.js'

function cached(data, status, hit, path) {
  const headers = status === 200
    ? { 'cache-control': `public, max-age=${maxAgeFor(path)}`, 'x-cache': hit ? 'HIT' : 'MISS' }
    : undefined
  return json(data, { status, headers })
}

export async function GET() {
  const { data, status, hit } = await fetchPurdue('/locations')
  if (status !== 200) return cached(data, status, hit, '/locations')

  const locations = (data.Location || [])
    .filter((loc) => loc.Name)
    .map((loc) => ({
      name: loc.Name,
      formalName: loc.FormalName || loc.Name,
      type: loc.Type || 'Other',
    }))

  return cached({ types: data.Types || [], locations }, 200, hit, '/locations')
}
