<!--
  @component The HP-35: passes keys and the computer keyboard to the engine and shows its display. The engine is the
  emulator while a ROM is chosen, otherwise the simulator.
-->
<script lang="ts">
  import { onDestroy } from 'svelte';
  import type { Key } from '../../shared/calcseum.js';
  import { Hp35Calculator } from './calculator';
  import CalculatorKey from './CalculatorKey.svelte';
  import CaseDrawing from './CaseDrawing.svelte';
  import { findCalculatorKey } from './computer-keyboard';
  import { drawingSize } from './drawing';
  import { Hp35Emulator } from './emulator';
  import type { Hp35Key } from './key';
  import { keyPlaces } from './key-places';
  import PowerSwitch from './PowerSwitch.svelte';
  import type { Hp35Rom } from './rom';
  import SevenSegmentDisplay from './SevenSegmentDisplay.svelte';

  /** Every key darkens the display for a moment, in milliseconds; the original takes 30 to 65. */
  const keyPressDarkTime = 50;

  const blinkTime = 200;

  /** If the page stood still, the emulator makes up only this much, in milliseconds. */
  const longestEmulatorStep = 100;

  /** The program that the next start runs. */
  let rom: Hp35Rom | undefined;

  /** The simulator. Both engines are undefined while the switch is OFF: the original loses its stack and memory. */
  let calculator: Hp35Calculator | undefined = $state.raw(new Hp35Calculator());

  let emulator: Hp35Emulator | undefined = $state.raw();

  const isOn = $derived(calculator !== undefined || emulator !== undefined);

  let isDark = false;
  let display = $state(readDisplay());

  /** Ends the current phase of the display, dark or lit. */
  let timer: ReturnType<typeof setTimeout> | undefined;

  /** The next step of the emulator, and the time of the last one. */
  let emulatorFrame = 0;
  let lastEmulatorStep = 0;

  /** What holds which calculator key down: a mouse, a finger, or a computer key, also one without a calculator key. */
  let held: ReadonlyMap<string, Hp35Key | undefined> = $state.raw(new Map());

  const downKeys = $derived(new Set(held.values()));

  onDestroy(stop);

  /** Starts the engine anew, switched on: the emulator with this program, or the simulator without one. */
  export function start(chosenRom?: Hp35Rom): void {
    stop();
    rom = chosenRom;
    if (rom) {
      emulator = new Hp35Emulator(rom);
      lastEmulatorStep = performance.now();
      emulatorFrame = requestAnimationFrame(advanceEmulator);
    } else {
      calculator = new Hp35Calculator();
    }

    setDark(false);
  }

  export function pressComputerKey(computerKey: Key): void {
    const key = findCalculatorKey(computerKey);

    // The system repeats a key that is held down. It counts once; that is our own choice.
    if (!computerKey.repeat && !held.has(identifyKey(computerKey))) {
      hold(identifyKey(computerKey), key);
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
    changeHeld(new Map());
  }

  /** The place of the key stays the same when Shift changes meanwhile. Virtual keyboards have no places. */
  function identifyKey({ key, code }: Key): string {
    return `computer ${code || key}`;
  }

  function identifyPointer(event: PointerEvent): string {
    return `pointer ${event.pointerId}`;
  }

  function pressByPointer(event: PointerEvent, key: Hp35Key): void {
    if (event.button === 0) {
      hold(identifyPointer(event), key);
    }
  }

  function hold(source: string, key: Hp35Key | undefined): void {
    changeHeld(new Map(held).set(source, key));
    if (key && emulator) {
      emulator.press(key);
    } else if (key && calculator) {
      calculator.press(key);
      setDark(true);
      restartTimer(keyPressDarkTime);
    }
  }

  function release(source: string): void {
    if (held.has(source)) {
      changeHeld(new Map([...held].filter(([other]) => other !== source)));
    }
  }

  /** The emulator hears that a key is up when nothing holds it any more. */
  function changeHeld(next: ReadonlyMap<string, Hp35Key | undefined>): void {
    const nextKeys = new Set(next.values());
    for (const key of new Set(held.values())) {
      if (key && !nextKeys.has(key)) {
        emulator?.release(key);
      }
    }

    held = next;
  }

  function toggle(): void {
    if (isOn) {
      stop();
      setDark(false);
    } else {
      start(rom);
    }
  }

  function stop(): void {
    clearTimeout(timer);
    cancelAnimationFrame(emulatorFrame);
    calculator = undefined;
    emulator = undefined;
  }

  function advanceEmulator(): void {
    const now = performance.now();
    emulator?.advance(Math.min(now - lastEmulatorStep, longestEmulatorStep) * 1000);
    lastEmulatorStep = now;
    display = readDisplay();
    emulatorFrame = requestAnimationFrame(advanceEmulator);
  }

  function changeDisplayPhase(): void {
    setDark(!isDark);
    if (calculator?.isBlinking) {
      restartTimer(blinkTime);
    }
  }

  function restartTimer(time: number): void {
    clearTimeout(timer);
    timer = setTimeout(changeDisplayPhase, time);
  }

  function setDark(value: boolean): void {
    isDark = value;
    display = readDisplay();
  }

  /** Without power the display is dark too. */
  function readDisplay(): string {
    return isDark ? '' : ((emulator ?? calculator)?.display ?? '');
  }
</script>

<svelte:window
  onpointerup={(event) => release(identifyPointer(event))}
  onpointercancel={(event) => release(identifyPointer(event))}
/>

<svg viewBox="0 0 {drawingSize.width} {drawingSize.height}" role="group" aria-label="HP-35">
  <CaseDrawing />
  <SevenSegmentDisplay text={display} />
  <PowerSwitch {isOn} ontoggle={toggle} />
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
