<!-- @component Parts of the same colour, see label-part.ts. The lines have the pen of Paint.Line in Calcseum. -->
<script lang="ts">
  import type { LabelPart } from './label-part';

  let { parts, color }: { parts: readonly LabelPart[]; color: string } = $props();
</script>

{#each parts as { d, stroke, isFilled, hasRoundEnds }, i (i)}
  <path
    {d}
    fill={isFilled ? color : 'none'}
    stroke={stroke > 0 ? color : undefined}
    stroke-width={stroke > 0 ? stroke : undefined}
    stroke-linecap={hasRoundEnds ? 'round' : undefined}
    stroke-miterlimit="2"
  />
{/each}
