<!--
  @component The LCD with 8 positions and, at the top, the signs `GAME OVER`, `M`, and `K` (mg880-look.md, Display).
  Unlit segments are invisible.
-->
<script lang="ts">
  import LineLabel from './LineLabel.svelte';
  import { createCharacter, slant, splitPositions } from './segments';

  interface Props {
    /** The 8 positions; a decimal point belongs to the digit before it. */
    text: string;
    isGameOver: boolean;

    /** The sign `M`. */
    hasMemory: boolean;

    /** The sign `K`. */
    hasConstant: boolean;
  }

  let { text, isGameOver, hasMemory, hasConstant }: Props = $props();

  const positionDistance = 47.2;
  const firstCenterX = 194;
  const digitCenterY = 161.5;
  const pointSize = 8;
  const pointDistance = 17;
  const baseline = 192;
  const lit = '#1E231F';

  const positions = $derived(
    splitPositions(text).map((position, i) => ({ ...position, x: firstCenterX + i * positionDistance })),
  );

  const signs = $derived([
    { name: 'GAME OVER', isLit: isGameOver, x: 240.5, width: 155 },
    { name: 'M', isLit: hasMemory, x: 400, width: 20 },
    { name: 'K', isLit: hasConstant, x: 470, width: 17 },
  ].filter(({ isLit }) => isLit));

  /** The lit signs, then the text: `K 35.` */
  const description = $derived([...signs.map(({ name }) => name), text.trim()].join(' ').trim());
</script>

<g role="img" aria-label={description} pointer-events="none">
  <rect x="113" y="85" width="454" height="123" rx="12" fill="#A3A88F" />
  {#each signs as { name, x, width } (name)}
    <LineLabel text={name} {x} y={109} {width} height={20} color={lit} stroke={3} />
  {/each}
  {#each positions as { character, hasPoint, x } (x)}
    <path d={createCharacter(character)} transform="matrix(1 0 {slant} 1 {x} {digitCenterY})" fill={lit} />
    {#if hasPoint}
      <rect
        x={x + pointDistance - pointSize / 2} y={baseline - pointSize} width={pointSize} height={pointSize} rx="1.5" fill={lit}
      />
    {/if}
  {/each}
</g>
