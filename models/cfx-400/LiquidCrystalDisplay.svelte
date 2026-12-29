<!--
  @component The LCD with its own segments (cfx400-look.md, Display), as LiquidCrystalDisplay.cs of Calcseum; unlit segments
  are invisible. While the light is on, the pane is yellow. For tests, `data-place` and `data-segment` name each lit part.
-->
<script lang="ts">
  import type { Cfx400Display } from './display';
  import { origin, roundedRect } from './drawing';
  import { displayColors, findLitParts, indicatorRow, pane } from './liquid-crystal-display';

  interface Props {
    display: Cfx400Display;

    /** The flashing position of the setting is dark: in the second half of each second. */
    hidesSetting: boolean;

    /** What the display shows, for screen readers and tests. */
    label: string;
  }

  let { display, hidesSetting, label }: Props = $props();

  const segment = displayColors.segment;
  const parts = $derived(findLitParts(display, hidesSetting));
  const background = $derived(display.isLit ? displayColors.lit : displayColors.dark);
</script>

<g transform="translate({origin} 0)" role="img" aria-label={label} data-lit={display.isLit}>
  <rect {...pane} rx="2" data-part="pane" fill={background.pane} />
  <path d={roundedRect(indicatorRow, 2, 0)} data-part="indicator-row" fill={background.indicatorRow} />
  {#each parts as { place, segment: name, d, stroke, isFilled }, i (i)}
    <path
      {d}
      data-place={place}
      data-segment={name}
      fill={isFilled ? segment : 'none'}
      stroke={stroke > 0 ? segment : undefined}
      stroke-width={stroke > 0 ? stroke : undefined}
      stroke-miterlimit="2"
    />
  {/each}
</g>
