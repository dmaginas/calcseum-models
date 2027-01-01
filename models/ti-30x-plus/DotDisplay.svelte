<!--
  @component The display with its dots (ti30x-look.md, Display; dot-display.ts). A chequered cursor stays for about two
  seconds after the key that the engine refused, or until the next key.
-->
<script lang="ts">
  import { colors } from './colors';
  import { chequeredTime, drawDots, findDarkDots } from './dot-display';
  import { deflate, displayWindow, roundedRect } from './drawing';
  import type { Ti30xScreen } from './screen';

  let { screen }: { screen: Ti30xScreen } = $props();

  const radius = 8;

  /** The soft shadow inside the edge is darkest at the top: that of a frame around the window, 5 lower than it. */
  const shadowMargin = 40;
  const shadow = `${roundedRect(deflate(displayWindow, -shadowMargin))} ` +
    roundedRect({ ...displayWindow, y: displayWindow.y + 5 }, radius);

  /** The blur of a shadow with a radius of 20, as in the desktop app. */
  const blur = 6.27;

  /** The screen whose chequered cursor has had its time. */
  let over: Ti30xScreen | null = $state.raw(null);

  const isChequered = $derived(screen.cursorFull && over !== screen);
  const d = $derived(drawDots(findDarkDots(screen, isChequered)));

  $effect(() => {
    const shown = screen;
    if (!shown.cursorFull) {
      return undefined;
    }

    const timer = setTimeout(() => (over = shown), chequeredTime);
    return () => clearTimeout(timer);
  });
</script>

<g pointer-events="none">
  <defs>
    <clipPath id="ti30x-pane">
      <rect {...displayWindow} rx={radius} />
    </clipPath>
    <filter id="ti30x-pane-shadow" filterUnits="userSpaceOnUse" {...deflate(displayWindow, -shadowMargin)}>
      <feGaussianBlur stdDeviation={blur} />
    </filter>
  </defs>
  <rect {...displayWindow} rx={radius} fill={colors.pane} />
  <g clip-path="url(#ti30x-pane)">
    <path d={shadow} fill={colors.paneShadow} fill-rule="evenodd" filter="url(#ti30x-pane-shadow)" />
  </g>
  <path {d} data-testid="dots" fill={colors.dots} />
</g>
