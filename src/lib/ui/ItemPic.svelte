<script lang="ts">
  /** An item's picture: him wearing it, painted by the scene's own code (tools/items/render.py) and shipped in public/items. */
  import type { Item } from '../econ/econ';
  let { item, size = 72, dim = false }: { item: Item; size?: number; dim?: boolean } = $props();
</script>
<span class="pic" class:dim style:width={size + 'px'} style:height={size + 'px'} aria-hidden="true"><img src={`./items/${item.id}.webp`} alt="" width={size} height={size} loading="lazy" decoding="async" draggable="false" /></span>
<style>
  .pic { display: block; flex: none; overflow: hidden; border-radius: 6px; background: linear-gradient(#2c2348, #5a3448); }
  img { display: block; width: 100%; height: 100%; object-fit: cover; }
  .dim img { filter: brightness(.5) saturate(.75); }
</style>
