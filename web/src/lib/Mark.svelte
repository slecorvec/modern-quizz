<script lang="ts">
  /** A choice is told by its letter, its shape and its colour: never by colour alone. */
  let { index }: { index: number } = $props()
</script>

<span class="mark" aria-hidden="true">
  <svg viewBox="0 0 24 24">
    {#if index === 0}<circle cx="12" cy="12" r="11" />
    {:else if index === 1}<path d="M12 1l11.5 21H.5z" />
    {:else if index === 2}<rect x="1.5" y="1.5" width="21" height="21" rx="2" />
    {:else}<path d="M12 0l12 12-12 12L0 12z" />{/if}
  </svg>
  <b class={{ low: index === 1 }}>{'ABCD'[index]}</b>
</span>

<style>
  .mark {
    position: relative;
    display: inline-grid;
    place-items: center;
    width: 2em;
    height: 2em;
    flex: none;
  }
  svg {
    position: absolute;
    inset: 0;
    fill: #fff;
  }
  b {
    position: relative;
    color: #14224a;
    font-weight: 800;
    font-size: 0.95em;
    line-height: 1;
  }
  .low {
    padding-top: 0.45em;
    font-size: 0.8em;
  }
</style>
