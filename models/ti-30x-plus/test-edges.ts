import type { LabelPart } from './label-part';

export interface Edges {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const steps = 32;

/** The edges of the ink of some parts of a label, or of any path with absolute commands. */
export function findEdges(parts: readonly LabelPart[]): Edges {
  const all = parts.map(({ d, stroke }) => {
    const points = trace(d);
    const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
    const half = stroke / 2;
    return {
      left: Math.min(...xs) - half, right: Math.max(...xs) + half, top: Math.min(...ys) - half, bottom: Math.max(...ys) + half,
    };
  });
  return {
    left: Math.min(...all.map(({ left }) => left)), right: Math.max(...all.map(({ right }) => right)),
    top: Math.min(...all.map(({ top }) => top)), bottom: Math.max(...all.map(({ bottom }) => bottom)),
  };
}

type Place = readonly [x: number, y: number];

const counts: Partial<Record<string, number>> = { M: 2, L: 2, H: 1, V: 1, Q: 4, C: 6, S: 4, A: 7 };

/** Points on the line of a path. */
export function trace(d: string): Place[] {
  const points: Place[] = [];
  let [x, y] = [0, 0];

  /** The second control point of the last C or S. */
  let control: Place = [0, 0];
  for (const [, command, rest] of d.matchAll(/([A-Za-z])([^A-Za-z]*)/g)) {
    const numbers = (rest!.match(/-?[\d.]+/g) ?? []).map(Number);
    const count = counts[command!];
    if (command === 'Z') {
      continue;
    }

    if (count === undefined || numbers.length % count !== 0) {
      throw new Error(`The path has an unknown command ${command}${rest}.`);
    }

    for (let i = 0; i < numbers.length; i += count) {
      const values = numbers.slice(i, i + count);
      const start: Place = [x, y];
      if (command === 'H') {
        x = values[0]!;
      } else if (command === 'V') {
        y = values[0]!;
      } else {
        [x, y] = values.slice(-2) as [number, number];
      }

      const end: Place = [x, y];
      if (command === 'A') {
        points.push(...traceArc(start, end, values[0]!, values[3] === 1));
      } else if (command === 'Q' || command === 'C' || command === 'S') {
        const corners: Place[] = [];
        for (let j = 0; j < count; j += 2) {
          corners.push([values[j]!, values[j + 1]!]);
        }

        const mirrored: Place[] = command === 'S' ? [[2 * start[0] - control[0], 2 * start[1] - control[1]]] : [];
        const all = [start, ...mirrored, ...corners];
        control = all.at(-2)!;
        points.push(...Array.from({ length: steps + 1 }, (_, step) => findOnCurve(all, step / steps)));
      } else {
        points.push(end);
      }
    }
  }

  return points;
}

function findOnCurve(points: Place[], share: number): Place {
  if (points.length === 1) {
    return points[0]!;
  }

  return findOnCurve(
    points.slice(1).map(([x, y], i): Place => [points[i]![0] * (1 - share) + x * share, points[i]![1] * (1 - share) + y * share]),
    share,
  );
}

/** A part of a circle, clockwise on the screen. */
function traceArc([x1, y1]: Place, [x2, y2]: Place, radius: number, isLarge: boolean): Place[] {
  const [dx, dy] = [x2 - x1, y2 - y1];
  const length = Math.hypot(dx, dy);
  const height = Math.sqrt(Math.max(0, radius ** 2 - length ** 2 / 4)) * (isLarge ? -1 : 1);
  const [x, y] = [(x1 + x2) / 2 - (dy / length) * height, (y1 + y2) / 2 + (dx / length) * height];
  const from = Math.atan2(y1 - y, x1 - x);
  const turn = (Math.atan2(y2 - y, x2 - x) - from + 4 * Math.PI) % (2 * Math.PI);
  return Array.from({ length: steps + 1 }, (_, step) =>
    [x + radius * Math.cos(from + (turn * step) / steps), y + radius * Math.sin(from + (turn * step) / steps)] as const);
}

/** True if a point lies inside of a shape without holes. */
export function isInside(corners: readonly Place[], [x, y]: Place): boolean {
  let isIn = false;
  corners.forEach(([x1, y1], i) => {
    const [x2, y2] = corners[(i + 1) % corners.length]!;
    if (y1 > y !== y2 > y && x < x1 + ((y - y1) / (y2 - y1)) * (x2 - x1)) {
      isIn = !isIn;
    }
  });
  return isIn;
}
