<!--
  @component Only for the tests: the case and the display of the HP 48GX with any picture, without a program. The test
  sends the picture as JSON in the name of a key, for example `{"pixels":"0110…","annunciators":4}`: 131 × 64 digits
  row by row, 1 = dark. What it leaves out is empty.
-->
<script lang="ts">
  import type { Key } from '../../../shared/calcseum.js';
  import CaseDrawing from '../CaseDrawing.svelte';
  import { drawingSize } from '../drawing';
  import LiquidCrystalDisplay from '../LiquidCrystalDisplay.svelte';
  import { Hp48gxPicture } from '../picture';

  let text = $state('');
  let picture: Hp48gxPicture | undefined = $state.raw();

  export function show({ key }: Key): void {
    try {
      const { pixels = '', annunciators = 0 } = JSON.parse(key) as { pixels?: string; annunciators?: number };
      const dark = new Uint8Array(Hp48gxPicture.width * Hp48gxPicture.height);
      for (let i = 0; i < pixels.length; i++) {
        dark[i] = pixels[i] === '1' ? 1 : 0;
      }

      picture = new Hp48gxPicture(dark, annunciators);
      text = key;
    } catch {
      // Another key, for example a keyup without content
    }
  }
</script>

<div role="group" aria-label="HP 48GX" data-content={text}>
  <svg viewBox="0 0 {drawingSize.width} {drawingSize.height}">
    <CaseDrawing />
  </svg>
  <LiquidCrystalDisplay {picture} />
</div>

<style>
  div {
    position: relative;
    /* A little more than the proportions, so that a frame of exactly them is filled to its edges, without rounding. */
    width: min(100vw, calc(100vh * 808 / 1797 + 0.1px));
    height: min(100vh, calc(100vw * 1797 / 808 + 0.1px));
    margin: auto;
  }

  svg {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
