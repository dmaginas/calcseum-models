<!--
  @component The MG-880: passes the time, the keys, and the computer keyboard to the engine, shows its display, plays its
  tones, and keeps the high score.
-->
<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import type { Key } from '../../shared/calcseum.js';
  import { SoundOutput } from '../../shared/sound/sound-output';
  import { silence, type Tone } from '../../shared/sound/tone';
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

  interface Props {
    /** Gives the next invader of the game, 0 to 9. */
    nextDigit: () => number;

    /** At the start. Later, `turnSound` changes it. */
    startsWithSound: boolean;
  }

  let { nextDigit, startsWithSound }: Props = $props();

  const highScore = new HighScore();
  let savedHighScore = highScore.read();
  const simulator = new Mg880Simulator(untrack(() => nextDigit), savedHighScore, play);
  const clock = new GameClock(() => performance.now(), (time) => simulator.advance(time));

  const output = new SoundOutput();
  let isSoundOn = untrack(() => startsWithSound);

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

  /**
   * The game and the song stand still while the page is hidden, and do not catch up. A tone of the game and a held note do
   * not come back.
   */
  function followVisibility(): void {
    stop();
    if (document.hidden) {
      play(silence);
    } else {
      clock.start();
      frame = requestAnimationFrame(advance);
      play(simulator.songTone);
    }
  }

  function play(tone: Tone): void {
    if (isSoundOn) {
      output.play(tone);
    }
  }

  /** The song goes on without sound, so it is heard again from its current beat. */
  export function turnSound(isOn: boolean): void {
    isSoundOn = isOn;
    output.play(isOn ? simulator.songTone : silence);
  }

  /** Call it after each action of the user had its effect. */
  function unlockSound(): void {
    if (isSoundOn) {
      output.unlock();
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

    unlockSound();
  }

  export function releaseComputerKey(computerKey: Key): void {
    if (computerKey.key === 'Meta') {
      releaseHeldKeys(); // macOS does not report the other keys that go up while this one is down.
    } else {
      release(identifyKey(computerKey));
    }

    unlockSound();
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

  /** The key goes up when nothing else holds it. */
  function release(source: string): void {
    const key = held.get(source);
    if (held.has(source)) {
      held = new Map([...held].filter(([other]) => other !== source));
    }

    if (key && ![...held.values()].includes(key)) {
      simulator.release(key);
    }
  }

  function releasePointer(event: PointerEvent): void {
    release(identifyPointer(event));
    unlockSound();
  }

  function moveSwitch(position: SwitchPosition): void {
    clock.tick(); // A game that is over by now keeps its high score.
    simulator.moveSwitch(position);
    if (position === 'melody' && isSoundOn) {
      output.open(); // Before the first note
    }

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
  onpointerup={releasePointer}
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
