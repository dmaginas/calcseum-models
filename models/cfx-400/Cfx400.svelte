<!--
  @component The CFX-400: passes the local time, the time since it was opened, the keys, and the computer keyboard to the
  watch, and shows its display. It ends the name of a mode, `C1` or `C2`, after 1 s, tells the watch when B has been held 2 s
  and when a key goes up, flashes the position of the setting at 1 Hz (decided 2026-12-28), plays the tones, and keeps the
  state.
-->
<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import type { Key } from '../../shared/calcseum.js';
  import { SoundOutput } from '../../shared/sound/sound-output';
  import CalculatorKey from './CalculatorKey.svelte';
  import CaseDrawing from './CaseDrawing.svelte';
  import { Cfx400Watch } from './cfx400-watch';
  import { findCalculatorKey } from './computer-keyboard';
  import { writeDisplay } from './display-text';
  import { drawingSize } from './drawing';
  import type { Cfx400Key } from './key';
  import { buttonPlaces, keyPlaces, touchAreaOfB } from './key-places';
  import LiquidCrystalDisplay from './LiquidCrystalDisplay.svelte';
  import { StateStore } from './state-store';
  import { readWallClock } from './wall-clock';
  import { WatchSound } from './watch-sound';

  interface Props {
    /** At the start. Later, `turnSound` changes it. */
    startsWithSound: boolean;
  }

  let { startsWithSound }: Props = $props();

  /** In milliseconds, like all times here. */
  const modeNameTime = 1000;

  /** B starts the setting after it is held 2 s (decided 2026-12-28). */
  const holdTime = 2000;

  /** The flashing position is shown for the first half of each second, from the last key on. */
  const flashTime = 1000;

  /** The stopwatch counts from here on, so that setting the computer's clock does not change it. */
  const openedAt = performance.now();

  const store = new StateStore();
  const watch = new Cfx400Watch(readWallClock(), store.read(), (tone) => sound.play(tone));
  const sound = new WatchSound(new SoundOutput(), () => watch.currentTone);
  let isSoundOn = untrack(() => startsWithSound);

  let display = $state.raw(watch.display);
  let label = $state(writeDisplay(watch.display));
  let hidesSetting = $state(false);

  let frame = 0;
  let modeNameShownAt = 0;

  /** When B went down, while it may still start the setting. */
  let bPressedAt: number | undefined;

  let flashStartedAt = 0;

  /** What holds which key down: a mouse, a finger, or a computer key, also one without a key of the watch. */
  let held: ReadonlyMap<string, Cfx400Key | undefined> = $state.raw(new Map());

  const downKeys = $derived(new Set(held.values()));

  onMount(() => {
    updateAudible();
    if (!document.hidden) {
      frame = requestAnimationFrame(advance);
    }

    return () => cancelAnimationFrame(frame);
  });

  /**
   * A hidden page counts as not shown (decided 2026-12-29): the time of the absence is passed once, at the return, so that
   * no alarm of this time is made up. Of one that began before, the rest is heard. No key stays down, because the page does
   * not hear when it goes up.
   */
  function followVisibility(): void {
    cancelAnimationFrame(frame);
    if (document.hidden) {
      releaseHeldKeys();
      updateAudible();
    } else {
      passTime(false);
      updateAudible();
      advance();
    }
  }

  function updateAudible(): void {
    sound.setAudible(isSoundOn && !document.hidden);
  }

  /** The watch goes on without sound, so the rest of an alarm is heard when the sound is on again. */
  export function turnSound(isOn: boolean): void {
    isSoundOn = isOn;
    updateAudible();
  }

  function passTime(isShown = !document.hidden): void {
    // Whole milliseconds, so that no tiny error of the sum cuts 1/100 s from the display.
    watch.setRunningTime(Math.round(performance.now() - openedAt));
    watch.setComputerTime(readWallClock(), isShown);
  }

  function advance(): void {
    passTime();
    sound.update();
    const now = performance.now();
    if (watch.display.modeName && now - modeNameShownAt >= modeNameTime) {
      watch.endModeName();
    }

    if (bPressedAt !== undefined && now - bPressedAt >= holdTime) {
      bPressedAt = undefined;
      watch.hold('B');
      flashStartedAt = now;
    }

    showState();
    frame = requestAnimationFrame(advance);
  }

  export function pressComputerKey(computerKey: Key): void {
    // The system repeats a key that is held down. It counts once, as on the other models.
    if (!computerKey.repeat && !held.has(identifyKey(computerKey))) {
      hold(identifyKey(computerKey), findCalculatorKey(computerKey));
    }

    sound.open();
  }

  export function releaseComputerKey(computerKey: Key): void {
    if (computerKey.key === 'Meta') {
      releaseHeldKeys(); // macOS does not report the other keys that go up while this one is down.
    } else {
      release(identifyKey(computerKey));
    }

    sound.open();
  }

  export function releaseHeldKeys(): void {
    [...held.keys()].forEach(release);
  }

  /** The place of the key stays the same when Shift changes meanwhile. Virtual keyboards have no places. */
  function identifyKey({ key, code }: Key): string {
    return `computer ${code || key}`;
  }

  function identifyPointer(event: PointerEvent): string {
    return `pointer ${event.pointerId}`;
  }

  function pressByPointer(event: PointerEvent, key: Cfx400Key): void {
    if (event.button === 0) {
      hold(identifyPointer(event), key);
    }
  }

  /** A browser allows the sound of a touch only when the finger goes up. */
  function releasePointer(event: PointerEvent): void {
    release(identifyPointer(event));
    sound.open();
  }

  function hold(source: string, key: Cfx400Key | undefined): void {
    held = new Map(held).set(source, key);
    if (key) {
      press(key);
    }
  }

  /** The key counts at its press, not at the next frame. */
  function press(key: Cfx400Key): void {
    passTime();
    const { modeName } = watch.display;
    watch.press(key);
    const now = performance.now();
    bPressedAt = key === 'B' ? now : undefined;
    flashStartedAt = now;
    if (watch.display.modeName !== modeName) { // The key that stops the alarm leaves the name as it was.
      modeNameShownAt = now;
    }

    store.write(watch.kept);
    showState();
  }

  /** The key goes up when nothing else holds it. */
  function release(source: string): void {
    const key = held.get(source);
    if (!held.has(source)) {
      return;
    }

    held = new Map([...held].filter(([other]) => other !== source));
    if (key && ![...held.values()].includes(key)) {
      if (key === 'B') {
        bPressedAt = undefined;
      }

      watch.release(key);
      showState(); // The light goes out at once.
    }
  }

  /** The label names all that the display shows, so the same label needs no new drawing. */
  function showState(): void {
    const shown = watch.display;
    const text = writeDisplay(shown);
    if (text !== label) {
      display = shown;
      label = text;
    }

    const isSetting = (shown.time?.setting ?? shown.alarm?.setting) !== undefined;
    hidesSetting = isSetting && (performance.now() - flashStartedAt) % flashTime >= flashTime / 2;
  }
</script>

<svelte:window
  onpointerdown={() => sound.open()}
  onpointerup={releasePointer}
  onpointercancel={(event) => release(identifyPointer(event))}
/>
<svelte:document onvisibilitychange={followVisibility} />

<svg viewBox="0 0 {drawingSize.width} {drawingSize.height}" role="group" aria-label="Casio CFX-400">
  <CaseDrawing />
  <LiquidCrystalDisplay {display} {hidesSetting} {label} />
  <!-- Under the keys: B is tiny on a phone, so a finger has a larger area than the mouse (decided 2026-12-29). -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <rect
    {...touchAreaOfB}
    class="touch"
    fill="transparent"
    onpointerdown={(event) => event.pointerType === 'touch' && pressByPointer(event, 'B')}
    oncontextmenu={(event) => event.preventDefault()}
  />
  {#each [...keyPlaces, ...buttonPlaces] as place (place.key)}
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

  .touch {
    touch-action: none; /* As on the keys: a small move of a held finger would else end the hold. */
  }
</style>
