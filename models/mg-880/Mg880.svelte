<!--
  @component The MG-880: passes the time, the keys, and the computer keyboard to the engine, shows its display, and keeps
  the high score.
-->
<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import type { Key } from '../../shared/calcseum.js';
  import CalculatorKey from './CalculatorKey.svelte';
  import CaseDrawing from './CaseDrawing.svelte';
  import { findCalculatorKey } from './computer-keyboard';
  import { drawingSize } from './drawing';
  import { GameClock } from './game-clock';
  import { HighScore } from './high-score';
  import type { Mg880Key } from './key';
  import { keyPlaces } from './key-places';
  import LiquidCrystalDisplay from './LiquidCrystalDisplay.svelte';
  import ModeSwitch from './ModeSwitch.svelte';
  import { Mg880Simulator } from './simulator';
  import type { SwitchPosition } from './switch-position';

  /** `nextDigit` gives the next invader of the game, 0 to 9. */
  let { nextDigit }: { nextDigit: () => number } = $props();

  const highScore = new HighScore();
  let savedHighScore = highScore.read();
  const simulator = new Mg880Simulator(untrack(() => nextDigit), savedHighScore);
  const clock = new GameClock(() => performance.now(), (time) => simulator.advance(time));

  let display = $state(simulator.display);
  let isGameOver = $state(false);
  let hasMemory = $state(false);
  let hasConstant = $state(false);
  let switchPosition: SwitchPosition = $state(simulator.switchPosition);

  let frame = 0;

  /** What holds which calculator key down: a mouse, a finger, or a computer key, also one without a calculator key. */
  let held: ReadonlyMap<string, Mg880Key | undefined> = $state.raw(new Map());

  const downKeys = $derived(new Set(held.values()));

  onMount(() => {
    followVisibility();
    return stop;
  });

  /** The game stands still while the page is hidden, and does not catch up. */
  function followVisibility(): void {
    stop();
    if (!document.hidden) {
      clock.start();
      frame = requestAnimationFrame(advance);
    }
  }

  function stop(): void {
    cancelAnimationFrame(frame);
    clock.stop();
  }

  function advance(): void {
    clock.tick();
    showState();
    frame = requestAnimationFrame(advance);
  }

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

  function pressByPointer(event: PointerEvent, key: Mg880Key): void {
    if (event.button === 0) {
      hold(identifyPointer(event), key);
    }
  }

  function hold(source: string, key: Mg880Key | undefined): void {
    held = new Map(held).set(source, key);
    if (key) {
      clock.tick(); // A step that is due comes before the shot.
      simulator.press(key);
      showState();
    }
  }

  function release(source: string): void {
    if (held.has(source)) {
      held = new Map([...held].filter(([other]) => other !== source));
    }
  }

  function moveSwitch(position: SwitchPosition): void {
    clock.tick(); // A game that is over by now keeps its high score.
    simulator.moveSwitch(position);
    showState();
  }

  function showState(): void {
    ({ display, isGameOver, hasMemory, hasConstant, switchPosition } = simulator);
    if (simulator.highScore > savedHighScore) {
      savedHighScore = simulator.highScore;
      highScore.raise(savedHighScore);
    }
  }
</script>

<svelte:window
  onpointerup={(event) => release(identifyPointer(event))}
  onpointercancel={(event) => release(identifyPointer(event))}
/>
<svelte:document onvisibilitychange={followVisibility} />

<svg viewBox="0 0 {drawingSize.width} {drawingSize.height}" role="group" aria-label="Casio MG-880">
  <CaseDrawing />
  <LiquidCrystalDisplay text={display} {isGameOver} {hasMemory} {hasConstant} />
  <ModeSwitch position={switchPosition} onchoose={moveSwitch} />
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
