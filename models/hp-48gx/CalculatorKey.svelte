<!--
  @component A key: a cap in its opening (hp48gx-look.md, Keys), as CalculatorKey.cs of Calcseum. It counts when it goes
  down. Only the shape of the opening takes the mouse; a finger also takes the touch area around it, as on the HP-35.
-->
<script lang="ts">
  import { roundedRect } from './drawing';
  import { capColor, findKeyLabels } from './key-labels';
  import type { KeyPlace } from './key-places';
  import Label from './Label.svelte';

  interface Props {
    place: KeyPlace;
    isDown: boolean;
    onpress: (event: PointerEvent) => void;
  }

  let { place, isDown, onpress }: Props = $props();

  const openingRadius = 18;
  const capRadius = 14;
  const edgeWidth = 3;
  const travel = 3;

  /** For screen readers; the other keys are called by their label. */
  const names: Partial<Record<string, string>> = {
    "'": 'tick', '▲': 'up', '▼': 'down', '◀': 'left', '▶': 'right', '√x': 'square root', 'yˣ': 'y to the power of x',
    '1/x': 'reciprocal', '+/−': 'change sign', '⇐': 'backspace', 'α': 'alpha', '÷': 'divided by', '×': 'times',
    '−': 'minus', '+': 'plus', '.': 'decimal point', '↰': 'left shift', '↱': 'right shift',
  };

  const area = $derived(place.area);
  const cap = $derived(place.cap);
  const labels = $derived(findKeyLabels(place));
  const middle = $derived(area.x + area.width / 2);
  const notch = $derived(
    `M ${middle - 6.5},${area.y + 0.5} L ${middle + 6.5},${area.y + 0.5} L ${middle + 8},${area.y + 7.5} ` +
      `L ${middle - 8},${area.y + 7.5} Z`,
  );
  const capPath = $derived(roundedRect(cap, capRadius));
  const clipId = $derived(`hp48gx-cap-${place.key}`);

  function touch(event: PointerEvent): void {
    if (event.pointerType === 'touch') {
      onpress(event);
    }
  }
</script>

<!-- Only for a finger, because the keys are small on a phone. The mouse needs the key itself. -->
<rect {...place.touchArea} data-part="touch-area" fill="transparent" onpointerdown={touch} role="presentation" />
<!-- The computer keyboard belongs to the window, so a key takes no focus. -->
<!-- svelte-ignore a11y_interactive_supports_focus -->
<g role="button" aria-label={names[place.label] ?? place.label} data-key={place.key} data-down={isDown} onpointerdown={onpress}>
  <rect {...area} rx={openingRadius} data-part="opening" fill="#2C2926" />
  <path d={notch} fill="#5C5D5C" />
  <g transform={isDown ? `translate(0 ${travel})` : undefined}>
    <clipPath id={clipId}>
      <path d={capPath} />
    </clipPath>
    <!-- The light line at the upper edge is what the cap leaves free of itself when it is moved down. -->
    <path d={capPath} fill="#C5BEB0" />
    <g clip-path="url(#{clipId})">
      <path d={capPath} transform="translate(0 {edgeWidth})" fill={capColor} />
    </g>
    {#each labels as { parts, color }, i (i)}
      <Label {parts} {color} />
    {/each}
    {#if isDown}
      <path d={capPath} fill="#000" fill-opacity="0.25" />
    {/if}
  </g>
</g>

<style>
  [role='button'] {
    cursor: pointer;
  }
</style>
