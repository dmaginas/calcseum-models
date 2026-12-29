import { arimo } from './arimo.glyphs';
import { type Box, circle, type Point, polygon, polyline, rectangle } from './drawing';
import { tinosItalic } from './tinos-italic.glyphs';

/**
 * A piece of a label (cfx400-look.md, Front labels and Keys): letters stretched to their measured box, or a drawn sign. All
 * places are those of cfx400-look.md. The functions are those of LabelPart.cs of Calcseum, with its names and numbers.
 */
export interface LabelPart {
  d: string;

  /** The width of the line along the shape; 0 for none. */
  stroke: number;

  /** False if the shape is only a line. */
  isFilled: boolean;
}

/** Parts of the same colour. */
export interface Label {
  color: string;
  parts: LabelPart[];
}

interface Glyph {
  width: number;

  /** The edges of the outline: left, top, right, bottom, with y going down from the baseline. */
  box?: readonly number[];
  path: string;
}

export interface Font {
  unitsPerEm: number;
  ascender: number;
  descender: number;
  glyphs: Partial<Record<string, Glyph>>;
}

export const sans: Font = arimo;
export const serif: Font = tinosItalic;

/**
 * How letters look: the font, the outline that makes them bolder, and how wide they are set. `stroke` is the width of the
 * outline, `spacing` more distance between the letters in relation to the font size, and `wide` how much wider the letters
 * are than those of the font.
 */
export interface LetterStyle {
  font: Font;
  stroke?: number;
  spacing?: number;
  wide?: number;
}

/**
 * A piece of a formula: smaller letters stand higher, as an exponent. `size` is the height of its letters, and `rise` how
 * far its baseline stands above that of the label, both in relation to the height of the label.
 */
export interface Run {
  text: string;
  style: LetterStyle;
  size?: number;
  rise?: number;
}

/** A path with only absolute commands M, L, Q, C, and Z, and its points. */
type Segment = { command: 'M' | 'L' | 'Q' | 'C'; points: Point[] } | { command: 'Z'; points: [] };

/** Reads a path of extract-glyphs.py: absolute commands M, L, H, V, Q, C, and Z. */
export function parsePath(path: string): Segment[] {
  const tokens = path.match(/[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? [];
  const segments: Segment[] = [];
  let index = 0;
  let command = '';
  let current: Point = { x: 0, y: 0 };
  let start = current;
  const next = () => Number(tokens[index++]);
  const point = (): Point => ({ x: next(), y: next() });
  while (index < tokens.length) {
    if (/[A-Za-z]/.test(tokens[index]!)) {
      command = tokens[index++]!;
      if (command !== command.toUpperCase()) {
        throw new Error(`The path has a relative command ${command}.`);
      }

      if (command === 'Z') {
        segments.push({ command: 'Z', points: [] });
        current = start;
        continue;
      }
    }

    let segment: Segment;
    switch (command) {
      case 'M': segment = { command: 'M', points: [point()] }; start = segment.points[0]!; command = 'L'; break;
      case 'L': segment = { command: 'L', points: [point()] }; break;
      case 'H': segment = { command: 'L', points: [{ x: next(), y: current.y }] }; break;
      case 'V': segment = { command: 'L', points: [{ x: current.x, y: next() }] }; break;
      case 'Q': segment = { command: 'Q', points: [point(), point()] }; break;
      case 'C': segment = { command: 'C', points: [point(), point(), point()] }; break;
      default: throw new Error(`The path has an unknown command ${command}.`);
    }

    segments.push(segment);
    current = segment.points.at(-1)!;
  }

  return segments;
}

const format = (number: number) => String(Math.round(number * 1000) / 1000);

function writePath(segments: readonly Segment[], move: (point: Point) => Point): string {
  return segments
    .map(({ command, points }) => [command, ...points.map((point) => {
      const { x, y } = move(point);
      return `${format(x)} ${format(y)}`;
    })].join(' '))
    .join(' ');
}

/** The edges of the line through the segments, with some points of each curve between its ends. */
function findEdges(segments: readonly Segment[]): Edges | undefined {
  let edges: Edges | undefined;
  const add = ({ x, y }: Point) => {
    edges = {
      left: Math.min(edges?.left ?? Infinity, x), top: Math.min(edges?.top ?? Infinity, y),
      right: Math.max(edges?.right ?? -Infinity, x), bottom: Math.max(edges?.bottom ?? -Infinity, y),
    };
  };
  let current: Point = { x: 0, y: 0 };
  let start = current;
  for (const { command, points } of segments) {
    if (command === 'Z') {
      current = start;
      continue;
    }

    if (command === 'Q' || command === 'C') {
      const all = [current, ...points];
      for (let step = 1; step < 32; step++) {
        add(evaluate(all, step / 32));
      }
    }

    add(points.at(-1)!);
    current = points.at(-1)!;
    if (command === 'M') {
      start = current;
    }
  }

  return edges;
}

/** A point of a Bézier curve, by the rule of de Casteljau. */
function evaluate(points: readonly Point[], t: number): Point {
  let level = points;
  while (level.length > 1) {
    level = level.slice(1).map((point, i) => ({
      x: level[i]!.x + (point.x - level[i]!.x) * t, y: level[i]!.y + (point.y - level[i]!.y) * t,
    }));
  }

  return level[0]!;
}

/** The edges of the outline of a path without arcs, without the width of its line. */
export const findPathEdges = (d: string): Edges | undefined => findEdges(parsePath(d));

interface Edges {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** The outline of the letters in units of the font, with the baseline at y = 0. */
interface Outline {
  segments: Segment[];
  edges: Edges;

  /** The distance to the next letter after it. */
  advance: number;
}

/** The outline of the text, letter by letter, without kerning, as FormattedText of each letter in LabelPart.cs. */
function createOutline(text: string, { font, spacing = 0 }: LetterStyle): Outline {
  const space = spacing * font.unitsPerEm;
  const segments: Segment[] = [];
  let x = 0;
  for (const character of text) {
    const glyph = font.glyphs[character];
    if (!glyph) {
      throw new Error(`The letter ${JSON.stringify(character)} is missing. Add it in extract-glyphs.py.`);
    }

    const offset = x;
    segments.push(...parsePath(glyph.path).map((segment) => ({
      ...segment, points: segment.points.map((point) => ({ x: point.x + offset, y: point.y })),
    }) as Segment));
    x += glyph.width + space;
  }

  const edges = findEdges(segments);
  if (!edges) {
    throw new Error(`The font has no outline for ${JSON.stringify(text)}.`);
  }

  return { segments, edges, advance: x - space };
}

/** The height of H in the outline. */
const capitalHeight = (style: LetterStyle): number => -createOutline('H', style).edges.top;

function stretch(
  { segments, edges }: Outline, { stroke = 0 }: LetterStyle, left: number, right: number, scaleY: number, baseline: number,
): LabelPart {
  const scaleX = (right - left - stroke) / (edges.right - edges.left);
  const moveX = left + stroke / 2 - edges.left * scaleX;
  const d = writePath(segments, ({ x, y }) => ({ x: moveX + x * scaleX, y: baseline + y * scaleY }));
  return { d, stroke, isFilled: true };
}

/**
 * Letters on a baseline, stretched from left to right.
 * @param height The height of the letter H above the baseline.
 */
export function text(
  letters: string, style: LetterStyle, left: number, right: number, baseline: number, height: number,
): LabelPart {
  const stroke = style.stroke ?? 0;
  const scaleY = (height - stroke) / capitalHeight(style);
  return stretch(createOutline(letters, style), style, left, right, scaleY, baseline - stroke / 2);
}

/** Letters that fill the box. */
export function textIn(letters: string, style: LetterStyle, { x, y, width, height }: Box): LabelPart {
  const stroke = style.stroke ?? 0;
  const outline = createOutline(letters, style);
  const scaleY = (height - stroke) / (outline.edges.bottom - outline.edges.top);
  const baseline = y + stroke / 2 - outline.edges.top * scaleY;
  return stretch(outline, style, x, x + width, scaleY, baseline);
}

/**
 * The pieces side by side in their own width, around a centre, narrower if they need more room than given.
 * @param height The height of the letter H above the baseline.
 */
export function write(centerX: number, baseline: number, height: number, room: number, ...runs: Run[]): LabelPart[] {
  const pieces = runs.map(({ text, style, size = 1, rise = 0 }) => {
    const { segments, advance } = createOutline(text, style);
    const scale = (height * size) / capitalHeight(style);
    const { stroke = 0, wide = 1 } = style;
    return { segments, stroke, wide, scale, width: advance * scale * wide, y: baseline - rise * height - stroke / 2 };
  });
  const total = pieces.reduce((sum, { width }) => sum + width, 0);
  const squeeze = Math.min(1, room / total);
  let left = centerX - (total * squeeze) / 2;
  return pieces.map(({ segments, stroke, wide, scale, width, y }) => {
    const x = left;
    const scaleX = scale * wide * squeeze;
    left += width * squeeze;
    return shape(writePath(segments, (point) => ({ x: x + point.x * scaleX, y: y + point.y * scale })), stroke);
  });
}

/** The same letters turned by 90° around the point 0, 0: clockwise they read downward, else upward. */
export function turn(part: LabelPart, isClockwise: boolean): LabelPart {
  return { ...part, d: writePath(parsePath(part.d), ({ x, y }) => (isClockwise ? { x: -y, y: x } : { x: y, y: -x })) };
}

/** A shape of its own, filled or as a line. */
export const shape = (d: string, stroke = 0, isFilled = true): LabelPart => ({ d, stroke, isFilled });

/** A filled rectangle. */
export const bar = (left: number, right: number, top: number, bottom: number): LabelPart =>
  shape(rectangle({ x: left, y: top, width: right - left, height: bottom - top }));

/** A line with the given corners. */
export const line = (thickness: number, ...points: Point[]): LabelPart => shape(polyline(...points), thickness, false);

export const dot = (x: number, y: number, diameter: number): LabelPart => shape(circle({ x, y }, diameter / 2));

/**
 * A horizontal arrow from its end to its tip.
 * @param back Where the head begins.
 */
export const arrow = (end: number, back: number, tip: number, middle: number, height: number, shaft: number): LabelPart =>
  shape(polygon(
    { x: end, y: middle - shaft / 2 }, { x: back, y: middle - shaft / 2 }, { x: back, y: middle - height / 2 },
    { x: tip, y: middle }, { x: back, y: middle + height / 2 }, { x: back, y: middle + shaft / 2 },
    { x: end, y: middle + shaft / 2 },
  ));

/** The sign √ with its bar to the right. */
export function root({ x, y, width, height }: Box, foot: number, thickness: number): LabelPart {
  const top = y + thickness / 2;
  return line(
    thickness,
    { x, y: y + height * 0.6 }, { x: x + foot * 0.35, y: y + height * 0.5 },
    { x: x + foot * 0.6, y: y + height - thickness / 2 }, { x: x + foot, y: top }, { x: x + width, y: top },
  );
}
