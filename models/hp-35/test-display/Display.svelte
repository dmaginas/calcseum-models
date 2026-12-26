<!--
  @component Only for the tests: the display of the HP-35 shows the character of the last computer key at all 15
  positions, which the calculator itself never does.
-->
<script lang="ts">
  import type { Key } from '../../../shared/calcseum.js';
  import { drawingSize } from '../drawing';
  import SevenSegmentDisplay from '../SevenSegmentDisplay.svelte';

  let text = $state('');

  export function show({ key }: Key): void {
    text = key.repeat(15);
  }
</script>

<svg viewBox="0 0 {drawingSize.width} {drawingSize.height}" data-text={text}>
  <rect width={drawingSize.width} height={drawingSize.height} fill="#100202" />
  <SevenSegmentDisplay {text} />
</svg>

<style>
  svg {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
