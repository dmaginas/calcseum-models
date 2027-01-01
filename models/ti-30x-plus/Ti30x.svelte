<!--
  @component The TI-30X Plus: passes the keys and the computer keyboard to the engine and shows its display. It has the time
  that switches the engine off, and the storage that keeps its state.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import type { Key } from '../../shared/calcseum.js';
  import CalculatorKey from './CalculatorKey.svelte';
  import CaseDrawing from './CaseDrawing.svelte';
  import { findCalculatorKey } from './computer-keyboard';
  import { describeScreen } from './display-text';
  import DotDisplay from './DotDisplay.svelte';
  import { drawingSize } from './drawing';
  import type { Ti30xKey } from './key';
  import { keyPlaces } from './key-places';
  import { StateStore } from './state-store';
  import { Ti30xCalculator } from './ti30x-calculator';
  import TouchAreas from './TouchAreas.svelte';

  interface Props {
    /** The start of the random numbers without a kept state. */
    randomStart: number;
  }

  let { randomStart }: Props = $props();

  /** The calculator goes off by itself three minutes after the last key (p. 1). */
  const timeUntilOff = 3 * 60 * 1000;

  const store = new StateStore();
  const calculator = new Ti30xCalculator(untrack(() => randomStart), store.read());
  store.startWith(calculator.keptText);

  let screen = $state.raw(calculator.screen);

  /** By `Date`, because `performance.now()` can stand still while the computer or the phone sleeps. */
  let lastKeyAt = Date.now();

  /** What holds which calculator key down: a mouse, a finger, or a computer key, also one without a calculator key. */
  let held: ReadonlyMap<string, Ti30xKey | undefined> = $state.raw(new Map());

  const downKeys = $derived(new Set(held.values()));

  $effect(() => {
    const timer = setInterval(advanceTime, 1000);
    return () => clearInterval(timer);
  });

  export function pressComputerKey(computerKey: Key): void {
    // The system repeats a key that is held down. It counts once; that is our own choice.
    if (!computerKey.repeat && !held.has(identifyKey(computerKey))) {
      hold(identifyKey(computerKey), findCalculatorKey(computerKey));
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

  function pressByPointer(event: PointerEvent, key: Ti30xKey): void {
    if (event.button === 0) {
      hold(identifyPointer(event), key);
    }
  }

  function hold(source: string, key: Ti30xKey | undefined): void {
    held = new Map(held).set(source, key);
    if (key) {
      pressKey(key);
    }
  }

  function release(source: string): void {
    if (held.has(source)) {
      held = new Map([...held].filter(([other]) => other !== source));
    }
  }

  function pressKey(key: Ti30xKey): void {
    advanceTime(); // The browser slows the timer of a hidden page, so the time may have passed since it ran.
    calculator.press(key);
    lastKeyAt = Date.now();
    screen = calculator.screen;
    store.write(calculator.keptText);
  }

  /** Switches the calculator off when its time has passed. */
  function advanceTime(): void {
    if (!calculator.screen.isOff && Date.now() - lastKeyAt >= timeUntilOff) {
      calculator.switchOff();
      screen = calculator.screen;
    }
  }
</script>

<svelte:window
  onpointerup={(event) => release(identifyPointer(event))}
  onpointercancel={(event) => release(identifyPointer(event))}
/>
<svelte:document onvisibilitychange={advanceTime} />

<svg viewBox="0 0 {drawingSize.width} {drawingSize.height}" role="group" aria-label="TI-30X Plus MathPrint">
  <CaseDrawing />
  <g role="img" aria-label={describeScreen(screen)}>
    <DotDisplay {screen} />
  </g>
  <TouchAreas onpress={pressByPointer} />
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
