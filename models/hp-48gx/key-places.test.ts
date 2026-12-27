import { describe, expect, it } from 'vitest';
import type { Box } from './drawing';
import { hp48gxKeys } from './key';
import { keyPlaces } from './key-places';

const right = ({ x, width }: Box) => x + width;
const bottom = ({ y, height }: Box) => y + height;
const overlaps = (first: Box, second: Box) =>
  first.x < right(second) - 1e-9 && second.x < right(first) - 1e-9
  && first.y < bottom(second) - 1e-9 && second.y < bottom(first) - 1e-9;

const find = (key: string) => keyPlaces.find((place) => place.key === key)!;

/** hp48gx-look.md, Keys; the touch area as on the HP-35. */
describe('key places', () => {
  it('has the 49 keys in the order of the table', () => {
    expect(keyPlaces.map(({ key }) => key)).toEqual(hp48gxKeys);
  });

  it('puts the cap into the opening with its gaps', () => {
    for (const { key, area, cap } of keyPlaces) {
      expect([cap.x - area.x, cap.y - area.y, right(area) - right(cap), bottom(area) - bottom(cap)], key).toEqual([7, 10, 3, 3]);
    }
  });

  it('gives each key a touch area around its opening, without overlap', () => {
    for (const { key, area, touchArea } of keyPlaces) {
      expect(touchArea.x, key).toBeLessThan(area.x);
      expect(touchArea.y, key).toBeLessThan(area.y);
      expect(right(touchArea), key).toBeGreaterThan(right(area));
      expect(bottom(touchArea), key).toBeGreaterThan(bottom(area));
    }

    for (const [i, first] of keyPlaces.entries()) {
      for (const second of keyPlaces.slice(i + 1)) {
        expect(overlaps(first.touchArea, second.touchArea), `${first.key} and ${second.key}`).toBe(false);
      }
    }
  });

  it('lets neighbours meet in the middle of their gap', () => {
    expect(right(find('A').touchArea)).toBe(find('B').touchArea.x);
    expect(right(find('A').touchArea)).toBe(158 + 31 / 2);
    expect(bottom(find('A').touchArea)).toBe(find('Mth').touchArea.y);
    expect(bottom(find('A').touchArea)).toBe(748 + (806.5 - 748) / 2);
    expect(bottom(find('Enter').touchArea)).toBe(find('Alpha').touchArea.y);
    expect(right(find('Enter').touchArea)).toBe(find('ChangeSign').touchArea.x);
  });

  it('gives as much at the outer edges as inside', () => {
    expect(find('A').area.y - find('A').touchArea.y).toBe((806.5 - 748) / 2);
    expect(find('A').area.x - find('A').touchArea.x).toBe(31 / 2);
    expect(bottom(find('On').touchArea) - bottom(find('On').area)).toBe((1612 - 1563.5) / 2);
    expect(right(find('Add').touchArea) - right(find('Add').area)).toBe(31 / 2);
  });
});
