<!--
  @component Only for the tests: the display of the MG-880 shows any text at any position, which the calculator itself never
  does. The test sends the text as the name of a key, and after a bar the signs: `8888|M`.
-->
<script lang="ts">
  import type { Key } from '../../../shared/calcseum.js';
  import { drawingSize } from '../drawing';
  import LiquidCrystalDisplay from '../LiquidCrystalDisplay.svelte';

  let content = $state('');

  const [text = '', sign] = $derived(content.split('|'));

  export function show({ key }: Key): void {
    content = key;
  }
</script>

<svg viewBox="0 0 {drawingSize.width} {drawingSize.height}" data-content={content}>
  <LiquidCrystalDisplay {text} isGameOver={sign === 'GAME OVER'} hasMemory={sign === 'M'} hasConstant={sign === 'K'} />
</svg>

<style>
  svg {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
