<!--
  @component A cell of the printed key foil with its labels, or a button of the case (cfx400-look.md, Keys and Buttons), as
  CalculatorKey.cs of Calcseum. The foil has no caps, so a key is only its labels on the key panel; while it is down, the cell
  gets lighter, and a button darker (own choice). It counts when it goes down.
-->
<script lang="ts">
  import { colors } from './colors';
  import { origin } from './drawing';
  import type { Cfx400Key } from './key';
  import { findKeyLabels } from './key-labels';
  import { buttonShapes, type KeyPlace } from './key-places';
  import Label from './Label.svelte';

  interface Props {
    place: KeyPlace;
    isDown: boolean;
    onpress: (event: PointerEvent) => void;
  }

  let { place, isDown, onpress }: Props = $props();

  /** For screen readers; the digits are called by their label. */
  const names: Partial<Record<Cfx400Key, string>> = {
    Point: 'decimal point', Add: 'plus', Subtract: 'minus', Multiply: 'times', Divide: 'divided by', Equals: 'equals',
    B: 'B, C/ADJ', C: 'C, MODE/AC', L: 'L, LIGHT/F1', A: 'A, F2/INV',
  };

  /** Half of the line of the grid, which stays free of the light. */
  const lineHalf = 0.65;

  const area = $derived(place.area);
  const button = $derived(buttonShapes[place.key]);
  const labels = $derived(button ? [] : findKeyLabels(place));
  const clipId = $derived(`cfx400-button-${place.key}`);
</script>

<!-- The computer keyboard belongs to the window, so a key takes no focus. -->
<!-- svelte-ignore a11y_interactive_supports_focus -->
<g
  role="button"
  aria-label={names[place.key] ?? place.label}
  data-key={place.key}
  data-down={isDown}
  onpointerdown={onpress}
  oncontextmenu={(event) => event.preventDefault()}
>
  <!-- Transparent, but it takes the press over its whole area. -->
  <rect {...area} data-part="area" fill="transparent" />
  {#if isDown && !button}
    <rect
      x={area.x + lineHalf} y={area.y + lineHalf} width={area.width - 2 * lineHalf} height={area.height - 2 * lineHalf}
      data-part="pressed" fill="#FFF" fill-opacity="0.16"
    />
  {/if}
  <g transform="translate({origin} 0)">
    {#if button}
      <!-- The edge lies inside the button: only the inner half of its line is visible. -->
      <clipPath id={clipId}>
        <path d={button} />
      </clipPath>
      <path
        d={button} data-part="button" clip-path="url(#{clipId})" fill={isDown ? colors.pressedButton : colors.button}
        stroke={colors.buttonEdge} stroke-width="2"
      />
    {/if}
    {#each labels as { name, parts, color } (name)}
      <g data-label={name}>
        <Label {parts} {color} />
      </g>
    {/each}
  </g>
</g>

<style>
  [role='button'] {
    cursor: pointer;
    touch-action: none; /* A small move of a held finger would else end the hold of B or L. */
  }
</style>
