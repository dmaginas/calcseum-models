import type { Box } from './drawing';
import { findPathEdges, type LabelPart } from './label-part';

/** For the tests: the box around parts of the drawing, with the width of their lines. */
export function findBox(parts: readonly LabelPart[]): Box {
  const edges = parts.map(({ d, stroke }) => {
    const { left, top, right, bottom } = findPathEdges(d)!;
    return { left: left - stroke / 2, top: top - stroke / 2, right: right + stroke / 2, bottom: bottom + stroke / 2 };
  });
  const [x, y] = [Math.min(...edges.map(({ left }) => left)), Math.min(...edges.map(({ top }) => top))];
  return {
    x, y, width: Math.max(...edges.map(({ right }) => right)) - x, height: Math.max(...edges.map(({ bottom }) => bottom)) - y,
  };
}

/** Whether each edge of the box is near that of the expected one. */
export const isNear = (actual: Box, expected: Box, tolerance: number): boolean =>
  Math.abs(actual.x - expected.x) <= tolerance && Math.abs(actual.y - expected.y) <= tolerance &&
  Math.abs(actual.x + actual.width - expected.x - expected.width) <= tolerance &&
  Math.abs(actual.y + actual.height - expected.y - expected.height) <= tolerance;
