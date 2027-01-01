<!-- @component Parts of the same colour, see label-part.ts. -->
<script lang="ts">
  import type { LabelPart } from './label-part';

  let { parts, color }: { parts: readonly LabelPart[]; color: string } = $props();
</script>

{#each parts as { d, stroke, isFilled }, i (i)}
  <path
    {d}
    fill={isFilled ? color : 'none'}
    stroke={stroke > 0 ? color : undefined}
    stroke-width={stroke > 0 ? stroke : undefined}
    stroke-miterlimit="3"
  />
{/each}
