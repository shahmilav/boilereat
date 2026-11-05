const AVOID = [
  ['tree nuts', 'Tree Nuts'],
  ['tree nut', 'Tree Nuts'],
  ['shellfish', 'Shellfish'],
  ['peanuts', 'Peanuts'],
  ['peanut', 'Peanuts'],
  ['coconut', 'Coconut'],
  ['gluten', 'Gluten'],
  ['sesame', 'Sesame'],
  ['wheat', 'Wheat'],
  ['eggs', 'Eggs'],
  ['egg', 'Eggs'],
  ['dairy', 'Milk'],
  ['milk', 'Milk'],
  ['soy', 'Soy'],
  ['fish', 'Fish'],
]

export function parseFilter(raw) {
  let text = ` ${raw.trim().toLowerCase().replace(/\s+/g, ' ')} `
  const excluded = []
  for (const [phrase, name] of AVOID) {
    const pattern = new RegExp(`\\bno\\s+${phrase}\\b`, 'g')
    if (!pattern.test(text)) continue
    if (!excluded.includes(name)) excluded.push(name)
    text = text.replace(new RegExp(`\\bno\\s+${phrase}\\b`, 'g'), ' ')
  }

  const required = text
    .split(/\s*,\s*|\s+\band\b\s+/)
    .map((part) => part.trim())
    .filter(Boolean)
  return { excluded, required }
}

function avoidsAllergen(item, name) {
  const allergen = (item.Allergens || []).find((entry) => entry.Name === name)
  return allergen ? allergen.Value !== true : false
}

function isVegetarian(item) {
  if (item.IsVegetarian) return true
  return (item.Allergens || []).some((entry) => entry.Name === 'Vegetarian' && entry.Value)
}

function isVegan(item) {
  return (item.Allergens || []).some((entry) => entry.Name === 'Vegan' && entry.Value)
}

function activeAllergens(item) {
  return (item.Allergens || [])
    .filter((entry) => entry.Value && entry.Name !== 'Vegetarian' && entry.Name !== 'Vegan')
    .map((entry) => entry.Name)
}

export function matchesFilter(item, filter) {
  if (filter.excluded.some((name) => !avoidsAllergen(item, name))) return false
  if (!filter.required.length) return true

  const haystack = [
    item.Name,
    isVegetarian(item) ? 'vegetarian' : '',
    isVegan(item) ? 'vegan' : '',
    ...activeAllergens(item),
  ]
    .join(' ')
    .toLowerCase()
  return filter.required.every((term) => haystack.includes(term))
}
