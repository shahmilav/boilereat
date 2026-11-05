<script>
  import { onMount, untrack } from 'svelte'
  import MenuItem from '#lib/MenuItem.svelte'
  import { closedNotice, currentMeal, mealHours, nextDayISO, openingStatus, todayISO } from '#lib/format.js'
  import { matchesFilter, parseFilter } from '#lib/filter.js'
  import { cachedLocations, cachedMenu, saveLocations, saveMenu } from '#lib/menu-cache.js'
  import { readSavedFilters, writeSavedFilters } from '#lib/saved-filters.js'

  const NO_FILTER = [/1bowl/i, /sushi boss/i]

  const remembered = cachedLocations()
  const rememberedMenu = cachedMenu('Earhart', todayISO())

  let locations = $state(remembered?.locations || [])
  let types = $state(remembered?.types || [])
  let location = $state('Earhart')
  let now = $state(new Date())
  let filterText = $state('')
  let saved = $state(readSavedFilters())
  let savedOpen = $state(false)
  let menu = $state(rememberedMenu)
  let tomorrowMenu = $state(null)
  let selectedMealId = $state(null)
  let openId = $state(null)
  let loading = $state(!rememberedMenu)
  let error = $state('')
  let dark = $state(document.documentElement.getAttribute('data-theme') === 'dark')

  let touchX = 0
  let touchY = 0
  let requestId = 0
  let tomorrowRequest = 0
  let tomorrowFor = $state('')

  let meals = $derived(
    [...(menu?.Meals || [])].sort((a, b) => (a.Order ?? 0) - (b.Order ?? 0)),
  )
  let filtersEnabled = $derived(!NO_FILTER.some((pattern) => pattern.test(location)))
  let activeFilterText = $derived(
    filtersEnabled
      ? [...saved.filter((item) => item.on).map((item) => item.text), filterText.trim()]
          .filter(Boolean)
          .join(', ')
      : '',
  )
  let filter = $derived(parseFilter(activeFilterText))
  let savedOn = $derived(saved.filter((item) => item.on).length)
  let meal = $derived(meals.find((item) => item.ID === selectedMealId) || pickMeal(meals))
  let stations = $derived(meal ? mealStations(meal, filter) : [])
  let shown = $derived(stations.reduce((sum, station) => sum + station.items.length, 0))
  let currentPlace = $derived(locations.find((item) => item.name === location))
  let grouped = $derived.by(() => {
    const order = types.length ? types : [...new Set(locations.map((item) => item.type))]
    return order
      .map((type) => ({
        type,
        locations: locations.filter((item) => item.type === type),
      }))
      .filter((group) => group.locations.length)
  })
  let today = $derived(todayISO(now))
  let service = $derived(openingStatus(meals, now, tomorrowFor ? tomorrowMenu?.Meals : null))
  let notice = $derived(closedNotice(currentPlace?.formalName || location, service))
  let summary = $derived(
    [mealHours(meal), `${shown} item${shown === 1 ? '' : 's'}`].filter(Boolean).join(' · '),
  )

  onMount(() => {
    loadLocations()
    const timer = setInterval(() => {
      now = new Date()
    }, 30000)
    return () => clearInterval(timer)
  })

  $effect(() => {
    const place = location
    const day = today
    untrack(() => {
      tomorrowMenu = null
      tomorrowFor = ''
      loadMenu(place, day)
    })
  })

  $effect(() => {
    const place = location
    const day = nextDayISO(now)
    if (!openingStatus(meals, now).needsTomorrow) return
    const key = `${place}|${day}`
    if (untrack(() => tomorrowFor) === key) return
    untrack(() => {
      tomorrowFor = key
      loadTomorrow(place, day)
    })
  })

  function pickMeal(list) {
    return currentMeal(list, now)
  }

  function mealStations(current, activeFilter) {
    const next = []
    for (const station of current.Stations || []) {
      const items = (station.Items || []).filter((item) => matchesFilter(item, activeFilter))
      if (items.length) next.push({ name: station.Name, items })
    }
    return next
  }

  function showMenu(data) {
    const same = menu?.Location === data.Location && menu?.Date === data.Date
    menu = data
    if (same) return
    selectedMealId = currentMeal(data.Meals, new Date())?.ID ?? null
    openId = null
  }

  async function loadLocations() {
    try {
      const response = await fetch('/api/locations', { cache: 'no-cache' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not load locations.')
      locations = data.locations || []
      types = data.types || []
      saveLocations(data)
      if (!locations.some((item) => item.name === location) && locations[0]) {
        location = locations[0].name
      }
    } catch (err) {
      if (!locations.length) {
        error = err.message
        loading = false
      }
    }
  }

  async function loadMenu(currentLocation, currentDate) {
    if (!currentLocation || !currentDate) return
    const id = ++requestId
    const cached = cachedMenu(currentLocation, currentDate)
    if (cached) {
      showMenu(cached)
      loading = false
      error = ''
    } else {
      loading = true
      error = ''
      menu = null
    }
    try {
      const params = new URLSearchParams({ location: currentLocation, date: currentDate })
      const response = await fetch(`/api/menu?${params}`, { cache: 'no-cache' })
      const data = await response.json()
      if (id !== requestId) return
      if (!response.ok) throw new Error(data.error || 'Could not load that menu.')
      showMenu(data)
      saveMenu(currentLocation, currentDate, data)
    } catch (err) {
      if (id !== requestId || menu) return
      error = err.message
      menu = null
    } finally {
      if (id === requestId) loading = false
    }
  }

  async function loadTomorrow(place, day) {
    const id = ++tomorrowRequest
    const cached = cachedMenu(place, day)
    if (cached) tomorrowMenu = cached
    try {
      const params = new URLSearchParams({ location: place, date: day })
      const response = await fetch(`/api/menu?${params}`, { cache: 'no-cache' })
      const data = await response.json()
      if (id !== tomorrowRequest) return
      if (!response.ok) throw new Error(data.error || 'Could not load that menu.')
      tomorrowMenu = data
      saveMenu(place, day, data)
    } catch {
      if (id === tomorrowRequest && !cached) tomorrowMenu = { Meals: [] }
    }
  }

  function saveFilter() {
    const text = filterText.trim()
    if (!text) return
    const key = text.toLowerCase()
    const existing = saved.some((item) => item.text.toLowerCase() === key)
    saved = existing
      ? saved.map((item) => (item.text.toLowerCase() === key ? { ...item, on: true } : item))
      : [...saved, { text, on: true }]
    filterText = ''
    savedOpen = true
    writeSavedFilters(saved)
  }

  function toggleSaved(text) {
    saved = saved.map((item) => (item.text === text ? { ...item, on: !item.on } : item))
    writeSavedFilters(saved)
  }

  function removeSaved(text) {
    saved = saved.filter((item) => item.text !== text)
    writeSavedFilters(saved)
  }

  function selectMeal(id) {
    if (id === meal?.ID) return
    selectedMealId = id
    openId = null
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function toggleTheme() {
    dark = !dark
    const theme = dark ? 'dark' : 'light'
    document.documentElement.setAttribute('data-theme', theme)
    localStorage.setItem('boilereat-theme', theme)
  }

  function shiftMeal(step) {
    const index = meals.findIndex((item) => item.ID === meal?.ID)
    const next = meals[index + step]
    if (next) selectMeal(next.ID)
  }

  function onTouchStart(event) {
    touchX = event.changedTouches[0].clientX
    touchY = event.changedTouches[0].clientY
  }

  function onTouchEnd(event) {
    const dx = event.changedTouches[0].clientX - touchX
    const dy = event.changedTouches[0].clientY - touchY
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy)) return
    shiftMeal(dx < 0 ? 1 : -1)
  }
</script>

{#snippet brand()}
  <p class="text-xl font-bold tracking-tight">Boilereat</p>
{/snippet}

{#snippet themeToggle()}
  <button
    type="button"
    class="btn btn-square btn-ghost btn-sm text-secondary"
    aria-pressed={dark}
    aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
    onclick={toggleTheme}
  >
    {#if dark}
      <svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          d="M12 3v2.25m6.364.386-1.591 1.591M21 12h-2.25m-.386 6.364-1.591-1.591M12 18.75V21m-4.773-4.227-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0Z"
        />
      </svg>
    {:else}
      <svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          d="M21.752 15.002A9.72 9.72 0 0 1 18 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 0 0 3 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 0 0 9.002-5.998Z"
        />
      </svg>
    {/if}
  </button>
{/snippet}

<div class="min-h-dvh bg-base-200">
  <header
    class="sticky top-0 z-30 hidden h-16 border-b-[3px] border-secondary bg-neutral text-neutral-content lg:block"
  >
    <div class="mx-auto flex h-full max-w-7xl items-center justify-between px-6">
      <h1>{@render brand()}</h1>
      {@render themeToggle()}
    </div>
  </header>

  <div
    class="mx-auto min-h-dvh w-full max-w-lg bg-base-200 lg:grid lg:min-h-[calc(100dvh-4rem)] lg:max-w-7xl lg:grid-cols-[20rem_minmax(0,1fr)]"
  >
    <div class="border-b border-base-300 bg-base-200 lg:border-e lg:border-b-0 lg:bg-base-100">
      <div class="navbar min-h-16 border-b-[3px] border-secondary bg-neutral px-4 text-neutral-content lg:hidden">
        <div class="flex w-full items-center justify-between pt-[env(safe-area-inset-top)]">
          <h1>{@render brand()}</h1>
          {@render themeToggle()}
        </div>
      </div>

      <div
        class="flex flex-col gap-3 px-4 py-3 lg:sticky lg:top-16 lg:max-h-[calc(100dvh-4rem)] lg:gap-4 lg:overflow-y-auto lg:px-6 lg:py-6"
      >
        <fieldset class="fieldset min-w-0 p-0">
          <legend class="fieldset-legend">Location</legend>
          <select class="select w-full" bind:value={location} aria-label="Location">
            {#each grouped as group (group.type)}
              <optgroup label={group.type}>
                {#each group.locations as loc (loc.name)}
                  <option value={loc.name}>{loc.formalName}</option>
                {/each}
              </optgroup>
            {/each}
          </select>
        </fieldset>

        <fieldset class="fieldset p-0" disabled={!filtersEnabled}>
          <legend class="fieldset-legend">Filter</legend>
          <input
            class="input w-full"
            type="search"
            placeholder="no egg, vegetarian"
            bind:value={filterText}
            aria-label="Filter"
            autocomplete="off"
          />
          {#if !filtersEnabled}
            <p class="mt-2 text-sm text-base-content/70">Filtering unavailable for this location.</p>
          {:else if filterText.trim()}
            <button type="button" class="btn btn-secondary mt-2 w-full" onclick={saveFilter}>
              Save filter
            </button>
          {/if}
          {#if saved.length}
            <div
              class="collapse collapse-arrow mt-2 rounded-box bg-base-100 lg:bg-base-200 {savedOpen
                ? 'collapse-open'
                : 'collapse-close'} {!filtersEnabled ? 'opacity-50' : ''}"
            >
              <button
                type="button"
                class="collapse-title min-h-11 py-2 text-start text-sm font-semibold"
                aria-expanded={savedOpen}
                onclick={() => (savedOpen = !savedOpen)}
              >
                Saved filters
                {#if savedOn}
                  <span class="ms-1 font-normal text-base-content/60">{savedOn} on</span>
                {/if}
              </button>
              <div class="collapse-content">
                <ul class="flex flex-col gap-1">
                  {#each saved as item (item.text)}
                    <li class="flex items-center gap-2">
                      <label class="flex min-h-11 min-w-0 flex-1 items-center gap-3">
                        <input
                          type="checkbox"
                          class="checkbox checkbox-sm checkbox-secondary"
                          checked={item.on}
                          disabled={!filtersEnabled}
                          onchange={() => toggleSaved(item.text)}
                        />
                        <span class="truncate text-sm">{item.text}</span>
                      </label>
                      <button
                        type="button"
                        class="btn btn-ghost btn-xs"
                        aria-label={`Remove ${item.text}`}
                        onclick={() => removeSaved(item.text)}
                      >
                        Remove
                      </button>
                    </li>
                  {/each}
                </ul>
              </div>
            </div>
          {/if}
        </fieldset>

        {#if meals.length}
          <div class="flex flex-col">
            <p class="fieldset-legend hidden text-xs lg:flex">Meal</p>
            <div
              role="tablist"
              class="tabs tabs-box w-full bg-base-300 lg:flex-col lg:[--tabs-direction:column]"
              aria-label="Meal"
            >
              {#each meals as option (option.ID)}
                <button
                  type="button"
                  role="tab"
                  class="tab flex-1 lg:w-full lg:flex-none lg:justify-start {option.ID === meal?.ID
                    ? 'tab-active text-secondary-content [--tab-bg:var(--color-secondary)]'
                    : ''}"
                  aria-selected={option.ID === meal?.ID}
                  onclick={() => selectMeal(option.ID)}
                >
                  {option.Name || 'Meal'}
                </button>
              {/each}
            </div>
          </div>
          <p class="text-sm text-base-content/70 lg:px-1">{summary}</p>
        {/if}
      </div>
    </div>

    <main
      class="min-w-0 px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] lg:px-8 lg:pt-6 lg:pb-12"
      ontouchstart={onTouchStart}
      ontouchend={onTouchEnd}
    >
      {#if notice && !loading && !error}
        <div role="status" class="alert mt-4 border border-secondary bg-secondary/20 text-base-content lg:mt-0 lg:mb-4">
          {notice}
        </div>
      {/if}

      {#if meal && !loading && !error}
        <div class="mb-2 hidden border-b-[3px] border-secondary pb-4 lg:block">
          <p class="text-3xl font-bold tracking-tight">{meal.Name || 'Meal'}</p>
          {#if summary}
            <p class="mt-1 text-sm text-base-content/60">{summary}</p>
          {/if}
        </div>
      {/if}

      {#if error}
        <div role="alert" class="alert alert-error mt-2">{error}</div>
      {:else if loading}
        <div class="flex justify-center py-16">
          <span class="loading loading-spinner loading-lg text-secondary"></span>
        </div>
      {:else if !meals.length}
        <p class="px-1 py-8 text-sm text-base-content/70">No meals posted for this day.</p>
      {:else if !shown}
        <p class="px-1 py-8 text-sm text-base-content/70">
          {filter.excluded.length || filter.required.length
            ? `Nothing at ${meal?.Name || 'this meal'} matches.`
            : `Nothing posted for ${meal?.Name || 'this meal'}.`}
        </p>
      {:else}
        {#each stations as station (station.name)}
          <section class="mt-4 lg:mt-6">
            <h2 class="flex items-center gap-2 px-1 pb-2 text-xs font-semibold tracking-wide text-base-content/60 uppercase">
              <span class="h-3.5 w-1 rounded-full bg-secondary" aria-hidden="true"></span>
              {station.name || 'Station'}
            </h2>
            <div class="overflow-hidden rounded-box bg-base-100">
              {#each station.items as item, index (`${station.name}-${item.ID || item.Name}-${index}`)}
                <MenuItem
                  {item}
                  open={openId === (item.ID || item.Name)}
                  divided={index > 0}
                  ontoggle={() => {
                    const id = item.ID || item.Name
                    openId = openId === id ? null : id
                  }}
                />
              {/each}
            </div>
          </section>
        {/each}
      {/if}
    </main>
  </div>
</div>
