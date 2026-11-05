<script>
  let { item, open = false, ontoggle, divided = false } = $props()

  const DIET = new Set(['Vegetarian', 'Vegan'])

  let posted = $derived(Array.isArray(item.Allergens) && item.Allergens.length > 0)
  let allergens = $derived(
    (item.Allergens || [])
      .filter((entry) => entry.Value === true && !DIET.has(entry.Name))
      .map((entry) => entry.Name),
  )
  let diets = $derived.by(() => {
    const names = (item.Allergens || [])
      .filter((entry) => entry.Value === true && DIET.has(entry.Name))
      .map((entry) => entry.Name)
    if (item.IsVegetarian && !names.includes('Vegetarian')) names.unshift('Vegetarian')
    return names
  })
</script>

<div
  class="collapse collapse-arrow rounded-none bg-base-100 {open ? 'collapse-open' : 'collapse-close'} {divided
    ? 'border-t border-base-300'
    : ''}"
>
  <button type="button" class="collapse-title min-h-14 py-3 text-start text-base font-medium" onclick={ontoggle}>
    {item.Name || 'Untitled item'}
  </button>
  <div class="collapse-content border-s-4 border-secondary text-sm" aria-hidden={!open}>
    {#if !posted}
      <p class="opacity-70">Allergens aren't posted for this item.</p>
    {:else}
      <p class="text-xs font-semibold tracking-wide uppercase opacity-60">Allergens</p>
      {#if allergens.length}
        <div class="mt-2 flex flex-wrap gap-2">
          {#each allergens as name (name)}
            <span class="badge badge-sm border-secondary bg-secondary text-secondary-content">{name}</span>
          {/each}
        </div>
      {:else if !diets.length}
        <p class="mt-1 opacity-70">None listed.</p>
      {/if}
      {#if diets.length}
        <p class="mt-3 text-base-content/70">{diets.join(' · ')}</p>
      {/if}
    {/if}
  </div>
</div>
