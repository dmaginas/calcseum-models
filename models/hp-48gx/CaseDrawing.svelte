<!--
  @component Everything that does not move: the case, the front, and the labels beside the keys (hp48gx-look.md, Drawing
  area), as CaseDrawing.cs of Calcseum.
-->
<script lang="ts">
  import {
    caseOutline, digitFields, drawingSize, type Field, frontOutline, grooveLight, grooveOutline, lowerPartTop, menuBandTop,
    recessTop, roundedRect, shiftField, slope, stepHeight,
  } from './drawing';
  import { frontLabels } from './front-labels';
  import Label from './Label.svelte';

  /** The shadow around the dark top of the recess: as far as it reaches, and how soft it is (BoxShadow of Avalonia). */
  const spread = 12;
  const softness = 5;

  const recess = {
    x: recessTop.x - spread, y: recessTop.y - spread, width: recessTop.width + 2 * spread, height: recessTop.height + 2 * spread,
  };
  const fieldPath = ({ box, radii }: Field) => roundedRect(box, ...radii);
</script>

<defs>
  <clipPath id="hp48gx-front">
    <path d={frontOutline} />
  </clipPath>
  <linearGradient id="hp48gx-groove-light" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#6A6866" stop-opacity="0" />
    <stop offset="0.7" stop-color="#6A6866" />
  </linearGradient>
  <linearGradient id="hp48gx-slope" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#A4998B" />
    <stop offset="0.4" stop-color="#B1A493" />
    <stop offset="0.8" stop-color="#C5B4A0" />
    <stop offset="0.92" stop-color="#CDBEA9" />
    <stop offset="1" stop-color="#8C9596" />
  </linearGradient>
  <filter
    id="hp48gx-recess"
    filterUnits="userSpaceOnUse"
    x={recess.x - 4 * softness}
    y={recess.y - 4 * softness}
    width={recess.width + 8 * softness}
    height={recess.height + 8 * softness}
  >
    <feGaussianBlur stdDeviation={softness} />
  </filter>
</defs>
<path d={caseOutline} fill="#4C4E51" />
<path d="M 304.5,12 L 316,32 L 293,32 Z" fill="#3B3D42" />
<path d={grooveOutline} fill="#393636" />
<path d={grooveLight} fill="none" stroke="url(#hp48gx-groove-light)" stroke-width="3" />
<g clip-path="url(#hp48gx-front)">
  <rect width={drawingSize.width} height={lowerPartTop} fill="#707978" />
  <rect y={lowerPartTop} width={drawingSize.width} height={drawingSize.height - lowerPartTop} fill="#4F5555" />
  <rect y={menuBandTop} width={drawingSize.width} height={stepHeight} fill="#545B5D" />
  <rect y={lowerPartTop} width={drawingSize.width} height={stepHeight} fill="#4C5354" />
  <rect {...recess} fill="#42484B" filter="url(#hp48gx-recess)" />
  <rect {...recessTop} fill="#42484B" />
  <path d={slope} fill="url(#hp48gx-slope)" />
  {#each digitFields as field, i (i)}
    <path d={fieldPath(field)} fill="#6D7474" />
  {/each}
  <path d={fieldPath(shiftField)} fill="#717877" />
</g>
{#each frontLabels as { parts, color }, i (i)}
  <Label {parts} {color} />
{/each}
