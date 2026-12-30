<script lang="ts">
  import { t } from './i18n.svelte.ts'

  /** The flag of a country. Its address says nothing of which one. */
  let { address, small = false }: { address: string; small?: boolean } = $props()
</script>

<img class={{ small }} src={address} alt={small ? '' : t('theFlag')} />

<style>
  img {
    display: block;
    max-width: 100%;
    /* The room it is given by its place. */
    height: var(--flag, 8rem);
    object-fit: contain;
    /* The edge of a white flag. */
    filter: drop-shadow(0 0 1px #000a);
  }
  .small {
    height: 1.4em;
    width: 2.3em;
    flex: none;
  }
</style>
