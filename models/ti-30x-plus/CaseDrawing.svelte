<!--
  @component Everything that does not move: the case, the front with its labels, the solar cell, the gaps around the keys,
  and the arrow pad (ti30x-look.md, Drawing area).
-->
<svelte:options runes />

<script lang="ts">
  import { isArrow, pad, padRadius } from './arrow-pad';
  import { colors, type KeyColor, keyColors } from './colors';
  import { caseOutline, deflate, drawingSize, type Radii, roundedRect } from './drawing';
  import { frontLabels } from './front-labels';
  import { keyPlaces } from './key-places';
  import Label from './Label.svelte';

  const front = { x: 9, y: 16, width: 782, height: 1668 };
  const seamY = 644;
  const thinLine = 2;
  const solarCell = { x: 103, y: 100, width: 594, height: 127 };
  const solarLines = [187, 272, 357, 443, 528, 614];
  const gapWidth = 4;

  /** The ridge beside the key on has the colour of the front; its lighter edge is that of the dark keys. */
  const guard = { x: 91, y: 1496, width: 9, height: 66 };

  /** The white edge is lighter at the top, down to the end of the round corners. */
  const edgeEnd = 99 / drawingSize.height;

  /** The line at the upper edge of a cap follows the round corners and ends below them. */
  const keyEdgeEnd = 0.25;

  const edges = (Object.keys(keyColors) as KeyColor[]).map((name) => ({ name, ...keyColors[name] }));

  /** The gap around a cap has round corners with the same centres. */
  function widen(radii: Radii): Radii {
    if (typeof radii === 'number') {
      return radii + gapWidth;
    }

    const [upperLeft, upperRight, lowerRight, lowerLeft] = radii;
    return [upperLeft + gapWidth, upperRight + gapWidth, lowerRight + gapWidth, lowerLeft + gapWidth];
  }

  const gaps = [
    ...keyPlaces.filter(({ key }) => !isArrow(key)).map(({ area, radii }) => ({ area, radii })),
    { area: pad, radii: padRadius },
  ].map(({ area, radii }) => roundedRect(deflate(area, -gapWidth), widen(radii)));
</script>

<defs>
  <linearGradient id="ti30x-case-edge" x1="0" y1="0" x2="0" y2={edgeEnd}>
    <stop offset="0" stop-color={colors.edgeTop} />
    <stop offset="1" stop-color={colors.edge} />
  </linearGradient>
  <!-- For all keys of a colour. -->
  {#each edges as { name, cap, edge } (name)}
    {#if edge}
      <linearGradient id="ti30x-key-edge-{name}" x1="0" y1="0" x2="0" y2={keyEdgeEnd}>
        <stop offset="0" stop-color={edge} />
        <stop offset="1" stop-color={cap} />
      </linearGradient>
    {/if}
  {/each}
</defs>

<g pointer-events="none">
  <path id="ti30x-outline" d={caseOutline} fill="url(#ti30x-case-edge)" />
  <rect {...front} rx="85" fill={colors.front} />
  <rect x={front.x} y={seamY - thinLine / 2} width={front.width} height={thinLine} fill={colors.seam} />
  <path d={roundedRect(solarCell, [22, 22, 5, 5])} fill={colors.solarCell} />
  {#each solarLines as x (x)}
    <rect x={x - thinLine / 2} y={solarCell.y} width={thinLine} height={solarCell.height} fill={colors.solarLine} />
  {/each}
  {#each gaps as d (d)}
    <path {d} fill={colors.gap} />
  {/each}
  <rect {...pad} rx={padRadius} fill={colors.pad} />
  <rect {...guard} rx="3" fill={colors.front} />
  <rect {...deflate(guard, 0.75)} rx="2.25" fill="none" stroke="#797980" stroke-opacity="0.5" stroke-width="1.5" />
  {#each frontLabels as { color, parts }, i (i)}
    <Label {parts} {color} />
  {/each}
</g>
