<!--
  @component Only for the tests: the display of the EL-531TH shows any content, which the calculator itself never does.
  The test sends the content as JSON in the name of a key, for example `{"equation":"12+3","number":"15.","signs":256}`.
  What it leaves out is empty.
-->
<script lang="ts">
  import type { Key } from '../../../shared/calcseum.js';
  import type { El531thDisplay } from '../display';
  import { drawingSize } from '../drawing';
  import LiquidCrystalDisplay from '../LiquidCrystalDisplay.svelte';

  const empty: El531thDisplay = { equation: '', cursorPlace: null, cursorForm: 'Insert', number: '', exponent: '', signs: 0 };

  let text = $state('');
  let content = $state.raw(empty);

  export function show({ key }: Key): void {
    try {
      content = { ...empty, ...JSON.parse(key) };
      text = key;
    } catch {
      // Another key, for example a keyup without content
    }
  }
</script>

<svg viewBox="0 0 {drawingSize.width} {drawingSize.height}" data-content={text}>
  <LiquidCrystalDisplay {content} />
</svg>

<style>
  svg {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
