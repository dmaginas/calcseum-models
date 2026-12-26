import { describe, expect, test } from 'vitest';
import { type Mg880Key, mg880Keys } from './key';
import { describeTone, Player } from './player';

/**
 * The switch, the notes, and the song: the cases of Mg880MelodyTests of the desktop app. The sources are those of the
 * section Melody mode of mg880-behaviour.md, or "own choice". The numbers of the requirements are those of epic-web-version.
 */
const blip = '1088 100% 0.03s';
const zero = '       0.';
const dark = '        ';
const songDisplay = '       ≡';

/** In seconds. One pass of the song has 64 of them (video A, 12.33 to 33.4 s). */
const beat = 0.273;

const noteKeys: readonly Mg880Key[] = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '.'];

const without = (...keys: Mg880Key[]) => mg880Keys.filter((key) => !keys.includes(key));

/** A note as `describeTone` writes it: from 100 % down to 30 %. */
const note = (frequency: number, step: number) =>
  [...Array.from({ length: 7 }, (_, i) => `${frequency} ${100 - 10 * i}% ${step}s`), `${frequency} 30% open`].join(', ');

function startMelodyMode(): Player {
  const player = new Player();
  player.game.moveSwitch('melody');
  player.takeTones();
  return player;
}

/** The memory holds 5, and the first note sounds. */
function startSong(): Player {
  const player = startMelodyMode();
  player.press('5', 'M+', 'GAME');
  player.wait(0.1);
  player.takeTones();
  return player;
}

function expectStopped(player: Player, display: string): void {
  expect(player.takeTones()).toEqual(['silence']);
  expect(player.display).toBe(display);
  player.wait(20);
  expect(player.takeTones()).toEqual([]);
  expect(player.display).toBe(display);
}

/** One open note, whatever its frequency is. */
const oneNote = [expect.stringMatching(/30% open$/)];

/** REQ-20 */
describe('notes', () => {
  /** Video A, 35.8 to 41 s; "." 0 and 9 are derived. The key goes up: video A. */
  test.each([
    ['.', 420], ['0', 472], ['1', 500], ['2', 564], ['3', 632], ['4', 672], ['5', 752], ['6', 840], ['7', 944], ['8', 1008],
    ['9', 1128],
  ] as const)('the note of %s fades until its key goes up', (key, frequency) => {
    const player = startMelodyMode();
    player.press(key);
    expect(player.takeTones()).toEqual([note(frequency, 0.11)]);
    player.wait(60); // Own choice: it stays at 30 %.
    expect(player.takeTones()).toEqual([]);
    player.game.release(key);
    expect(player.takeTones()).toEqual(['silence']);
  });

  /** Video A, 38 to 42 s. */
  test('the keys play a scale and calculate', () => {
    const player = startMelodyMode();
    for (const key of ['1', '2', '3', '4', '5', '6', '7', '8'] as const) {
      player.press(key);
      player.game.release(key);
    }

    const scale = [500, 564, 632, 672, 752, 840, 944, 1008];
    expect(player.takeTones()).toEqual(scale.flatMap((frequency) => [note(frequency, 0.11), 'silence']));
    expect(player.display).toBe('12345678.');
  });

  /** Own choice. */
  test('a second note key replaces the first note', () => {
    const player = startMelodyMode();
    player.press('1', '3');
    expect(player.takeTones()).toEqual([note(500, 0.11), note(632, 0.11)]);
    player.game.release('3');
    expect(player.takeTones()).toEqual(['silence']);
    player.game.release('1');
    expect(player.takeTones()).toEqual([]);

    player.press('1', '3');
    player.takeTones();
    player.game.release('1'); // The first one goes up first: the second still sounds.
    expect(player.takeTones()).toEqual([]);
  });

  /** Collector page: a blip. Its pitch, its length, and that it ends a held note: own choice. */
  test('the other keys blip and calculate', () => {
    for (const key of without(...noteKeys, 'GAME')) {
      const player = startMelodyMode();
      player.press('5');
      player.takeTones();
      player.press(key);
      player.game.release('5');
      player.game.release(key);
      expect(player.takeTones(), key).toEqual([blip]);
    }

    const player = startMelodyMode();
    player.press('2', '+', '3', '=');
    expect(player.display).toBe('       5.');
    player.press('AC');
    expect(player.display).toBe(zero);
  });

  /** Own choice: only AC and OFF end the error. */
  test('with an error, the keys only sound', () => {
    const player = startMelodyMode();
    player.press('6', '÷', '0', '=');
    for (const key of without('AC')) {
      player.takeTones();
      player.press(key);
      const expected = noteKeys.includes(key) ? oneNote : key === 'GAME' ? [] : [blip];
      expect(player.takeTones(), key).toEqual(expected);
      expect(player.display, key).toBe('E      0.');
    }

    player.game.moveSwitch('calculator');
    expect(player.display).toBe('E      0.');
    player.game.moveSwitch('melody');
    expect(player.display).toBe('E      0.');

    player.takeTones();
    player.press('AC');
    expect(player.takeTones()).toEqual([blip]);
    expect(player.display).toBe(zero);
  });
});

/** REQ-20 */
describe('the song', () => {
  /**
   * Video A, 12.33 to 33.4 s: the notes with their beats. The number of the fading steps: video A. Each note begins with its
   * beat, and the song begins again after 64 beats.
   */
  test('plays its notes again and again', () => {
    const song = ('500 1,632 1,672 1,752 2,- 3,500 1,632 1,672 1,752 2,- 3,500 1,632 1,672 1,752 2,632 2,500 2,632 2,564 5,'
      + '632 1,632 1,564 1,500 4,632 2,752 2,752 1,672 5,632 1,672 1,752 2,632 2,500 2,564 2,500 5')
      .split(',').map((text) => text.split(' ') as [frequency: string, beats: string]);
    expect(song.reduce((sum, [, beats]) => sum + Number(beats), 0)).toBe(64);

    const player = startMelodyMode();
    player.press('GAME');
    for (const [frequency, beats] of [...song, ...song]) {
      const step = (273 * Number(beats)) / 8 / 1000;
      expect(player.takeTones()).toEqual([frequency === '-' ? 'silence' : note(Number(frequency), step)]);
      player.wait(Number(beats) * beat - 0.001);
      expect(player.takeTones()).toEqual([]);
      expect(player.display).toBe(songDisplay);
      player.wait(0.001);
    }
  });

  /** Own choice: MELODY clears the calculation and the constant, and the memory stays. */
  test('clears the calculation and keeps the memory', () => {
    const player = startMelodyMode();
    player.press('5', 'M+', '2', '+', '+');
    expect(player.game.hasConstant).toBe(true);
    player.press('GAME');
    expect(player.game.hasConstant).toBe(false);
    expect(player.game.hasMemory).toBe(true);

    player.press('GAME');
    expect(player.display).toBe(zero);
    player.press('3', '=');
    expect(player.display).toBe('       3.');
    player.press('MR');
    expect(player.display).toBe('       5.');
  });

  /** Own choice: MELODY and AC stop the song without a blip. */
  test.each([['GAME', true], ['AC', false]] as const)('stops with %s', (key, keepsMemory) => {
    const player = startSong();
    player.press(key);
    expectStopped(player, zero);
    expect(player.game.hasMemory).toBe(keepsMemory);
  });

  /** REQ-18, REQ-20. Own choice. */
  test.each([['calculator', zero], ['off', dark]] as const)('stops with the switch at %s', (position, display) => {
    const player = startSong();
    player.game.moveSwitch(position);
    expectStopped(player, display);
    player.game.moveSwitch('melody');
    expect(player.display).toBe(zero);
  });

  /** Own choice. */
  test('stops with a note key, which plays its note', () => {
    for (const key of noteKeys) {
      const player = startSong();
      player.press(key);
      expect(player.takeTones(), key).toEqual(oneNote);
      expect(player.display).toBe(key === '.' ? zero : `       ${key}.`);
      player.wait(20);
      expect(player.takeTones()).toEqual([]);
      player.game.release(key);
      expect(player.takeTones()).toEqual(['silence']);
    }
  });

  /** Own choice. */
  test('goes on with the other keys', () => {
    const player = startSong();
    for (const key of without(...noteKeys, 'GAME', 'AC')) {
      player.press(key);
      player.game.release(key);
    }

    expect(player.takeTones()).toEqual([]);
    expect(player.display).toBe(songDisplay);
    player.press('GAME');
    expect(player.display).toBe(zero);
    expect(player.game.hasMemory).toBe(true);
  });

  /** Own choice: a held note ends with the start of the song, and its key does not end the song. */
  test('does not end with a key that was held before', () => {
    const player = startMelodyMode();
    player.press('6', 'GAME');
    player.takeTones();
    player.game.release('6');
    expect(player.takeTones()).toEqual([]);
    expect(player.display).toBe(songDisplay);
  });

  /** REQ-21. Own choice: "sound on" lets the song be heard from its current beat. */
  test('knows the rest of its current note', () => {
    const player = startMelodyMode();
    const describeRest = () => describeTone(player.game.songTone);
    expect(describeRest()).toBe('silence');
    player.press('GAME');
    player.wait(3 * beat); // Sol, two beats: eight volumes of 0.06825 s.
    expect(describeRest()).toBe(note(752, 0.06825));

    player.wait(0.4); // 0.4 s are 5.86 of them.
    expect(describeRest()).toBe('752 50% 0.0095s, 752 40% 0.06825s, 752 30% open');
    player.wait(0.14);
    expect(describeRest()).toBe('752 30% open');

    player.wait(0.1); // The rest after it.
    expect(describeRest()).toBe('silence');
    player.press('GAME');
    expect(describeRest()).toBe('silence');
  });

  /** INV-3: the length of the parts of the time does not matter. */
  test('advances by one long time as by many short ones', () => {
    const [one, many] = [startSong(), startSong()];
    one.wait(20);
    for (let i = 0; i < 20_000; i++) {
      many.wait(0.001);
    }

    expect(one.takeTones()).toEqual(many.takeTones());
    expect(describeTone(one.game.songTone)).toBe(describeTone(many.game.songTone));
  });
});

/** REQ-18 */
describe('switch', () => {
  /** Collector page: the memory is lost. The rest: own choice. */
  test('OFF is dark and silent, and clears everything but the high score', () => {
    const player = new Player('', 220);
    player.press('5', 'M+', '2', '+', '+');
    player.game.moveSwitch('off');
    player.takeTones();
    for (const key of mg880Keys) {
      player.press(key);
      player.game.release(key);
      player.wait(1);
      expect(player.display, key).toBe(dark);
      expect(player.game.hasMemory || player.game.hasConstant || player.game.isGameOver, key).toBe(false);
    }

    expect(player.takeTones()).toEqual([]);
    player.game.moveSwitch('melody');
    expect(player.display).toBe(zero);
    player.game.moveSwitch('calculator');
    player.press('MR');
    expect(player.display).toBe(zero);
    player.press('GAME');
    expect(player.display).toBe('  000220');
  });

  /** Own choice. */
  test('OFF ends an error', () => {
    const player = new Player();
    player.press('6', '÷', '0', '=');
    player.game.moveSwitch('off');
    player.game.moveSwitch('calculator');
    expect(player.display).toBe(zero);
    player.press('4');
    expect(player.display).toBe('       4.');
  });

  /** Video A, 42 to 46 s: the number stays. The rest of the calculation and the other direction: own choice. */
  test.each([['melody', 'calculator'], ['calculator', 'melody']] as const)(
    'the calculation outlives the way from %s to %s',
    (before, after) => {
      const player = new Player();
      player.game.moveSwitch(before);
      player.press('7', 'M+', '2', '+');
      player.game.moveSwitch(after);
      expect(player.display).toBe('       2.');
      player.press('3', '=');
      expect(player.display).toBe('       5.');
      player.press('MR');
      expect(player.display).toBe('       7.');
    },
  );

  /** Own choice: also a running tone goes on. */
  test('the current position does not end the song', () => {
    const player = startSong();
    player.game.moveSwitch('melody');
    expect(player.takeTones()).toEqual([]);
    expect(player.display).toBe(songDisplay);
  });

  /** Own choice. The first shot brings 60 points, which would be a new high score. */
  test.each([['melody', zero], ['off', dark]] as const)('%s ends a game without a new high score', (position, display) => {
    const player = Player.inRound1();
    player.press('+');
    player.game.moveSwitch(position);
    expect(player.display).toBe(display);
    player.wait(60);
    expect(player.display).toBe(display);
    player.game.moveSwitch('calculator');
    expect(player.display).toBe(zero);
    expect(player.game.highScore).toBe(0);
  });

  /** Own choice: also from `GAME OVER`, where the high score is already set. */
  test('melody leaves GAME OVER and keeps its high score', () => {
    const player = Player.inRound1('0');
    player.fire(30);
    expect(player.game.isGameOver).toBe(true);
    player.game.moveSwitch('melody');
    expect(player.game.isGameOver).toBe(false);
    expect(player.display).toBe(zero);
    expect(player.game.highScore).toBe(60);
  });

  /** Collector page: the start of the game clears the memory. */
  test('the memory that the game clears is also empty in the melody mode', () => {
    const player = new Player();
    player.press('5', 'M+');
    expect(player.game.hasMemory).toBe(true);
    player.press('GAME');
    expect(player.game.hasMemory).toBe(false);
    player.game.moveSwitch('melody');
    player.press('MR');
    expect(player.display).toBe(zero);
  });
});
