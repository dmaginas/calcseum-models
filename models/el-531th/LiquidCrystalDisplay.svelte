<!--
  @component The LCD (el531th-look.md, Display): signs at the top, the equation in 12 places of dots, and the number in
  11 places of slanted segments. Its label is the text of describeDisplay.
-->
<script lang="ts">
  import type { El531thDisplay } from './display';
  import { describeDisplay } from './display-text';
  import { displayWindow } from './drawing';
  import Label from './Label.svelte';
  import { drawDisplay, lit } from './liquid-crystal-display';

  let { content }: { content: El531thDisplay } = $props();

  const cornerRadius = 10;
  const rimWidth = 4;
  const { width, height } = displayWindow;

  const parts = $derived(drawDisplay(content));
</script>

<g
  role="img" aria-label={describeDisplay(content)} transform="translate({displayWindow.x} {displayWindow.y})"
  pointer-events="none"
>
  <defs>
    <!-- The glass lies deeper than the case, so its rim is dark at the top and at the left. -->
    <linearGradient
      id="el531th-pane" gradientUnits="userSpaceOnUse" x1={rimWidth} y1={rimWidth} x2={width + rimWidth}
      y2={height + rimWidth}
    >
      <stop offset="0" stop-color="#BBC7AF" />
      <stop offset="1" stop-color="#9FAD93" />
    </linearGradient>
    <clipPath id="el531th-pane-clip">
      <rect {width} {height} rx={cornerRadius} />
    </clipPath>
  </defs>
  <rect {width} {height} rx={cornerRadius} fill="#4E5A46" />
  <rect
    x={rimWidth} y={rimWidth} {width} {height} rx={cornerRadius} fill="url(#el531th-pane)"
    clip-path="url(#el531th-pane-clip)"
  />
  <Label {parts} color={lit} />
</g>
