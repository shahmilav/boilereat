const KEY = 'boilereat-filters'
const YEAR = 60 * 60 * 24 * 365

export function readSavedFilters() {
  if (typeof document === 'undefined') return []
  const row = document.cookie.split('; ').find((part) => part.startsWith(`${KEY}=`))
  if (!row) return []
  try {
    const parsed = JSON.parse(decodeURIComponent(row.slice(KEY.length + 1)))
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((item) => item && typeof item.text === 'string' && item.text.trim())
      .map((item) => ({ text: item.text.trim(), on: item.on === true }))
  } catch {
    return []
  }
}

export function writeSavedFilters(filters) {
  const value = encodeURIComponent(JSON.stringify(filters))
  document.cookie = `${KEY}=${value}; Path=/; Max-Age=${YEAR}; SameSite=Lax`
}
