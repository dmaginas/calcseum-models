import { describe, expect, test, vi } from 'vitest';
import { findCalculatorKey } from './computer-keyboard';
import { createDigitSource } from './digits';
import { GameClock } from './game-clock';
import { HighScore, highScoreName } from './high-score';
import { type Mg880Key, mg880Keys } from './key';
import { Player } from './player';

/**
 * What stands between the engine and the page: the switch, the time, the high score, and the computer keyboard. The numbers
 * of the requirements are those of epic-web-version.
 */

/** REQ-18: the start position and the start display. */
test('the MG-880 starts in the position CAL with a zero', () => {
  const player = new Player();
  expect(player.game.switchPosition).toBe('calculator');
  expect(player.display).toBe('       0.');
});

describe('switch', () => {
  /** REQ-18. Collector page: the memory is lost. The rest: own choice. */
  test('OFF is dark, ignores the keys, and clears everything but the high score', () => {
    const player = new Player('', 220);
    player.press('5', 'M+', '2', '+', '+');
    player.game.moveSwitch('off');
    for (const key of mg880Keys) {
      player.press(key);
      expect(player.display, key).toBe('        ');
      expect(player.game.hasMemory, key).toBe(false);
      expect(player.game.hasConstant, key).toBe(false);
    }

    player.wait(10);
    expect(player.display).toBe('        ');
    player.game.moveSwitch('calculator');
    expect(player.display).toBe('       0.');
    player.press('MR');
    expect(player.display).toBe('       0.');
    player.press('GAME');
    expect(player.display).toBe('  000220');
  });

  /** REQ-18. Own choice. */
  test('OFF ends an error', () => {
    const player = new Player();
    player.press('6', '÷', '0', '=');
    player.game.moveSwitch('off');
    player.game.moveSwitch('calculator');
    expect(player.display).toBe('       0.');
    player.press('4');
    expect(player.display).toBe('       4.');
  });

  /** REQ-18. Own choice. The first shot brings 60 points, which would be a new high score. */
  test('OFF during a game sets no high score', () => {
    const player = Player.inRound1('0', 50);
    player.fire(1);
    player.game.moveSwitch('off');
    player.game.moveSwitch('calculator');
    expect(player.display).toBe('       0.');
    expect(player.game.highScore).toBe(50);
  });

  /** REQ-18. Own choice: also from `GAME OVER`, where the high score is already set. */
  test('OFF leaves GAME OVER and keeps its high score', () => {
    const player = Player.inRound1('0');
    player.fire(30);
    expect(player.game.isGameOver).toBe(true);
    player.game.moveSwitch('off');
    expect(player.game.isGameOver).toBe(false);
    player.game.moveSwitch('calculator');
    expect(player.display).toBe('       0.');
    expect(player.game.highScore).toBe(60);
  });

  /** Own choice. */
  test('the current position changes nothing', () => {
    const player = new Player();
    player.press('7');
    player.game.moveSwitch('calculator');
    expect(player.display).toBe('       7.');
    expect(player.takeTones()).toEqual([]);
  });
});

/** REQ-18; mg880-behaviour.md, own choices for the game. */
describe('time', () => {
  function startClock(player: Player) {
    let now = 5000;
    const clock = new GameClock(() => now, (time) => player.game.advance(time));
    clock.start();
    return {
      clock,
      /** The time passes without a frame. */
      pass: (milliseconds: number) => (now += milliseconds),
      run(milliseconds: number) {
        for (let i = 0; i < milliseconds; i += 10) {
          now += 10;
          clock.tick();
        }
      },
    };
  }

  test('the frames move the game', () => {
    const player = Player.inRound1('12');
    const { run } = startClock(player);
    run(1170);
    expect(player.display).toBe('0≡     1');
    run(10);
    expect(player.display).toBe('0≡    12');
  });

  test('on a hidden page, the game stands still and does not catch up', () => {
    const player = Player.inRound1('12');
    const { clock, pass, run } = startClock(player);
    run(1000);
    clock.stop();
    pass(10_000);
    clock.tick(); // For example a key that comes nevertheless.
    expect(player.display).toBe('0≡     1');
    clock.start();
    clock.tick();
    expect(player.display).toBe('0≡     1');
    run(170);
    expect(player.display).toBe('0≡     1');
    run(10);
    expect(player.display).toBe('0≡    12');
  });

  test('after 2 s without a frame, the game advances by 0.1 s only', () => {
    const player = Player.inRound1('12');
    const { clock, pass, run } = startClock(player);
    run(1000);
    pass(2000);
    clock.tick();
    expect(player.display).toBe('0≡     1');
    run(70);
    expect(player.display).toBe('0≡     1');
    run(10);
    expect(player.display).toBe('0≡    12');
  });
});

/** REQ-19 */
describe('high score', () => {
  function createStorage(stored?: string) {
    const values = new Map(stored === undefined ? [] : [[highScoreName, stored]]);
    return {
      getItem: (name: string) => values.get(name) ?? null,
      setItem: (name: string, value: string) => void values.set(name, value),
      values,
    };
  }

  const refuse = () => {
    throw new DOMException('refused', 'SecurityError');
  };

  /** Ends a game with 220 points, as in video B, and keeps its high score. */
  function playTo220(highScore: HighScore): void {
    const player = Player.inRound1('296229 4119115191 3111111111111111', highScore.read());
    player.waitUntil(() => player.display === '0=     4');
    for (const [invader, place] of [['4', 3], ['9', 3], ['5', 2], ['9', 1], ['3', 4]] as const) {
      player.hitAt(invader, place);
    }

    player.waitUntil(() => player.game.isGameOver);
    expect(player.display).toBe('1-000220');
    highScore.raise(player.game.highScore);
  }

  /** What GAME shows after the start with this high score. */
  function showAfterGame(highScore: HighScore): string {
    const player = new Player('', highScore.read());
    player.press('GAME');
    return player.display;
  }

  test('is there again after a reload', () => {
    const storage = createStorage();
    playTo220(new HighScore(() => storage));
    expect([...storage.values]).toEqual([['mg-880.high-score', '000220']]);
    expect(showAfterGame(new HighScore(() => storage))).toBe('  000220');
  });

  test.each([undefined, '', 'abc', '-5', '1.5', '1e3', ' 220', '1000000'])('counts as 000000 if %j is stored', (stored) =>
    expect(showAfterGame(new HighScore(() => createStorage(stored)))).toBe('  000000'));

  test.each([['000500', 500], ['500', 500], ['999999', 999_999]])('is read from %j', (stored, expected) =>
    expect(new HighScore(() => createStorage(stored)).read()).toBe(expected));

  test('counts as 000000 if the browser refuses the storage or the reading', () => {
    expect(showAfterGame(new HighScore(refuse))).toBe('  000000');
    expect(showAfterGame(new HighScore(() => ({ ...createStorage('000500'), getItem: refuse })))).toBe('  000000');
  });

  test('replaces a stored value that is not valid', () => {
    const storage = createStorage('abc');
    new HighScore(() => storage).raise(220);
    expect(storage.getItem(highScoreName)).toBe('000220');
  });

  test('stays until the page is closed if the browser refuses to store it', () => {
    const storage = { ...createStorage(), setItem: refuse };
    const highScore = new HighScore(() => storage);
    playTo220(highScore);
    expect(showAfterGame(highScore)).toBe('  000220');
    expect(showAfterGame(new HighScore(() => storage))).toBe('  000000');
  });

  test('does not replace a higher one, for example of another window', () => {
    const storage = createStorage();
    const highScore = new HighScore(() => storage);
    expect(highScore.read()).toBe(0);
    storage.setItem(highScoreName, '000500');
    highScore.raise(220);
    expect(storage.getItem(highScoreName)).toBe('000500');
  });
});

/** REQ-10. mg880-behaviour.md, Computer keyboard: our own choice. */
describe('computer keyboard', () => {
  const find = (key: string, modifiers = {}) =>
    findCalculatorKey({ key, ctrlKey: false, altKey: false, metaKey: false, ...modifiers });

  const table: [keys: string[], expected: Mg880Key][] = [
    ...Array.from('0123456789', (digit): [string[], Mg880Key] => [[digit], digit as Mg880Key]),
    [['.', ','], '.'],
    [['+'], '+'],
    [['-'], '-'],
    [['*'], '×'],
    [['/'], '÷'],
    [['%'], '%'],
    [['Enter', '='], '='],
    [['Backspace'], 'C'],
    [['Delete'], 'AC'],
    [['g', 'G'], 'GAME'],
    [['r', 'R'], 'MR'],
    [['m', 'M'], 'M+'],
    [['n', 'N'], 'M-'],
  ];

  test.each(table)('%j press %s', (keys, expected) => expect(keys.map((key) => find(key))).toEqual(keys.map(() => expected)));

  test('the table has every key', () => expect(new Set(table.map(([, key]) => key)).size).toBe(23));

  test.each(['q', 'c', ' ', 'Escape', 'Tab', 'constructor'])('%j does nothing', (key) => expect(find(key)).toBeUndefined());

  test.each(['ctrlKey', 'altKey', 'metaKey'])('a shortcut with %s does nothing', (modifier) =>
    expect(['g', '5', 'Enter', 'Delete'].map((key) => find(key, { [modifier]: true }))).toEqual(Array(4).fill(undefined)));
});

describe('invaders', () => {
  test('come from the address in a browser test, and then zeros', () => {
    const next = createDigitSource('?digits=2907');
    expect(Array.from({ length: 6 }, next)).toEqual([2, 9, 0, 7, 0, 0]);
  });

  test.each(['', '?other=1', '?digits=2n'])('are random with the address %j', (search) => {
    const random = vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.55).mockReturnValueOnce(0.9999);
    const next = createDigitSource(search);
    expect([next(), next(), next()]).toEqual([0, 5, 9]);
    random.mockRestore();
  });
});
