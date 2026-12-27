<!-- @component A plain key: its opening, its cap, and its label in a system font. It goes down with the pointer. -->
<script lang="ts">
  import type { KeyPlace } from './key-places';

  interface Props {
    place: KeyPlace;
    isDown: boolean;
    onpress: (event: PointerEvent) => void;
  }

  let { place, isDown, onpress }: Props = $props();

  /** How far the cap goes down. */
  const travel = 4;

  const caps: Partial<Record<string, string>> = { LeftShift: '#8E6BA8', RightShift: '#3E9C93', Alpha: '#C9B649' };

  const names: Partial<Record<string, string>> = {
    "'": 'tick', '▲': 'up', '▼': 'down', '◀': 'left', '▶': 'right', '√x': 'square root', 'yˣ': 'y to the power of x',
    '1/x': 'reciprocal', '+/−': 'change sign', '⇐': 'backspace', 'α': 'alpha', '÷': 'divided by', '×': 'times',
    '−': 'minus', '+': 'plus', '.': 'decimal point', '↰': 'left shift', '↱': 'right shift',
  };

  const isMenuKey = $derived(place.area.height < 60);
  const cap = $derived(place.cap);
  const color = $derived(caps[place.key] ?? (isMenuKey ? '#E6E3DA' : '#3A3A3E'));
  const labelColor = $derived(isMenuKey || place.key === 'Alpha' ? '#2C2926' : '#F2EFE2');
  const fontSize = $derived(place.label.length > 3 ? 20 : 26);
</script>

<!-- The computer keyboard belongs to the window, so a key takes no focus. -->
<!-- svelte-ignore a11y_interactive_supports_focus -->
<g
  role="button"
  aria-label={names[place.label] ?? place.label}
  data-key={place.key}
  data-down={isDown}
  onpointerdown={onpress}
>
  <rect {...place.area} rx="6" fill="#2C2926" />
  <g transform={isDown ? `translate(0 ${travel})` : undefined}>
    <rect {...cap} rx="5" fill={color} />
    <text
      x={cap.x + cap.width / 2}
      y={cap.y + cap.height / 2}
      fill={labelColor}
      font-size={fontSize}
      text-anchor="middle"
      dominant-baseline="central"
    >{place.label}</text>
    {#if isDown}
      <rect {...cap} rx="5" fill-opacity="0.25" />
    {/if}
  </g>
</g>

<style>
  [role='button'] {
    cursor: pointer;
  }

  text {
    font-family: system-ui, sans-serif;
    font-weight: 600;
    pointer-events: none;
  }
</style>
