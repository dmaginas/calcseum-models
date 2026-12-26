<!-- @component The EL-531TH: passes the keys and the computer keyboard to the engine and shows its display. -->
<script lang="ts">
  import { untrack } from 'svelte';
  import type { Key } from '../../shared/calcseum.js';
  import CalculatorKey from './CalculatorKey.svelte';
  import CaseDrawing from './CaseDrawing.svelte';
  import { findCalculatorKey } from './computer-keyboard';
  import { drawingSize } from './drawing';
  import { El531thCalculator } from './el531th-calculator';
  import type { El531thKey } from './key';
  import { keyPlaces } from './key-places';
  import LiquidCrystalDisplay from './LiquidCrystalDisplay.svelte';

  interface Props {
    /** Gives a random whole number from 0 to below the count. */
    nextRandomNumber: (count: number) => number;
  }

  let { nextRandomNumber }: Props = $props();

  const calculator = new El531thCalculator(untrack(() => nextRandomNumber));

  let display = $state.raw(calculator.display);

  /** What holds which calculator key down: a mouse, a finger, or a computer key, also one without a calculator key. */
  let held: ReadonlyMap<string, El531thKey | undefined> = $state.raw(new Map());

  const downKeys = $derived(new Set(held.values()));

  export function pressComputerKey(computerKey: Key): void {
    // The system repeats a key that is held down. It counts once; that is our own choice.
    if (!computerKey.repeat && !held.has(identifyKey(computerKey))) {
      hold(identifyKey(computerKey), findCalculatorKey(computerKey, display.signs));
    }
  }

  export function releaseComputerKey(computerKey: Key): void {
    if (computerKey.key === 'Meta') {
      releaseHeldKeys(); // macOS does not report the other keys that go up while this one is down.
    } else {
      release(identifyKey(computerKey));
    }
  }

  export function releaseHeldKeys(): void {
    held = new Map();
  }

  /** The place of the key stays the same when Shift changes meanwhile. Virtual keyboards have no places. */
  function identifyKey({ key, code }: Key): string {
    return `computer ${code || key}`;
  }

  function identifyPointer(event: PointerEvent): string {
    return `pointer ${event.pointerId}`;
  }

  function pressByPointer(event: PointerEvent, key: El531thKey): void {
    if (event.button === 0) {
      hold(identifyPointer(event), key);
    }
  }

  function hold(source: string, key: El531thKey | undefined): void {
    held = new Map(held).set(source, key);
    if (key) {
      calculator.press(key);
      display = calculator.display;
    }
  }

  function release(source: string): void {
    if (held.has(source)) {
      held = new Map([...held].filter(([other]) => other !== source));
    }
  }
</script>

<svelte:window
  onpointerup={(event) => release(identifyPointer(event))}
  onpointercancel={(event) => release(identifyPointer(event))}
/>

<svg viewBox="0 0 {drawingSize.width} {drawingSize.height}" role="group" aria-label="Sharp EL-531TH">
  <CaseDrawing />
  <LiquidCrystalDisplay content={display} />
  {#each keyPlaces as place (place.key)}
    <CalculatorKey {place} isDown={downKeys.has(place.key)} onpress={(event) => pressByPointer(event, place.key)} />
  {/each}
</svg>

<style>
  svg {
    display: block;
    width: 100%;
    height: 100%;
    touch-action: manipulation; /* Two quick taps do not zoom. */
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    -webkit-tap-highlight-color: transparent;
  }
</style>
