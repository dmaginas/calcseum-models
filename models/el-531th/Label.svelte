<!-- @component Parts of the same colour, see label-part.ts. -->
<script lang="ts">
  import type { LabelPart } from './label-part';

  let { parts, color }: { parts: readonly LabelPart[]; color: string } = $props();
</script>

{#each parts as { d, stroke, isFilled, isEvenOdd }, i (i)}
  <path
    {d}
    fill={isFilled ? color : 'none'}
    fill-rule={isEvenOdd ? 'evenodd' : undefined}
    stroke={stroke > 0 ? color : undefined}
    stroke-width={stroke > 0 ? stroke : undefined}
    stroke-miterlimit="3"
  />
{/each}
