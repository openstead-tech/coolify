<script>
  import BetaBadge from '../BetaBadge.svelte';
  import Select from './Select.svelte';
  // Filters and view toggles. The root docks it (use:dock) into the zoom controls bar
  // (CanvasControls, bottom center) on desktop, or in a rounded box above the canvas on small screens.

  let { mobile = false, viewOnly, viewOnlyTitle, filter, projects, environments, views, dock, onfilter } = $props();

  // svelte-ignore state_referenced_locally
  const projectViews = !!views?.querySelector('nav[aria-label="Project view"]');
  const touchSelect = 'min-h-11 min-w-0 w-full rounded-lg border border-neutral-200 bg-neutral-50 py-2 pl-3 pr-8 text-base text-neutral-800 dark:border-white/[0.12] dark:bg-raised dark:text-fg';
  const select = 'w-44 max-lg:w-auto max-lg:min-w-0 max-lg:flex-1 max-lg:basis-32';
  const options = (all, list) => [{ value: '', label: all }, ...list.map(o => ({ value: o.uuid, label: o.name }))];
  const value = (options, wanted) => (options.some(o => o.uuid === wanted) ? wanted : '');

  /** Table / grid / canvas switcher from the page (Blade), when the page has one. */
  function adopt(node, el) {
    if (!el) return;
    el.classList.add('max-lg:flex-wrap');
    node.append(el);
  }
</script>

<div use:dock data-ec-toolbar>
  <div class="flex min-w-0 items-center gap-2" class:hidden={mobile}>
    <BetaBadge />
    <span class="rounded-full border border-neutral-200 bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-500 dark:border-white/[0.12] dark:bg-white/[0.07] dark:text-fg-dim" class:hidden={!viewOnly} title={viewOnlyTitle}>View only</span>
  </div>
  <!-- Small screens: the actions wrap onto more rows instead of covering the title. -->
  <div class={mobile
    ? `flex min-w-0 items-center justify-between gap-2 [&_a]:flex [&_a]:min-h-11 [&_a]:items-center ${projectViews ? '[&_[data-ec-views]]:w-full [&_nav]:w-full [&_nav>*]:flex-1 [&_nav>*]:justify-center [&_nav>span]:flex [&_nav>span]:min-h-11 [&_nav>span]:items-center' : ''}`
    : 'ml-auto flex shrink-0 items-center gap-2 max-lg:min-w-0 max-lg:shrink max-lg:flex-wrap'}
    use:adopt={views}>
    {#if mobile && !projectViews}<span class="pl-1 text-sm font-semibold text-neutral-900 dark:text-fg">Canvas</span>{/if}
    {#if !mobile}
      <!-- Connect and server views: show the resources of one project and / or environment only. -->
      {#if projects.length > 1}
        <Select class={select} label="Filter by project" value={value(projects, filter.project)}
          options={options('All projects', projects)} onchange={project => onfilter({ project, environment: '' })} />
      {/if}
      {#if environments.length > 1}
        <Select class={select} label="Filter by environment" value={value(environments, filter.environment)}
          options={options('All environments', environments)} onchange={environment => onfilter({ ...filter, environment })} />
      {/if}
    {/if}
  </div>
  {#if mobile && (projects.length > 1 || environments.length > 1)}
    <div class="grid min-w-0 auto-cols-fr grid-flow-col gap-2 sm:landscape:w-80">
      {#if projects.length > 1}
        <select class={touchSelect} aria-label="Filter by project" value={value(projects, filter.project)}
          onchange={e => onfilter({ project: e.currentTarget.value, environment: '' })}>
          {#each options('All projects', projects) as option (option.value)}
            <option value={option.value}>{option.label}</option>
          {/each}
        </select>
      {/if}
      {#if environments.length > 1}
        <select class={touchSelect} aria-label="Filter by environment" value={value(environments, filter.environment)}
          onchange={e => onfilter({ ...filter, environment: e.currentTarget.value })}>
          {#each options('All environments', environments) as option (option.value)}
            <option value={option.value}>{option.label}</option>
          {/each}
        </select>
      {/if}
    </div>
  {/if}
</div>
