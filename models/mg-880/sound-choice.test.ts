import { describe, expect, test } from 'vitest';
import { readSoundChoice, soundChoiceName, storeSoundChoice } from './sound-choice';

/** REQ-21 of epic-web-version. */
describe('the choice for the sound', () => {
  function createStorage(stored?: string) {
    const values = new Map(stored === undefined ? [] : [[soundChoiceName, stored]]);
    return {
      getItem: (name: string) => values.get(name) ?? null,
      setItem: (name: string, value: string) => void values.set(name, value),
      values,
    };
  }

  const refuse = () => {
    throw new DOMException('refused', 'SecurityError');
  };

  test('is there again after a reload, under the name of the guide', () => {
    const storage = createStorage();
    storeSoundChoice(false, () => storage);
    expect([...storage.values]).toEqual([['calcseum-models.sound', 'off']]);
    expect(readSoundChoice(() => storage)).toBe(false);
    storeSoundChoice(true, () => storage);
    expect([...storage.values]).toEqual([['calcseum-models.sound', 'on']]);
    expect(readSoundChoice(() => storage)).toBe(true);
  });

  test.each([undefined, '', 'abc', 'OFF', 'false', '0'])('is on if %j is stored', (stored) =>
    expect(readSoundChoice(() => createStorage(stored))).toBe(true));

  test('is on if the browser refuses the storage or the reading', () => {
    expect(readSoundChoice(refuse)).toBe(true);
    expect(readSoundChoice(() => ({ ...createStorage('off'), getItem: refuse }))).toBe(true);
  });

  test('causes no error if the browser refuses to store it', () => {
    expect(() => storeSoundChoice(false, refuse)).not.toThrow();
    expect(() => storeSoundChoice(false, () => ({ ...createStorage(), setItem: refuse }))).not.toThrow();
  });
});
