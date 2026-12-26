<!-- @component A small label of the front or a sign of the LCD, drawn as lines with an even stroke. -->
<script lang="ts">
  import { dark } from './drawing';
  import { type LabelBounds, renderText } from './line-label';

  interface Props extends Pick<LabelBounds, 'x' | 'y' | 'width'> {
    text: string;
    height?: number;
    color?: string;
    stroke?: number;
    gap?: number;
  }

  let { text, x, y, width, height = 12, color = dark, stroke = 1.8, gap = 1.8 }: Props = $props();

  const paths = $derived(renderText(text, { x, y, width, height }, stroke, gap));
</script>

<g fill="none" stroke={color} stroke-width={stroke} stroke-linecap="square" stroke-linejoin="round">
  {#each paths as path, i (i)}
    <path d={path} />
  {/each}
</g>
