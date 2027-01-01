<!--
  @component An invisible area around each key, only for a finger (touch-areas.ts). It lies under all keys; the mouse needs
  the key itself.
-->
<script lang="ts">
  import { polygon } from './drawing';
  import type { Ti30xKey } from './key';
  import { touchAreas } from './touch-areas';

  let { onpress }: { onpress: (event: PointerEvent, key: Ti30xKey) => void } = $props();

  function touch(event: PointerEvent, key: Ti30xKey): void {
    if (event.pointerType === 'touch') {
      onpress(event, key);
    }
  }
</script>

{#each touchAreas as { key, corners } (key)}
  <path
    d={polygon(...corners)} data-touch-area={key} fill="transparent" role="presentation"
    onpointerdown={(event) => touch(event, key)}
  />
{/each}
