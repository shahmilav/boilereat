import { json } from '@sveltejs/kit'
import { cacheHeaders, fetchPurdue } from '#lib/server/purdue.js'

function cached(data, status, hit, path) {
  const headers = status === 200 ? cacheHeaders(path, hit) : undefined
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
