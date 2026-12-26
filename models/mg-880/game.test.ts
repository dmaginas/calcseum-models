import { describe, expect, test } from 'vitest';
import { mg880Keys } from './key';
import { Player } from './player';

/**
 * The tests of the C# engine, see Mg880GameTests.cs and Mg880SoundTests.cs in the repository Calcseum. Each one names its
 * source as mg880-behaviour.md does: "Video A, B, C" with the second, "SL-880" for the manual of the successor, or "own
 * choice" for a case that no source decides. The invaders that a source does not show are invented. The numbers of the
 * requirements are those of epic-casio-mg880.
 */

/** One step of round 1 in seconds: video B, 7 to 13 s. */
const step = 1.18;

/** REQ-05. Video A, 47 to 50 s; SL-880. The places of the high score and of 16-30: own choice. */
test('the game starts with the high score and the numbers of the round', () => {
  const player = new Player('2', 220);
  expect(player.display).toBe('       0.');

  player.press('GAME');
  expect(player.display).toBe('  000220');
  player.wait(1.99);
  expect(player.display).toBe('  000220');
  player.wait(0.01);
  expect(player.display).toBe('   16-30');
  player.wait(1.99);
  expect(player.display).toBe('   16-30');
  player.wait(0.01);
  expect(player.display).toBe('0≡     2');
});

/** REQ-06. Video B, 7 to 13 s. */
test('the invaders advance with each step', () => {
  const player = Player.inRound1('296229');
  for (const field of ['     2', '    29', '   296', '  2962', ' 29622', '296229']) {
    expect(player.display).toBe(`0≡${field}`);
    player.wait(step - 0.01);
    expect(player.display).toBe(`0≡${field}`);
    player.wait(0.01);
  }

  expect(player.display).toBe('  000000'); // The field was full.
});

/** REQ-06. Video A, 73 to 77 s: after the 16th invader. The digits are invented. */
test('empty places follow the last invader', () => {
  const player = Player.inRound1('0000 0000 0000 0123');
  for (let i = 0; i < 12; i++) {
    player.hitAt('0', 1);
  }

  player.waitFor('3', 1);
  expect(player.display.slice(2)).toBe('  0123');
  player.wait(step);
  expect(player.display.slice(2)).toBe(' 0123 ');
  player.hitAt('2', 3); // Those on the left of the gap move right.
  expect(player.display.slice(2)).toBe('  013 ');
  player.wait(step);
  expect(player.display.slice(2)).toBe(' 013  ');
  expect(player.digitCount).toBe(16);
});

/** REQ-07. SL-880. */
test('AIM counts the sight up', () => {
  const player = Player.inRound1();
  let sights = '';
  for (let i = 0; i < 11; i++) {
    player.press('.');
    sights += player.display[0];
  }

  expect(sights).toBe('123456789n0');
});

/** REQ-07. Video C, 358 s; video A, 61 and 72 s. */
test('FIRE hits the left one of equal invaders', () => {
  const player = Player.inRound1('05041');
  player.waitFor('1', 1);
  expect(player.display).toBe('0≡ 05041');

  player.fire(1);
  expect(player.display).toBe('0≡  5041');
});

/** REQ-07. SL-880: 30 shots in a round, and each counts. */
test('a shot without an equal invader changes only the number of shots', () => {
  const player = Player.inRound1('5');
  for (let i = 0; i < 29; i++) {
    player.fire(1);
    expect(player.display).toBe('0≡     5');
  }

  player.fire(1);
  expect(player.display).toBe('1-000000');
  expect(player.game.isGameOver).toBe(true);
});

/** REQ-07. Video A, 58 s. That the time of the step stands still: own choice. */
test('the display is dark after a hit, and the step waits', () => {
  const player = Player.inRound1('05');
  player.wait(1);
  player.press('+');
  player.expectDarkFor(0.1, '0≡      ');

  player.wait(step - 1 - 0.01);
  expect(player.display).toBe('0≡      ');
  player.wait(0.01);
  expect(player.display).toBe('0≡     5');
});

/** REQ-14, correction. Video A, 54.3 and 91.7 s. That the time of the step stands still: own choice. */
test('the display is dark after a miss, and the step waits', () => {
  const player = Player.inRound1('55');
  player.wait(1);
  player.press('+');
  player.expectDarkFor(0.1, '0≡     5');

  player.wait(step - 1 - 0.01);
  expect(player.display).toBe('0≡     5');
  player.wait(0.01);
  expect(player.display).toBe('0≡    55');
});

function aimAtUfo(): Player {
  const player = Player.inRound1('73');
  player.hitAt('7', 1);
  player.hitAt('3', 1);
  player.waitFor('n', 1);
  player.aim('n');
  player.takeTones();
  return player;
}

/** REQ-14, correction. Own choice: a miss does not shorten the 0.5 s after a UFO. */
test('a miss does not shorten the dark time after a UFO', () => {
  const player = aimAtUfo();
  player.press('+');
  player.wait(0.1);
  player.press('+');
  player.expectDarkFor(0.4, 'n≡      ');
});

/** REQ-07, REQ-08, REQ-09. Video A, 93 s; SL-880: 300 points more. */
test('a UFO darkens the display longer and brings 300 points more', () => {
  const player = aimAtUfo();
  player.press('+');
  player.expectDarkFor(0.5, 'n≡      ');
  expect(player.findScore()).toBe(60 + 60 + 360);
});

/** REQ-08. SL-880. */
test.each([[1, 60], [2, 50], [3, 40], [4, 30], [5, 20], [6, 10]])('in stage 1, place %i gives %i points', (place, points) => {
  const player = Player.inRound1('7111111');
  player.hitAt('7', place);
  expect(player.findScore()).toBe(points);
});

/** REQ-08, REQ-12. SL-880. */
test.each([[2, 100], [3, 80], [4, 60], [5, 40], [6, 20]])('in stage 2, place %i gives %i points', (place, points) => {
  const player = Player.inRound1('0'.repeat(9 * 16) + '7111111');
  player.clearRounds(9);
  expect(player.display).toBe('0≡    7 ');
  player.hitAt('7', place);
  expect(player.findScore()).toBe(9 * 16 * 60 + points);
});

/** REQ-08. Own choice: the step comes first, so the hit brings the points of the next place. */
test('a step that is due comes before the shot', () => {
  const early = Player.inRound1('01');
  early.wait(step - 0.001);
  early.press('+');
  expect(early.findScore()).toBe(60);

  const due = Player.inRound1('01');
  due.wait(step);
  due.press('+');
  expect(due.findScore()).toBe(50);
});

/**
 * REQ-08, REQ-09, REQ-10, REQ-11. Video B, round 1: the first six invaders, and the five hits with their places. The other
 * invaders are invented so that these hits are possible.
 */
test('replay of video B', () => {
  const player = Player.inRound1('296229 4119115191 3111111111111111');
  player.waitUntil(() => player.display === '0=     4');
  player.hitAt('4', 3);
  player.hitAt('9', 3);
  player.hitAt('5', 2);
  player.hitAt('9', 1);
  player.waitUntil(() => player.display === '  000190');
  player.hitAt('3', 4);
  expect(player.display).toBe('3-   111');
  player.waitFor('n', 1);
  expect(player.display).toBe('3-  111n'); // 4 + 9 + 5 + 9 + 3 = 30

  player.waitUntil(() => player.game.isGameOver);
  expect(player.display).toBe('1-000220');
  expect(player.game.highScore).toBe(220);
});

/**
 * REQ-08, REQ-09, REQ-12. Video A, round 2: the invaders, the hits 5 7 8 before the UFO, and the points. The places and the
 * order of the later hits are not known; these are invented so that they give the same points. So is round 1, which only
 * brings the 600 points from before.
 */
test('replay of round 2 of video A', () => {
  const player = Player.inRound1('0'.repeat(16) + '754826 510589048');
  for (const place of [4, 4, 4, 4, 4, 4, 4, 3, 3, 3, 3, 3, 3, 3, 2, 1]) {
    player.hitAt('0', place);
  }

  expect(player.display).toBe('1-000600');

  player.hitAt('5', 1);
  player.hitAt('7', 5);
  player.hitAt('8', 3);
  player.hitAt('4', 3);
  expect(player.display).not.toContain('n');
  player.waitFor('n', 1);
  expect(player.digitCount).toBe(16 + 6); // The UFO is the seventh invader: 5 + 7 + 8 = 20.
  const hits: [invader: string, place: number][] = [
    ['2', 4], ['n', 3], ['6', 3], ['0', 1], ['5', 3], ['1', 6], ['5', 6], ['8', 5], ['9', 6], ['8', 4], ['4', 5], ['0', 5],
  ];
  hits.forEach(([invader, place]) => player.hitAt(invader, place));

  expect(player.display).toBe('2-001390'); // 790 more than before
  expect(player.digitCount).toBe(16 + 15); // One of the 16 invaders was a UFO.
});

/** REQ-09. SL-880 names the sums 10, 20, 30. */
test('a sum of zero brings no UFO', () => {
  const player = Player.inRound1();
  player.clearRoundOfZeros();
  expect(player.display).toBe('1-000960');
  expect(player.digitCount).toBe(16);
});

/** REQ-09. Own choice: a zero does not change the sum, so it brings no second UFO. */
test('a zero after a multiple of 10 brings no UFO', () => {
  const player = Player.inRound1('5501');
  player.hitAt('5', 1);
  player.hitAt('5', 1);
  player.hitAt('n', 1);
  player.hitAt('0', 1);
  player.wait(step);
  expect(player.display.at(-1)).toBe('1');
});

/** REQ-09. Own choice: the UFO comes although one more hit changes the sum before the next step. */
test('the UFO still comes after another quick hit', () => {
  const player = Player.inRound1('553');
  player.waitFor('3', 1);
  player.hitAt('5', 3);
  player.hitAt('5', 2);
  player.hitAt('3', 1);
  player.wait(step);
  expect(player.display.at(-1)).toBe('n');
});

/** REQ-09. mg880-behaviour.md, Game: none comes after the 16th invader. The digits are invented. */
test('no UFO comes after the 16th invader', () => {
  const player = Player.inRound1('0'.repeat(14) + '46');
  for (let i = 0; i < 14; i++) {
    player.hitAt('0', 1);
  }

  player.waitFor('6', 1);
  player.hitAt('4', 2);
  player.hitAt('6', 1);
  expect(player.display).toBe('1-000950'); // 14 × 60 + 50 + 60
  player.wait(2);
  expect(player.display).toBe('0≡     0'); // Round 2.
});

/** REQ-09, REQ-10. Own choice: the UFO is due after the 16th invader, and a lost life brings more invaders. */
test('a UFO that is due comes after a lost life', () => {
  const player = Player.inRound1('0'.repeat(13) + '551');
  for (let i = 0; i < 13; i++) {
    player.hitAt('0', 1);
  }

  player.waitFor('1', 1);
  player.hitAt('5', 3);
  player.hitAt('5', 2);
  player.waitUntil(() => player.display === '0=      ');
  player.wait(step);
  expect(player.display).toBe('0=     n');
});

/**
 * REQ-10. Video A, 112 to 132 s: 1 hit, a lost life, and 15 invaders after it; the sum goes on. The digits are invented.
 * That the score stands without the round, and that the first invader comes after one step: own choice.
 */
test('a lost life empties the field and keeps the sum', () => {
  const player = Player.inRound1('3111111 7' + '2'.repeat(14));
  player.hitAt('3', 1);
  player.waitFor('1', 6);
  expect(player.display).toBe('3≡111111');
  player.waitUntil(() => player.display === '  000060');
  player.wait(1.98);
  expect(player.display).toBe('  000060');
  player.wait(0.02);
  expect(player.display).toBe('0=      ');
  player.wait(step);
  expect(player.display).toBe('0=     7');
  player.hitAt('7', 1); // 3 + 7 = 10
  player.hitAt('n', 1);

  // 16 less the hits: 13 more invaders, all of them hit for 60 points.
  for (let i = 0; i < 13; i++) {
    player.hitAt('2', 1);
  }

  expect(player.display).toMatch(/^1-/);
  expect(player.game.isGameOver).toBe(false);
});

/** REQ-10. SL-880: 30 shots in a round. Video B: the bars of the lives. */
test('a lost life keeps the number of shots', () => {
  const player = Player.inRound1('5');
  player.fire(20);
  player.aim('9');
  player.waitUntil(() => player.display.startsWith('0= '));
  player.aim('9');
  player.fire(9);
  expect(player.game.isGameOver).toBe(false);
  player.fire(1);
  expect(player.game.isGameOver).toBe(true);
});

/** REQ-11. Video B: three bars, two, one, and the end. */
test('the game ends with the third life', () => {
  const player = Player.inRound1();
  let lives = '';
  while (!player.game.isGameOver) {
    if (player.display.startsWith('0') && !lives.endsWith(player.display[1]!)) {
      lives += player.display[1];
    }

    player.wait(0.1);
  }

  expect(lives).toBe('≡=-');
  expect(player.display).toBe('1-000000');
  player.wait(600);
  expect(player.display).toBe('1-000000');
  expect(player.game.isGameOver).toBe(true);
});

/** REQ-11. Video C, 315 s: AC. SL-880: a new game. */
test('GAME OVER stays until GAME or AC', () => {
  const player = Player.inRound1('55');
  player.fire(30);
  for (const key of mg880Keys.filter((key) => key !== 'GAME' && key !== 'AC')) {
    player.press(key);
    expect(player.game.isGameOver, key).toBe(true);
    expect(player.display, key).toBe('1-000000');
  }

  player.press('AC');
  expect(player.game.isGameOver).toBe(false);
  expect(player.display).toBe('       0.');

  player.startGame();
  player.fire(30);
  expect(player.game.isGameOver).toBe(true);
  player.press('GAME');
  expect(player.game.isGameOver).toBe(false);
  expect(player.display).toBe('  000000');
});

/** REQ-11, REQ-07. Own choice: the display is dark after the last hit too, and then the end appears. */
test('a hit with the 30th shot counts before the game is over', () => {
  const player = Player.inRound1('50');
  player.fire(29);
  player.aim('5');
  player.press('+');
  expect(player.game.isGameOver).toBe(false);
  player.expectDarkFor(0.1, '1-000060');
  expect(player.game.isGameOver).toBe(true);
  expect(player.game.highScore).toBe(60);
});

/** REQ-12. Video A, 140 s: three lives again; SL-880: 16 invaders and 30 shots. */
test('a cleared round is followed by the next one', () => {
  const player = Player.inRound1('111111');
  player.waitUntil(() => player.display === '0=     0');
  player.fire(1);
  for (let i = 0; i < 15; i++) {
    player.hitAt('0', 1);
  }

  expect(player.display).toBe('1-000960');
  player.wait(1.99);
  expect(player.display).toBe('1-000960');
  player.wait(0.01);
  expect(player.display).toBe('0≡     0');
  const before = player.digitCount;
  player.aim('9');
  player.fire(14);
  player.clearRoundOfZeros(); // With the 30th shot: the round is cleared, and the game goes on. Own choice.
  expect(player.display).toBe('2-001920');
  expect(player.game.isGameOver).toBe(false);
  expect(player.digitCount - before).toBe(15);
  player.wait(2);
  expect(player.display).toBe('0≡     0');
});

/**
 * REQ-12. mg880-behaviour.md, Speed: round 1 from video B, 5 and 8 from video C, the others derived; stage 2 has the same
 * speeds, own choice. SL-880: the order of the stages, and the empty place in stage 2.
 */
test('the rounds become faster, and the stages follow each other', () => {
  const seconds = [1.18, 1.076, 0.972, 0.868, 0.764, 0.66, 0.556, 0.452, 0.348];
  const player = Player.inRound1();
  for (let i = 0; i < 27; i++) {
    const isStage2 = Math.floor(i / 9) === 1;
    const [first, second] = isStage2 ? ['0≡    0 ', '0≡   00 '] : ['0≡     0', '0≡    00'];
    expect(player.display).toBe(first);
    player.wait(seconds[i % 9]! - 0.001);
    expect(player.display).toBe(first);
    player.wait(0.001);
    expect(player.display).toBe(second);
    player.hitAt('0', isStage2 ? 3 : 2);
    for (let hit = 1; hit < 16; hit++) {
      player.hitAt('0', isStage2 ? 2 : 1);
    }

    expect(player.display.startsWith(`${(i % 9) + 1}-`)).toBe(true);
    player.wait(2);
  }
});

/** REQ-06, REQ-12. SL-880: five places in stage 2. */
test('the field of stage 2 is full with five invaders', () => {
  const player = Player.inRound1('0'.repeat(9 * 16) + '12345');
  player.clearRounds(9);
  player.waitFor('5', 2);
  expect(player.display).toBe('0≡12345 ');
  player.wait(step);
  expect(player.display).toBe('  008640');
});

/** REQ-13. SL-880: a higher score replaces the high score. */
test.each([[59, 60], [60, 60], [61, 61]])('after the high score %i, a game with 60 points leads to %i', (before, after) => {
  const player = Player.inRound1('05', before);
  player.press('+');
  player.fire(28);
  expect(player.game.highScore).toBe(before);
  player.fire(1);
  expect(player.game.highScore).toBe(after);
  player.press('GAME');
  expect(player.display).toBe(`  0000${after}`);
});

/** REQ-13. Own choice. */
test('AC during a game sets no high score', () => {
  const player = Player.inRound1('0');
  player.press('+', 'AC');
  expect(player.display).toBe('       0.');
  expect(player.game.highScore).toBe(0);
  player.wait(60);
  expect(player.display).toBe('       0.');
});

/** Own choice. */
test('GAME does nothing during a game', () => {
  const player = new Player('5', 7);
  player.press('GAME');
  player.wait(1);
  player.press('GAME');
  player.wait(1);
  expect(player.display).toBe('   16-30');
  player.press('GAME');
  player.wait(2);
  player.press('GAME');
  expect(player.display).toBe('0≡     5');
});

/** Own choice: AIM and FIRE do nothing while a score or 16-30 is shown. */
test('AIM and FIRE do nothing while a score is shown', () => {
  const player = new Player('5');
  const aimAndFire = () => {
    const { display } = player;
    player.fire(30);
    player.press('.');
    expect(player.display).toBe(display);
  };
  player.press('GAME');
  aimAndFire(); // The high score.
  player.wait(2);
  aimAndFire(); // 16-30
  player.wait(2);
  expect(player.display).toBe('0≡     5');
  player.waitUntil(() => player.display === '  000000');
  aimAndFire(); // The score after a lost life.
  player.waitUntil(() => player.display === '0=      ');
  player.fire(29); // The field is empty, so each shot misses.
  expect(player.game.isGameOver).toBe(false);
  player.fire(1);
  expect(player.game.isGameOver).toBe(true);
});

/** Own choice: the calculator keys do nothing during a game. */
test('the other keys do nothing', () => {
  const player = Player.inRound1('5');
  for (const key of mg880Keys.filter((key) => !['GAME', 'AC', '.', '+'].includes(key))) {
    player.press(key);
    expect(player.display, key).toBe('0≡     5');
  }
});

/** Own choice: the display has 6 digits for the score. Stage 2 brings up to 1600 points in a round. */
test('the score stops at six digits', { timeout: 60_000 }, () => {
  const player = Player.inRound1();

  // 18 rounds bring 9 × 960 + 9 × 1600 = 23040 points, so 44 times are more than a million.
  player.clearRounds(44 * 18);
  player.clearRoundOfZeros();
  expect(player.display).toBe('1-999999');
});

/** INV-3: the length of the parts of the time does not matter. */
test('one long time equals many short ones', () => {
  const one = new Player('123456789');
  const many = new Player('123456789');
  one.press('GAME');
  many.press('GAME');
  one.wait(20);
  for (let i = 0; i < 20_000; i++) {
    many.wait(0.001);
  }

  expect(one.display).toBe(many.display);
  expect(one.display[1]).toBe('=');
});

/** REQ-14. mg880-behaviour.md, Sound; the time is that of video A. */
describe('tones', () => {
  const hit = '1088 100% 0.05s';
  const miss = '495 100% 0.03s';
  const lostLife = '736 100% 1.95s';
  const clearedRound =
    '1088 100% 0.21s, gap 0.22s, 1088 100% 0.43s, gap 0.22s, 1088 100% 0.43s, gap 0.22s, 1088 100% 0.21s';

  function startRound1(digits = ''): Player {
    const player = Player.inRound1(digits);
    player.takeTones();
    return player;
  }

  /** 46.2 s. The other pictures before the round have no tone of their own. */
  test('the game starts with a tone', () => {
    const player = new Player();
    player.press('GAME');
    expect(player.takeTones()).toEqual(['1088 100% 0.03s']);
    player.wait(4);
    expect(player.display).toBe('0≡     0');
    player.press('GAME'); // It does nothing now.
    expect(player.takeTones()).toEqual([]);
  });

  /** 52.4 s and 54.3 s. */
  test('hit and miss have different tones', () => {
    const player = startRound1('05');
    player.press('+');
    expect(player.takeTones()).toEqual([hit]);
    player.waitUntilLit();
    player.press('+');
    expect(player.takeTones()).toEqual([miss]);
    player.waitUntilLit();
    expect(player.takeTones()).toEqual([]);
  });

  /** 92.9 s. */
  test('the tone of a UFO falls', () => {
    const player = aimAtUfo();
    player.press('+');
    expect(player.takeTones()).toEqual(['2060-1540 100% 0.4s']);
  });

  /** 77.4 s. That the display is dark first and the tone comes with the score: own choice. */
  test('a cleared round has four tones with the score', () => {
    const player = startRound1();
    for (let i = 0; i < 15; i++) {
      player.hitAt('0', 1);
    }

    player.waitFor('0', 1);
    player.takeTones();
    player.press('+');
    player.wait(0.099);
    expect(player.takeTones()).toEqual([hit]);
    expect(player.display).toBe('        ');

    player.wait(0.001);
    expect(player.takeTones()).toEqual([clearedRound]);
    expect(player.display).toBe('1-000960');

    player.wait(2);
    expect(player.display).toBe('0≡     0');
    expect(player.takeTones()).toEqual([]);
  });

  /** 113.2 s; the last life: video B, 39.7 s. */
  test('each lost life has the same tone', () => {
    const player = startRound1();
    for (let life = 0; life < 3; life++) {
      player.waitUntil(() => ['  000000', '1-000000'].includes(player.display));
      expect(player.takeTones()).toEqual([lostLife]);
      player.wait(2);
    }

    expect(player.game.isGameOver).toBe(true);
    player.wait(60);
    expect(player.takeTones()).toEqual([]);
  });

  /** Own choice: the end after the 30th shot has the tone of the last life, after the dark time. */
  test.each([['5', miss], ['50', hit]])('the end after the 30th shot sounds like a lost life: %s', (invaders, lastShot) => {
    const player = startRound1(invaders);
    for (let i = 0; i < 29; i++) {
      player.press('+');
    }

    expect(player.takeTones()).toEqual(Array(29).fill(miss));
    player.waitUntilLit();
    if (lastShot === hit) {
      player.aim('5');
    }

    player.press('+');
    player.wait(0.099);
    expect(player.takeTones()).toEqual([lastShot]);
    expect(player.game.isGameOver).toBe(false);
    player.wait(0.001);
    expect(player.takeTones()).toEqual([lostLife]);
    expect(player.game.isGameOver).toBe(true);
  });

  /** Own choice: a new game or AC during the dark time after the last shot; the tone of the score does not come later. */
  test.each([['GAME', '1088 100% 0.03s'], ['AC', 'silence']] as const)(
    'the tone of the score does not come after %s',
    (key, expected) => {
      const player = startRound1('5');
      for (let i = 0; i < 30; i++) {
        player.press('+');
      }

      player.takeTones();
      player.press(key);
      player.wait(4);
      expect(player.takeTones()).toEqual([expected]);
    },
  );

  /** 51 to 57 s: 13 changes of the sight without a tone. The other keys do nothing: own choice. */
  test('AIM and the keys without effect are silent', () => {
    const player = startRound1('5');
    for (const key of mg880Keys.filter((key) => key !== '+' && key !== 'AC')) {
      player.press(key);
      player.game.release(key);
    }

    expect(player.takeTones()).toEqual([]);
  });

  /** Own choice: calculating in the position CAL is silent. */
  test('the calculator is silent', () => {
    const player = new Player();
    for (const key of mg880Keys.filter((key) => key !== 'GAME' && key !== 'AC')) {
      player.press(key);
      player.game.release(key);
    }

    player.press('AC', '6', '÷', '0', '=', 'GAME');
    expect(player.display).toBe('E      0.');
    expect(player.takeTones().filter((tone) => tone !== 'silence')).toEqual([]);
  });

  /** Own choice: AC and the switch end each tone at once. */
  test.each(['AC', 'melody', 'off'] as const)('%s ends a tone', (way) => {
    const player = startRound1();
    player.waitUntil(() => player.display === '  000000');
    expect(player.takeTones()).toEqual([lostLife]);
    if (way === 'AC') {
      player.press('AC');
    } else {
      player.game.moveSwitch(way);
    }

    expect(player.takeTones()).toEqual(['silence']);
    player.wait(60);
    expect(player.takeTones()).toEqual([]);
  });
});
