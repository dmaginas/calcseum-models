<!--
  @component The HP 48GX: passes the keys to the emulator, shows its picture, and plays the tones of its beeper. It
  gives the emulator the time of the device in each frame, and lets the browser keep its state. Without a valid ROM
  file, nothing runs, and the display says so. The drawing is that of the desktop plugin (hp48gx-look.md).
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import type { Key } from '../../shared/calcseum.js';
  import { SoundOutput } from '../../shared/sound/sound-output';
  import { BeeperTones, type ToneStep } from './beeper-tones';
  import { findCalculatorKey } from './computer-keyboard';
  import CalculatorKey from './CalculatorKey.svelte';
  import CaseDrawing from './CaseDrawing.svelte';
  import { drawingSize } from './drawing';
  import type { Hp48gxKey, Hp48gxPicture, Hp48gxRom } from './emulator';
  import { KeepTimes } from './keep-times';
  import { keyPlaces } from './key-places';
  import LiquidCrystalDisplay from './LiquidCrystalDisplay.svelte';
  import { RealTime } from './real-time';
  import { type OpenedState, StateStore } from './state-store';

  interface Props {
    /** At the start. Later, `turnSound` changes it. */
    startsWithSound: boolean;
  }

  let { startsWithSound }: Props = $props();

  const states = new StateStore();

  /**
   * The page notices the end of a tone only in the next frame. If a tone starts later by this time, in seconds, its end is
   * still ahead then, and its length is exact (hp48gx-hardware.md, 12.8).
   */
  const toneDelay = 0.04;
  const output = new SoundOutput(undefined, toneDelay);
  let isSoundOn = untrack(() => startsWithSound);

  /** The calculator that runs. */
  let running: (OpenedState & { realTime: RealTime; keepTimes: KeepTimes; tones: BeeperTones }) | undefined;

  /** The storing of the last state of the calculator that ran before. */
  let closing = Promise.resolve();

  /** What the display shows; undefined while there is no program. */
  let picture: Hp48gxPicture | undefined = $state.raw();

  let frame = 0;

  /** What holds which calculator key down: a mouse, a finger, or a computer key. */
  let held: ReadonlyMap<string, Hp48gxKey> = $state.raw(new Map());

  const downKeys = $derived(new Set(held.values()));

  /**
   * Stores the state of the program that runs, and then goes on in the kept state of this ROM, or shows the notice without
   * one. The clock gets the time of the device. Meanwhile the display keeps what it shows.
   * @param isWanted False as soon as the user has chosen something else; then nothing more happens here.
   */
  export async function start(rom: Hp48gxRom | undefined, isWanted: () => boolean): Promise<void> {
    await stop();
    if (!isWanted()) {
      return;
    }

    if (!rom) {
      picture = undefined;
      return;
    }

    const opened = await states.open(rom);
    if (!isWanted()) {
      return;
    }

    const { emulator } = opened;
    emulator.setClock(new Date());
    running = {
      ...opened,
      realTime: new RealTime(emulator, Date.now()),
      keepTimes: new KeepTimes(performance.now()),
      tones: new BeeperTones(!emulator.isIdle), // While a tone sounds, the program does not sleep.
    };
    picture = emulator.readPicture();
    followVisibility();
  }

  /** Off, the program runs the same. A tone that sounds at this moment does not come back. */
  export function turnSound(isOn: boolean): void {
    isSoundOn = isOn;
    output.stop();
    running?.tones.skip();
  }

  /**
   * A computer key holds its calculator key while it is down (hp48gx-behaviour.md, section 6). The system repeats a key
   * that is held down; it counts once. The place of the key stays the same when Shift changes meanwhile; virtual
   * keyboards have no places.
   */
  export function pressComputerKey(computerKey: Key): void {
    const source = `computer ${computerKey.code || computerKey.key}`;
    const key = findCalculatorKey(computerKey);
    if (!computerKey.repeat && key && !held.has(source)) {
      changeHeld(new Map(held).set(source, key));
    }
  }

  export function releaseComputerKey(computerKey: Key): void {
    if (computerKey.key === 'Meta') {
      releaseHeldKeys(); // macOS does not report the other keys that go up while this one is down.
    } else {
      release(`computer ${computerKey.code || computerKey.key}`);
    }

    unlockSound();
  }

  export function releaseHeldKeys(): void {
    changeHeld(new Map());
  }

  /** Stops the program at once. The result comes when its last state is stored, or if that takes too long. */
  function stop(): Promise<void> {
    cancelAnimationFrame(frame);
    if (running) {
      running.realTime.pass(Date.now());
      closing = running.keep();
      running = undefined;
      output.stop();
    }

    releaseHeldKeys();
    return closing;
  }

  /**
   * While the page is hidden, the emulator stands still; at the return its clock gets the missed time. The state is stored
   * at once, because a hidden page can end without a further event. A tone ends, and its rest is not heard at the return.
   */
  function followVisibility(): void {
    cancelAnimationFrame(frame);
    if (!running) {
      return;
    }

    const { realTime } = running;
    if (document.hidden) {
      realTime.hide(Date.now());
      takeTones();
      running.tones.skip();
      output.stop();
      void running.keep();
    } else {
      realTime.show(Date.now());
      frame = requestAnimationFrame(advance);
    }
  }

  function advance(): void {
    if (!running) {
      return;
    }

    const { emulator, realTime, keepTimes } = running;
    realTime.pass(Date.now());
    playTones();
    picture = emulator.readPicture();
    if (keepTimes.isDue(performance.now(), emulator.isIdle, held.size > 0)) {
      void running.keep();
    }

    frame = requestAnimationFrame(advance);
  }

  /** What the beeper did since the last call. Without sound, the changes are taken too, and nothing is played. */
  function takeTones(): ToneStep | undefined {
    return running?.tones.next(running.emulator.takeBeeperChanges(), running.emulator.time);
  }

  function playTones(): void {
    const step = takeTones();
    if (!step || !isSoundOn) {
      return;
    }

    if (step.after === undefined) {
      output.play(step.tone);
    } else {
      output.continueAfter(step.after, step.tone);
    }
  }

  /** Call it after each action of the user had its effect. */
  function unlockSound(): void {
    if (isSoundOn) {
      output.unlock();
    }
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

  function releasePointer(event: PointerEvent): void {
    release(identifyPointer(event));
    unlockSound();
  }

  /** The emulator hears that a key is down when the first holds it, and up when nothing holds it any more. */
  function changeHeld(next: ReadonlyMap<string, Hp48gxKey>): void {
    const before = new Set(held.values());
    const after = new Set(next.values());
    for (const key of before) {
      if (!after.has(key)) {
        running?.emulator.release(key);
      }
    }

    for (const key of after) {
      if (!before.has(key)) {
        running?.emulator.press(key);
      }
    }

    if (running && isSoundOn && [...after].some((key) => !before.has(key))) {
      output.open(); // The program makes its tone later, in a frame, when a phone allows no sound.
    }

    held = next;
    if (before.size > 0 || after.size > 0) {
      running?.keepTimes.noteWork(performance.now());
    }
  }
</script>

<svelte:window
  onpointerup={releasePointer}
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
    /* A little more than the proportions, so that a frame of exactly them is filled to its edges, without rounding. */
    width: min(100vw, calc(100vh * 808 / 1797 + 0.1px));
    height: min(100vh, calc(100vw * 1797 / 808 + 0.1px));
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
