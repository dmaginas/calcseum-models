<!--
  @component Everything that does not move (cfx400-look.md), as CaseDrawing.cs of Calcseum: the two parts of the watch head
  with the bar between them, the black panel around the LCD with its labels and colour strips, and the key panel with its rim
  and grid. The bracelet is not drawn.
-->
<script lang="ts">
  import { colors } from './colors';
  import {
    bar, gridColumns, gridRows, lowerPart, origin, roundedRect, silverLine, squares, strips, upperPart,
  } from './drawing';
  import { frontLabels } from './front-labels';
  import Label from './Label.svelte';

  const [left, right] = [gridColumns[0], gridColumns[4]];
  const [top, bottom] = [gridRows[0], gridRows[4]];
  const gridLines = [
    ...gridColumns.slice(1, -1).map((x) => `M ${x},${top} V ${bottom}`), ...gridRows.slice(1, -1).map((y) => `M ${left},${y} H ${right}`),
  ].join(' ');
</script>

<g transform="translate({origin} 0)" data-part="case">
  <!-- The bar: chrome, then two light stripes with dark lines between them. -->
  <rect {...bar} fill={colors.darkEdge} />
  <rect {...bar} height="7" fill={colors.chrome} />
  <rect {...bar} y="199" height="8" fill={colors.light} />
  <rect {...bar} y="210" height="3" fill={colors.light} />
  <path d={roundedRect(upperPart, 13, 10)} fill={colors.chrome} stroke={colors.darkEdge} />
  <path d={roundedRect(lowerPart, 10, 23)} fill={colors.chrome} stroke={colors.darkEdge} />

  <rect x="24.5" y="8.5" width="291" height="169" rx="20.5" fill={colors.bevel} />
  <rect x="27" y="11" width="286" height="164" rx="18" fill={colors.panel} />
  <path d={silverLine} fill="none" stroke={colors.silver} stroke-width="1.5" />
  {#each strips as { box, color } (box.y)}
    <rect {...box} fill={color} />
  {/each}
  {#each squares as square, i (i)}
    <rect {...square} fill={colors.light} />
  {/each}
  {#each frontLabels as { parts, color }, i (i)}
    <Label {parts} {color} />
  {/each}

  <!-- The rim, 7 wide, drawn as a line along its middle; the key panel; the grid of thin lines. -->
  <rect x="23.5" y="229.5" width="293" height="178" rx="9.5" fill="none" stroke={colors.rim} stroke-width="7" />
  <rect x="27" y="235" width="286" height="167" rx="8" fill={colors.keyPanel} />
  <g fill="none" stroke={colors.grid} stroke-width="1.3">
    <rect x={left} y={top} width={right - left} height={bottom - top} rx="3" />
    <path d={gridLines} />
  </g>
</g>
