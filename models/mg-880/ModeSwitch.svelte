<!--
  @component The switch OFF, melody, CAL: three ovals, joined by lines to the positions of a slider in a slot
  (mg880-look.md, Switch). A press on an oval, or on its third of the slot, moves it there directly.
-->
<script lang="ts">
  import { dark, light } from './drawing';
  import LineLabel from './LineLabel.svelte';
  import type { SwitchPosition } from './switch-position';

  let { position, onchoose }: { position: SwitchPosition; onchoose: (position: SwitchPosition) => void } = $props();

  const oval = { y: 463.5, width: 83, height: 65, rx: 32 };
  const slot = { x: 109, y: 577, width: 96, height: 64 };
  const third = slot.width / 3;

  const choices = [
    { position: 'off', name: 'OFF', x: 67, labelWidth: 32, color: '#7A7458', slotX: slot.x, sliderX: 132 },
    { position: 'melody', name: 'Melody', x: 156.5, color: '#E04E0A', slotX: slot.x + third, sliderX: 157 },
    {
      position: 'calculator', name: 'CAL', x: 246, labelWidth: 34, color: '#40609A', slotX: slot.x + 2 * third, sliderX: 182,
    },
  ] as const;

  const sliderX = $derived(choices.find((choice) => choice.position === position)!.sliderX);

  function press(event: PointerEvent, chosen: SwitchPosition): void {
    if (event.button === 0) {
      onchoose(chosen);
    }
  }
</script>

<path d="M 67,536 V 561 H 132 M 156.5,536 V 561 M 246,536 V 561 H 182" fill="none" stroke={dark} stroke-width="2" stroke-linecap="square" />
<path d="M 128,557 h 8 v 8 h -8 Z M 152.5,557 h 8 v 8 h -8 Z M 178,557 h 8 v 8 h -8 Z" fill={dark} />
<rect {...slot} rx="8" fill="#22221E" />
<rect data-part="slider" x={sliderX - 14} y="587" width="28" height="46" rx="3" fill="#3A3933" />
<rect x={sliderX - 2} y="591" width="4" height="38" fill="#8A8C86" />

<g role="radiogroup" aria-label="Mode">
  {#each choices as choice (choice.position)}
    <!-- The computer keyboard belongs to the window, so the switch takes no focus. -->
    <!-- svelte-ignore a11y_interactive_supports_focus -->
    <g
      role="radio"
      aria-label={choice.name}
      aria-checked={position === choice.position}
      onpointerdown={(event) => press(event, choice.position)}
    >
      <rect x={choice.x - oval.width / 2} {...oval} fill={choice.color} />
      {#if choice.position === 'melody'}
        <!-- A plain eighth note, our own drawing. -->
        <path
          d="M 158.5,503.5 V 484.2 C 159.5,489 166,489.5 164,496.5"
          fill="none" stroke={light} stroke-width="2.4" stroke-linecap="square" stroke-linejoin="round"
        />
        <ellipse cx="154" cy="504.6" rx="5.7" ry="4.4" fill={light} />
      {:else}
        <LineLabel text={choice.name} x={choice.x} y={496} width={choice.labelWidth} color={light} stroke={2} />
      {/if}
    </g>
  {/each}
</g>
{#each choices as choice (choice.position)}
  <rect
    x={choice.slotX} y={slot.y} width={third} height={slot.height} fill="transparent"
    onpointerdown={(event) => press(event, choice.position)} role="presentation"
  />
{/each}

<style>
  [role='radio'],
  [role='presentation'] {
    cursor: pointer;
  }
</style>
