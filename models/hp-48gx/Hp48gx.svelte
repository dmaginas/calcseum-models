<!--
  @component The HP 48GX: passes the keys to the emulator and shows its picture. It gives the emulator the time of the
  device in each frame. Without a valid ROM file, nothing runs, and the display says so. The drawing is plain: story 14
  gives it the true look and the computer keyboard.
-->
<script lang="ts">
  import { onDestroy } from 'svelte';
  import CalculatorKey from './CalculatorKey.svelte';
  import CaseDrawing from './CaseDrawing.svelte';
  import { drawingSize } from './drawing';
  import { Hp48gxEmulator, type Hp48gxKey, type Hp48gxPicture, type Hp48gxRom } from './emulator';
  import { keyPlaces } from './key-places';
  import LiquidCrystalDisplay from './LiquidCrystalDisplay.svelte';
  import { RealTime } from './real-time';

  let emulator: Hp48gxEmulator | undefined;
  let realTime: RealTime | undefined;

  /** What the display shows; undefined while there is no program. */
  let picture: Hp48gxPicture | undefined = $state.raw();

  let frame = 0;

  /** What holds which calculator key down: a mouse or a finger. */
  let held: ReadonlyMap<string, Hp48gxKey> = $state.raw(new Map());

  const downKeys = $derived(new Set(held.values()));

  onDestroy(stop);

  /** Starts the program anew with an empty memory, or stops it without a ROM. The clock gets the time of the device. */
  export function start(rom?: Hp48gxRom): void {
    stop();
    if (!rom) {
      return;
    }

    emulator = new Hp48gxEmulator(rom);
    emulator.setClock(new Date());
    realTime = new RealTime(emulator, Date.now());
    picture = emulator.readPicture();
    followVisibility();
  }

  /** The computer keyboard is not part of this drawing yet (story 14). */
  export function pressComputerKey(): void {}

  export function releaseComputerKey(): void {}

  export function releaseHeldKeys(): void {
    changeHeld(new Map());
  }

  function stop(): void {
    cancelAnimationFrame(frame);
    releaseHeldKeys();
    emulator = undefined;
    realTime = undefined;
    picture = undefined;
  }

  /** While the page is hidden, the emulator stands still; at the return its clock gets the missed time. */
  function followVisibility(): void {
    cancelAnimationFrame(frame);
    if (!realTime) {
      return;
    }

    if (document.hidden) {
      realTime.hide(Date.now());
    } else {
      realTime.show(Date.now());
      frame = requestAnimationFrame(advance);
    }
  }

  function advance(): void {
    if (!emulator || !realTime) {
      return;
    }

    realTime.pass(Date.now());
    picture = emulator.readPicture();
    frame = requestAnimationFrame(advance);
  }

  function identifyPointer(event: PointerEvent): string {
    return `pointer ${event.pointerId}`;
  }

  function pressByPointer(event: PointerEvent, key: Hp48gxKey): void {
    if (event.button === 0) {
      changeHeld(new Map(held).set(identifyPointer(event), key));
    }
  }

  function release(source: string): void {
    if (held.has(source)) {
      changeHeld(new Map([...held].filter(([other]) => other !== source)));
    }
  }

  /** The emulator hears that a key is down when the first holds it, and up when nothing holds it any more. */
  function changeHeld(next: ReadonlyMap<string, Hp48gxKey>): void {
    const before = new Set(held.values());
    const after = new Set(next.values());
    for (const key of before) {
      if (!after.has(key)) {
        emulator?.release(key);
      }
    }

    for (const key of after) {
      if (!before.has(key)) {
        emulator?.press(key);
      }
    }

    held = next;
  }
</script>

<svelte:window
  onpointerup={(event) => release(identifyPointer(event))}
  onpointercancel={(event) => release(identifyPointer(event))}
/>

<svelte:document onvisibilitychange={followVisibility} />

<div role="group" aria-label="HP 48GX">
  <svg viewBox="0 0 {drawingSize.width} {drawingSize.height}">
    <CaseDrawing />
    {#each keyPlaces as place (place.key)}
      <CalculatorKey {place} isDown={downKeys.has(place.key)} onpress={(event) => pressByPointer(event, place.key)} />
    {/each}
  </svg>
  <LiquidCrystalDisplay {picture} />
</div>

<style>
  /* The drawing keeps its proportions and fits into the frame. */
  div {
    position: relative;
    width: min(100vw, calc(100vh * 808 / 1797));
    aspect-ratio: 808 / 1797;
    margin: auto;
    touch-action: manipulation; /* Two quick taps do not zoom. */
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    -webkit-tap-highlight-color: transparent;
  }

  svg {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
