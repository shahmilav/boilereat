export function todayISO(date = new Date()) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 10)
}

export function nextDayISO(date = new Date()) {
  const next = new Date(date)
  next.setDate(next.getDate() + 1)
  return todayISO(next)
}

export function formatTime(value) {
  if (!value) return ''
  const [hourText, minute] = value.split(':')
  let hour = Number(hourText)
  const suffix = hour >= 12 ? 'PM' : 'AM'
  hour = hour % 12 || 12
  return `${hour}:${minute} ${suffix}`
}

function toMinutes(value) {
  const [hour, minute] = value.split(':').map(Number)
  return hour * 60 + (minute || 0)
}

function windows(meals) {
  return (meals || [])
    .filter((meal) => meal?.Hours?.StartTime && meal?.Hours?.EndTime && meal.Status !== 'Closed')
    .map((meal) => ({
      name: meal.Name || 'Meal',
      start: toMinutes(meal.Hours.StartTime),
      end: toMinutes(meal.Hours.EndTime),
      startLabel: formatTime(meal.Hours.StartTime),
    }))
    .filter((meal) => meal.end > meal.start)
    .sort((a, b) => a.start - b.start)
}

export function currentMeal(meals, now = new Date()) {
  const list = [...(meals || [])].sort((a, b) => (a.Order ?? 0) - (b.Order ?? 0))
  const minute = now.getHours() * 60 + now.getMinutes()
  const timed = list
    .map((meal) => {
      const start = meal?.Hours?.StartTime
      const end = meal?.Hours?.EndTime
      if (!start || !end) return null
      const window = { meal, start: toMinutes(start), end: toMinutes(end) }
      return window.end > window.start ? window : null
    })
    .filter(Boolean)

  const active = timed.find((item) => minute >= item.start && minute < item.end)
  if (active) return active.meal
  const upcoming = timed.find((item) => item.start > minute)
  if (upcoming) return upcoming.meal
  if (timed.length) return timed[timed.length - 1].meal
  return list.find((item) => item.Status === 'Open') || list[0] || null
}

export function openingStatus(meals, now, tomorrowMeals) {
  const posted = (meals || []).some((meal) => meal?.Hours?.StartTime)
  const today = windows(meals)
  if (!posted) return { serving: true }

  const minute = now.getHours() * 60 + now.getMinutes()
  if (today.some((meal) => minute >= meal.start && minute < meal.end)) return { serving: true }

  const next = today.find((meal) => meal.start > minute)
  if (next) return { serving: false, next, day: 'today' }
  if (tomorrowMeals == null) return { serving: false, needsTomorrow: true }

  const tomorrow = windows(tomorrowMeals)[0]
  if (tomorrow) return { serving: false, next: tomorrow, day: 'tomorrow' }
  return { serving: false }
}

export function closedNotice(place, status) {
  const name = place || 'This location'
  if (status.serving) return ''
  if (!status.next) {
    return status.needsTomorrow
      ? `${name} isn't serving right now.`
      : `${name} isn't serving right now. The next opening isn't posted.`
  }
  const when = status.day === 'tomorrow' ? `tomorrow at ${status.next.startLabel}` : `at ${status.next.startLabel}`
  return `${name} isn't serving right now. ${status.next.name} opens ${when}.`
}

export function mealHours(meal) {
  const hours = meal?.Hours
  if (!hours) return meal?.Status === 'Closed' ? 'Closed' : ''
  const closed = meal.Status === 'Closed' ? ' · Closed' : ''
  return `${formatTime(hours.StartTime)}–${formatTime(hours.EndTime)}${closed}`
}
