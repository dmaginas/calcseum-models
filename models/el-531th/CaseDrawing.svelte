<!--
  @component Everything that does not move: the case, the front, and the labels beside the keys (el531th-look.md, Drawing
  area).
-->
<svelte:options runes />

<script lang="ts">
  import { caseOutline, deflate, roundedRect } from './drawing';
  import { frontLabels } from './front-labels';
  import { keyPlaces } from './key-places';
  import { findShape, isArrow } from './key-shapes';
  import Label from './Label.svelte';

  const frontLineWidth = 2.5;
  const arrowFieldWidth = 8;

  /** The white upper part of the front; its outline is the thin dark line. */
  const upperPart =
    'M 21,479 C 22,440 24,400 24,360 V 87 C 24,56 48,31 78,30 Q 400,18 722,30 C 752,31 776,56 776,87 V 360 ' +
    'C 776,400 778,440 779,479 Z';

  const blackField =
    'M 21,479 H 779 C 780,520 786,560 786,600 V 1520 C 786,1556 757,1584 721,1585 ' +
    'Q 400,1599 79,1585 C 43,1584 14,1556 14,1520 V 600 C 14,560 20,520 21,479 Z';

  /** The edge of the case gets darker towards the outside: lines along the outline, of which half is visible. */
  const edgeSteps = [
    { color: '#F0F0F0', width: 20 },
    { color: '#DFDFDF', width: 16 },
    { color: '#D4D4D4', width: 8 },
  ];

  const black = '#282A29';
  const arrowFieldColor = '#101010';

  const arrowShapes = keyPlaces.filter(({ key }) => isArrow(key)).map(findShape);

  /** The space between the arrow keys is not darker than the front. */
  const arrowCentre = { x: 305, y: 590, width: 192, height: 64 };

  /** Around each key, the black field is a little darker: a blurred shadow, 3 larger and 2 lower than the key. */
  const shadowSpread = 3;
  const shadowOffset = 2;
  const shadows = keyPlaces
    .filter(({ radius }) => radius > 0)
    .map(({ area, radius }) => {
      const shadow = { ...deflate(area, -shadowSpread), y: area.y - shadowSpread + shadowOffset };
      return { shadow: roundedRect(shadow, radius + shadowSpread), key: roundedRect(area, radius) };
    });
</script>

<defs>
  <clipPath id="el531th-case">
    <path d={caseOutline} />
  </clipPath>
  <clipPath id="el531th-upper-part">
    <path d={upperPart} />
  </clipPath>
  <!-- The light edge of a cap, for all keys. -->
  <linearGradient id="el531th-key-edge" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#8E8F91" />
    <stop offset="1" stop-color="#454647" />
  </linearGradient>
  <!-- The blur of a shadow with a radius of 10, as in the desktop app. -->
  <filter id="el531th-key-shadow" x="-10%" y="-10%" width="120%" height="120%">
    <feGaussianBlur stdDeviation="3.39" />
  </filter>
</defs>

<path id="el531th-outline" d={caseOutline} fill="#FFFFFF" />
<g clip-path="url(#el531th-case)" fill="none" stroke-miterlimit="3">
  {#each edgeSteps as { color, width } (width)}
    <path d={caseOutline} stroke={color} stroke-width={width} />
  {/each}
</g>

<path d={upperPart} fill="#F6F6F5" />
<g clip-path="url(#el531th-upper-part)" fill="none" stroke="#A0A0A0" stroke-miterlimit="3">
  <path d={upperPart} stroke-opacity="0.15" stroke-width="20" />
  <path d={upperPart} stroke-opacity="0.25" stroke-width="11" />
</g>
<path d={upperPart} fill="none" stroke="#303030" stroke-width={frontLineWidth} stroke-miterlimit="3" />

<path d={blackField} fill={black} stroke={arrowFieldColor} stroke-width={frontLineWidth} stroke-miterlimit="3" />
{#each arrowShapes as d (d)}
  <path {d} fill={arrowFieldColor} stroke={arrowFieldColor} stroke-width={2 * arrowFieldWidth} stroke-linejoin="round" />
{/each}
<rect {...arrowCentre} fill={black} />
<g filter="url(#el531th-key-shadow)" fill="#000000" fill-opacity="0.588">
  {#each shadows as { shadow } (shadow)}
    <path d={shadow} />
  {/each}
</g>
{#each shadows as { key } (key)}
  <path d={key} fill={black} />
{/each}

{#each frontLabels as { color, parts }, i (i)}
  <Label {parts} {color} />
{/each}
