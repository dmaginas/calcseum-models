<!--
  @component A key (ti30x-look.md, Keys), also an arrow key, which is a quarter of the pad. It counts when it goes down, as
  on the other models. Only its shape takes the mouse. The edge of the cap comes from the gradients of the case drawing.
-->
<script lang="ts">
  import { findQuarter, isArrow } from './arrow-pad';
  import { keyColors } from './colors';
  import { type Radii, roundedRect } from './drawing';
  import { findKeyLabel } from './key-labels';
  import type { KeyPlace } from './key-places';
  import Label from './Label.svelte';

  interface Props {
    place: KeyPlace;
    isDown: boolean;
    onpress: (event: PointerEvent) => void;
  }

  let { place, isDown, onpress }: Props = $props();

  const edgeWidth = 2;
  const travel = 3;

  const colors = $derived(keyColors[place.color]);
  const label = $derived(findKeyLabel(place));
  const isQuarter = $derived(isArrow(place.key));
  const shape = $derived(isArrow(place.key) ? findQuarter(place.key) : roundedRect(place.area, place.radii));
  const inner = $derived(findInner(place));

  /** The cap without its edge, which is only at the top and beside the upper corners. */
  function findInner({ area: { x, y, width, height }, radii }: KeyPlace): string {
    const [upperLeft, upperRight, lowerRight, lowerLeft] = typeof radii === 'number' ? [radii, radii, radii, radii] : radii;
    const corners: Radii = [upperLeft - edgeWidth, upperRight - edgeWidth, lowerRight, lowerLeft];
    return roundedRect({ x: x + edgeWidth, y: y + edgeWidth, width: width - 2 * edgeWidth, height: height - edgeWidth }, corners);
  }
</script>

<!-- The computer keyboard belongs to the window, so a key takes no focus. -->
<!-- svelte-ignore a11y_interactive_supports_focus -->
<g role="button" aria-label={place.name} data-key={place.key} data-down={isDown} onpointerdown={onpress}>
  {#if isQuarter}
    <!-- The case drawing has the cap of the pad. It does not move. -->
    <path d={shape} data-part="shape" fill="transparent" />
    <Label parts={label.parts} color={label.color} />
    {#if isDown}
      <path d={shape} fill-opacity="0.25" />
    {/if}
  {:else}
    <g transform={isDown ? `translate(0 ${travel})` : undefined}>
      <path d={shape} data-part="shape" fill={colors.edge ? `url(#ti30x-key-edge-${place.color})` : colors.cap} />
      {#if colors.edge}
        <path d={inner} fill={colors.cap} />
      {/if}
      <Label parts={label.parts} color={label.color} />
      {#if isDown}
        <path d={shape} fill-opacity="0.25" />
      {/if}
    </g>
  {/if}
</g>

<style>
  [role='button'] {
    cursor: pointer;
  }
</style>
