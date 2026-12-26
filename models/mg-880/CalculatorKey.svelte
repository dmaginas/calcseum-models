<!-- @component A cap in a black frame (mg880-look.md, Keys). It counts when it goes down, as in the desktop app. -->
<script lang="ts">
  import { deflate, light } from './drawing';
  import type { KeyPlace } from './key-places';
  import { findLabel } from './labels';

  interface Props {
    place: KeyPlace;
    isDown: boolean;
    onpress: (event: PointerEvent) => void;
  }

  let { place, isDown, onpress }: Props = $props();

  const capMargin = 7;
  const capRadius = 5;
  const edgeWidth = 1.5;
  const travel = 3;

  const names: Partial<Record<string, string>> = {
    '.': 'decimal point, AIM', '+': 'plus, FIRE', '-': 'minus', '×': 'times', '÷': 'divided by', '%': 'percent', '=': 'equals',
    MR: 'memory recall', 'M-': 'memory minus', 'M+': 'memory plus', C: 'clear', AC: 'all clear',
  };

  const colors = $derived(place.key === 'GAME' ? { cap: '#3C6CC0', edge: '#6D93D6' } : { cap: '#5C5B52', edge: '#7D7C72' });
  const cap = $derived(deflate(place.frame, capMargin));
  const label = $derived(findLabel(place.key));
</script>

<!-- The computer keyboard belongs to the window, so a key takes no focus. -->
<!-- svelte-ignore a11y_interactive_supports_focus -->
<g role="button" aria-label={names[place.key] ?? place.key} data-key={place.key} data-down={isDown} onpointerdown={onpress}>
  <rect {...place.frame} rx="9" fill="#22221E" />
  <g transform={isDown ? `translate(0 ${travel})` : undefined}>
    <!-- The lighter edge stays visible at the top and at the left. -->
    <rect {...cap} rx={capRadius} fill={colors.edge} />
    <rect
      x={cap.x + edgeWidth} y={cap.y + edgeWidth} width={cap.width - edgeWidth} height={cap.height - edgeWidth}
      rx={capRadius} fill={colors.cap}
    />
    {#if isDown}
      <rect {...cap} rx={capRadius} fill-opacity="0.25" />
    {/if}
    <g transform="translate({cap.x + cap.width / 2} {cap.y + cap.height / 2})">
      <path d={label.lines} fill="none" stroke={light} stroke-width="4.5" stroke-linecap="square" stroke-linejoin="round" />
      {#each label.squares as { y, size } (y)}
        <rect x={-size / 2} y={y - size / 2} width={size} height={size} fill={light} />
      {/each}
    </g>
  </g>
</g>

<style>
  [role='button'] {
    cursor: pointer;
  }
</style>
