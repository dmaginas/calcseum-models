<!--
  @component The HP 48GX: passes the keys to the emulator, shows its picture, and plays the tones of its beeper. It
  gives the emulator the time of the device in each frame, and lets the browser keep its state. It loads and saves
  objects as files, puts memory cards into the slots, and shows the reason if that is refused. Without a valid ROM file,
  nothing runs, and the display says so. The drawing is that of the desktop plugin (hp48gx-look.md).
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
  import type { Hp48gxKey, Hp48gxPicture, Hp48gxRom, ObjectExchange } from './emulator';
  import { KeepTimes } from './keep-times';
  import { keyPlaces } from './key-places';
  import LiquidCrystalDisplay from './LiquidCrystalDisplay.svelte';
  import Message from './Message.svelte';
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

  /** 512 KB: more than the whole RAM of the calculator holds. Larger files are not read (hp48gx-objects.md, 9). */
  const largestObjectFile = 512 * 1024;

  /**
   * In milliseconds. Calcseum takes a file to save at most 5 seconds after the choice of the user, so the model gives up
   * before.
   */
  const longestSave = 4000;

  /** The longest time of the emulator for the rest of an exchange before the state is stored, in milliseconds. */
  const longestRest = 5000;

  interface Transfer {
    exchange: ObjectExchange;

    /** Only a save has a file as its result, and a time when it gives up. */
    save?: { saveFile: (file: File) => void; end: number; timer: number };
  }

  /** The load or save that waits for the program. */
  let waiting: Transfer | undefined;

  /** Counts the cancels, so that an object or a card that is still being read is not used after one. */
  let cancels = 0;

  /** Why the last load, save, or change of a card was refused, until the user closes the message. */
  let message: string | undefined = $state();

  const unreadableFile = 'The browser cannot read the file.';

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

  /** Puts the object of the file on level 1 of the stack as soon as the program waits for a key. */
  export async function loadObject(file: File): Promise<void> {
    const before = cancels;
    const isTooLarge = file.size > largestObjectFile;
    const content = isTooLarge ? undefined : await file.arrayBuffer().catch(() => undefined);
    if (!running || before !== cancels) {
      return;
    }

    if (content) {
      waitFor({ exchange: running.emulator.loadObject(new Uint8Array(content)) });
    } else if (isTooLarge) {
      showMessage(`The file is larger than ${largestObjectFile / 1024} KB, so it holds no object of the HP 48GX.`);
    } else {
      showMessage(unreadableFile);
    }
  }

  /** Gives the object on level 1 of the stack as a file, if the program waits for a key within {@link longestSave}. */
  export function saveObject(saveFile: (file: File) => void): void {
    if (running) {
      const end = performance.now() + longestSave;
      const exchange = running.emulator.saveObject();
      const timer = exchange.isDone ? 0 : window.setTimeout(giveUpSave, longestSave);
      waitFor({ exchange, save: { saveFile, end, timer } });
    }
  }

  /** Ends a load or a save that waits, without a message and without a change of the stack. */
  export function cancelExchange(): void {
    cancels++;
    endWaiting();
  }

  /** Undefined while no program runs. */
  export function hasCard(slot: number): boolean | undefined {
    return running?.emulator.hasCard(slot);
  }

  /** The result of this and the next two functions is whether the slot has changed. If not, a message says why. */
  export function insertNewCard(slot: number, size: number): boolean {
    return running !== undefined && finishCardChange(running.emulator.insertCard(slot, undefined, size));
  }

  /** A file that the emulator would refuse is not read at all, because it can be large. */
  export async function insertCardFile(slot: number, file: File): Promise<boolean> {
    if (!running) {
      return false;
    }

    const refusal = running.emulator.checkCardSize(slot, file.size);
    if (refusal !== undefined) {
      return finishCardChange(refusal);
    }

    const before = cancels;
    const content = await file.arrayBuffer().catch(() => undefined);
    if (!running || before !== cancels) {
      return false;
    }

    // The user can have switched the calculator on or filled the slot meanwhile, so the emulator checks once more.
    return finishCardChange(
      content ? running.emulator.insertCard(slot, new Uint8Array(content), content.byteLength) : unreadableFile,
    );
  }

  export function removeCard(slot: number): boolean {
    return running !== undefined && finishCardChange(running.emulator.removeCard(slot));
  }

  /** Gives the card as a file at once, also while the calculator is on or an object waits. */
  export function saveCard(slot: number, saveFile: (file: File) => void): void {
    const card = running?.emulator.readCard(slot);
    if (card) {
      saveFile(new File([card], `card-${slot}.bin`, { type: 'application/octet-stream' }));
    }
  }

  function finishCardChange(refusal: string | undefined): boolean {
    if (refusal !== undefined) {
      showMessage(refusal);
      return false;
    }

    running?.keepTimes.noteWork(performance.now()); // So the change is stored without a key of the user.
    return true;
  }

  function endWaiting(): void {
    clearTimeout(waiting?.save?.timer);
    waiting = undefined;
    running?.emulator.cancelExchange();
  }

  /** A second load or save is refused at once, while the first one still waits. */
  function waitFor(next: Transfer): void {
    if (next.exchange.isDone) {
      finish(next);
    } else {
      waiting = next;
    }
  }

  function finish({ exchange: { reason, file }, save }: Transfer): void {
    clearTimeout(save?.timer);
    if (reason !== undefined) {
      showMessage(reason);
    } else if (file) {
      save?.saveFile(new File([file], 'object.hp', { type: 'application/octet-stream' }));
    }
  }

  /** A file that comes later would get lost without a word. A load whose file is still being read goes on. */
  function giveUpSave(): void {
    if (waiting?.save) {
      endWaiting();
      showMessage('The calculator is still busy, so nothing was saved. Try again when it waits for a key.');
    }
  }

  function showMessage(reason: string): void {
    releaseHeldKeys();
    message = reason;
  }

  /** Lets the time up to now pass, unless the page is hidden, and ends a load or a save that is done then. */
  function passTime({ realTime, keepTimes }: NonNullable<typeof running>): void {
    if (waiting?.save && performance.now() >= waiting.save.end) {
      giveUpSave(); // The page stood still, and the timer comes only after this.
    }

    realTime.pass(Date.now());
    finishWaiting(keepTimes);
  }

  function finishWaiting(keepTimes: KeepTimes): void {
    if (waiting?.exchange.isDone) {
      const done = waiting;
      waiting = undefined;
      finish(done);
      if (!done.save) {
        keepTimes.noteWork(performance.now()); // So the object is stored without a key of the user.
      }
    }
  }

  /**
   * In the middle of an exchange, the stack holds a text or a helper of the engine. So the emulator goes on until that is
   * over, before the state is stored. Its clock does not count this time. If it takes too long, the caller must not store.
   */
  function finishExchange({ emulator, keepTimes }: NonNullable<typeof running>): void {
    const step = 10;
    let time = 0;
    for (; emulator.isExchanging && time < longestRest; time += step) {
      emulator.advance(step);
    }

    if (time > 0) {
      emulator.addTime(-time);
      finishWaiting(keepTimes);
    }
  }

  /**
   * A computer key holds its calculator key while it is down (hp48gx-behaviour.md, section 6). The system repeats a key
   * that is held down; it counts once. The place of the key stays the same when Shift changes meanwhile; virtual
   * keyboards have no places. While a message is shown, no key gets through: Enter and Esc close it.
   */
  export function pressComputerKey(computerKey: Key): void {
    if (message !== undefined) {
      if (!computerKey.repeat && (computerKey.key === 'Enter' || computerKey.key === 'Escape')) {
        message = undefined;
      }

      return;
    }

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
    cancelExchange();
    if (running) {
      passTime(running);
      finishExchange(running);
      if (!running.emulator.isExchanging) {
        closing = running.keep();
      }

      running = undefined;
      output.stop();
    }

    releaseHeldKeys();
    return closing;
  }

  /**
   * While the page is hidden, the emulator stands still; at the return its clock gets the missed time. The state is stored
   * at once, because a hidden page can end without a further event. A load or a save that waits goes on at the return,
   * but a save only within its time. A tone ends, and its rest is not heard at the return.
   */
  function followVisibility(): void {
    cancelAnimationFrame(frame);
    if (!running) {
      return;
    }

    const { realTime } = running;
    if (document.hidden) {
      passTime(running);
      realTime.hide(Date.now());
      finishExchange(running);
      takeTones();
      running.tones.skip();
      output.stop();
      if (!running.emulator.isExchanging) {
        void running.keep();
      }
    } else {
      realTime.show(Date.now());
      frame = requestAnimationFrame(advance);
    }
  }

  function advance(): void {
    if (!running) {
      return;
    }

    const { emulator, keepTimes } = running;
    passTime(running);
    playTones();
    picture = emulator.readPicture();
    if (!emulator.isExchanging && keepTimes.isDue(performance.now(), emulator.isIdle, held.size > 0)) {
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

{#if message !== undefined}
  <Message text={message} onclose={() => (message = undefined)} />
{/if}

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
