const LOCATIONS = 'boilereat-locations'
const MENUS = 'boilereat-menus'
const LIMIT = 8

function read(key) {
  try {
    return JSON.parse(sessionStorage.getItem(key) || 'null')
  } catch {
    return null
  }
}

function write(key, value) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Private mode and a full store can reject the write. The network copy still works.
  }
}

export function cachedLocations() {
  const data = read(LOCATIONS)
  if (!Array.isArray(data?.locations)) return null
  return data
}

export function saveLocations(data) {
  write(LOCATIONS, { locations: data.locations || [], types: data.types || [] })
}

function menuKey(location, date) {
  return `${location}|${date}`
}

export function cachedMenu(location, date) {
  return read(MENUS)?.[menuKey(location, date)]?.menu || null
}

export function saveMenu(location, date, menu) {
  const all = read(MENUS) || {}
  all[menuKey(location, date)] = { at: Date.now(), menu }
  const latest = Object.entries(all)
    .sort((a, b) => b[1].at - a[1].at)
    .slice(0, LIMIT)
  write(MENUS, Object.fromEntries(latest))
}
