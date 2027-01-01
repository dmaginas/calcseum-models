import { type ArrowKey, isArrow, pad } from './arrow-pad';
import { type Box, center, type Point } from './drawing';
import type { Ti30xKey } from './key';
import { type KeyPlace, keyPlaces } from './key-places';

/**
 * Where a finger presses a key, because the keys are small on a phone. Each area reaches to the middle of the gap to its
 * neighbours, and as far outward at the edge of the keyboard. The areas touch each other, but do not overlap.
 */
export interface TouchArea {
  key: Ti30xKey;
  corners: Point[];
}

interface Edges {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const edgesOf = ({ x, y, width, height }: Box): Edges => ({ left: x, top: y, right: x + width, bottom: y + height });

const keys = keyPlaces.filter(({ key }) => !isArrow(key));

/** The keys of each column from top to bottom. White keys are higher than the others, so the columns differ. */
const columns: KeyPlace[][] = [...new Set(keys.map(({ area }) => area.x))]
  .sort((one, other) => one - other)
  .map((x) => keys.filter(({ area }) => area.x === x).sort((one, other) => one.area.y - other.area.y));

const padEdges = edgesOf(pad);

/** The columns above which the pad lies, and the last one to its left. */
const firstColumnOfPad = 3;
const columnBesidePad = 2;

/** The limits between the columns, with the outer ones; they hold below the pad. */
const columnLimits = findLimits(columns.map((column) => edgesOf(column[0]!.area)).map(({ left, right }) => [left, right]));

const padArea = findPadArea();

/** The limits between parts that follow each other, and as far outward before the first and behind the last one. */
function findLimits(parts: (readonly [start: number, end: number])[]): number[] {
  const inner = parts.slice(1).map(([start], i) => (parts[i]![1] + start) / 2);
  const [first, last] = [parts[0]!, parts.at(-1)!];
  return [first[0] - (inner[0]! - first[1]), ...inner, last[1] + (last[0] - inner.at(-1)!)];
}

/** The pad has neighbours only to the left and below. */
function findPadArea(): Edges {
  const besideRight = edgesOf(columns[columnBesidePad]![0]!.area).right;
  const belowTop = columns[firstColumnOfPad]![0]!.area.y;
  const [halfX, halfY] = [(padEdges.left - besideRight) / 2, (belowTop - padEdges.bottom) / 2];
  return {
    left: padEdges.left - halfX, top: padEdges.top - halfY, right: padEdges.right + halfX, bottom: padEdges.bottom + halfY,
  };
}

const rectangle = ({ left, top, right, bottom }: Edges): Point[] =>
  [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }];

function findColumnAreas(column: KeyPlace[], index: number): TouchArea[] {
  const parts = column.map(({ area }) => edgesOf(area)).map(({ top, bottom }) => [top, bottom] as const);
  const limits = findLimits(parts);
  const [left, right] = [columnLimits[index]!, columnLimits[index + 1]!];
  return column.map(({ key, area }, row) => {
    const edges = { left, right, top: limits[row]!, bottom: limits[row + 1]! };
    if (index === columnBesidePad && area.y < padEdges.bottom) {
      return { key, corners: rectangle({ ...edges, right: padArea.left }) };
    }

    if (index < firstColumnOfPad || row > 0) {
      return { key, corners: rectangle(edges) };
    }

    const below = { ...edges, top: padArea.bottom };
    return { key, corners: index === firstColumnOfPad ? cutCorner(below) : rectangle(below) };
  });
}

/** The key beside the pad reaches a little over the left edge of the key table, and lower than the pad. */
function cutCorner(edges: Edges): Point[] {
  const beside = columns[columnBesidePad]!.filter(({ area }) => area.y < padEdges.bottom).at(-1)!;
  const next = columns[columnBesidePad]!.find(({ area }) => area.y > padEdges.bottom)!;
  const limit = (edgesOf(beside.area).bottom + next.area.y) / 2;
  const [first, ...others] = rectangle(edges);
  return [
    { x: padArea.left, y: first!.y }, ...others, { x: edges.left, y: limit }, { x: padArea.left, y: limit },
  ];
}

/** The area of the pad, divided by the diagonals of the pad, which go on outward. */
function findArrowAreas(): TouchArea[] {
  const middle = center(pad);
  const { left, top, right, bottom } = padArea;

  // The diagonals leave the area at its left and right side.
  const rise = ((right - middle.x) * pad.height) / pad.width;
  const [upperLeft, upperRight] = [{ x: left, y: middle.y - rise }, { x: right, y: middle.y - rise }];
  const [lowerLeft, lowerRight] = [{ x: left, y: middle.y + rise }, { x: right, y: middle.y + rise }];
  const areas: Record<ArrowKey, Point[]> = {
    Left: [middle, lowerLeft, upperLeft],
    Right: [middle, upperRight, lowerRight],
    Up: [middle, upperLeft, { x: left, y: top }, { x: right, y: top }, upperRight],
    Down: [middle, lowerRight, { x: right, y: bottom }, { x: left, y: bottom }, lowerLeft],
  };
  return (Object.keys(areas) as ArrowKey[]).map((key) => ({ key, corners: areas[key] }));
}

export const touchAreas: readonly TouchArea[] = [...findArrowAreas(), ...columns.flatMap(findColumnAreas)];
