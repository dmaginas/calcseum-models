<!--
  @component A key or the RESET switch (el531th-look.md, Keys). It counts when it goes down, as on the other models.
  The cap edge comes from the gradient `el531th-key-edge` of the case drawing.
-->
<script lang="ts">
  import { center, deflate, type Box } from './drawing';
  import type { El531thKey } from './key';
  import { findKeyLabel } from './key-labels';
  import type { KeyPlace } from './key-places';
  import { findShape, isArrow } from './key-shapes';
  import Label from './Label.svelte';

  interface Props {
    place: KeyPlace;
    isDown: boolean;
    onpress: (event: PointerEvent) => void;
  }

  let { place, isDown, onpress }: Props = $props();

  const edgeWidth = 2;
  const arrowEdgeWidth = 3;
  const travel = 3;
  const ringWidth = 3;
  const resetRadius = 10;

  const functionColor = '#2D2E2F';
  const digitColor = '#161616';

  const digitKeys: readonly El531thKey[] = [
    'Digit0', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'DecimalPoint',
    'ChangeSign', 'Add', 'Subtract', 'Multiply', 'Divide', 'OpenParenthesis', 'CloseParenthesis', 'Equals',
  ];

  const rings: Partial<Record<El531thKey, { area: Box; color: string }>> = {
    SecondFunction: { area: { x: 72.5, y: 691, width: 105, height: 32 }, color: '#EB911F' },
    Alpha: { area: { x: 210, y: 763, width: 105, height: 31 }, color: '#70DAAA' },
  };

  /** For screen readers; the other keys are called by their label. */
  const names: Partial<Record<El531thKey, string>> = {
    Left: 'left', Right: 'right', Up: 'up', Down: 'down', Pi: 'pi', Power: 'y to the power of x', SquareRoot: 'square root',
    Square: 'x squared', Cube: 'x cubed', Multiply: 'times', Divide: 'divided by', Add: 'plus', Subtract: 'minus',
    Equals: 'equals', DecimalPoint: 'decimal point', ChangeSign: 'change sign', OpenParenthesis: 'open parenthesis',
    CloseParenthesis: 'close parenthesis',
  };

  const shape = $derived(findShape(place));
  const label = $derived(findKeyLabel(place));
  const cap = $derived(deflate(place.area, edgeWidth));
  const ring = $derived.by(() => {
    const found = rings[place.key];
    return found && { line: deflate(found.area, ringWidth / 2), color: found.color };
  });
</script>

<!-- The computer keyboard belongs to the window, so a key takes no focus. -->
<!-- svelte-ignore a11y_interactive_supports_focus -->
<g
  role="button" aria-label={names[place.key] ?? place.label} data-key={place.key} data-down={isDown} onpointerdown={onpress}
>
  <g transform={isDown ? `translate(0 ${travel})` : undefined}>
    {#if place.key === 'Reset'}
      <!-- It takes a click in a square around the circle. -->
      <path d={shape} data-part="shape" fill="transparent" />
      <circle cx={center(place.area).x} cy={center(place.area).y} r={resetRadius} fill="#0A0A0A" />
    {:else}
      {#if isArrow(place.key)}
        <clipPath id="el531th-{place.key}">
          <path d={shape} />
        </clipPath>
        <path d={shape} data-part="shape" fill="#D8D8D8" />
        <g clip-path="url(#el531th-{place.key})">
          <path d={shape} transform="translate(0 {-arrowEdgeWidth})" fill="#FFFFFF" />
        </g>
      {:else}
        <path d={shape} data-part="shape" fill="url(#el531th-key-edge)" />
        <rect {...cap} rx={place.radius - edgeWidth} fill={digitKeys.includes(place.key) ? digitColor : functionColor} />
        {#if ring}
          <rect
            {...ring.line} rx={ring.line.height / 2} fill="none" stroke={ring.color} stroke-width={ringWidth}
            stroke-miterlimit="3"
          />
        {/if}
      {/if}
      {#if label}
        <Label parts={label.parts} color={label.color} />
      {/if}
      {#if isDown}
        <path d={shape} fill-opacity="0.25" />
      {/if}
    {/if}
  </g>
</g>

<style>
  [role='button'] {
    cursor: pointer;
  }
</style>
