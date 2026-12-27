import { arimo } from './arimo.glyphs';
import { type Box, ellipse, type Point, polygon, polyline, roundedRect } from './drawing';
import { tinosItalic } from './tinos-italic.glyphs';

/**
 * A piece of a label (hp48gx-look.md, Labels): letters stretched to their measured box, or a drawn sign. All places are
 * those of the drawing. The functions are those of LabelPart.cs of Calcseum, with its names and numbers.
 */
export interface LabelPart {
  d: string;

  /** The width of the line along the shape; 0 for none. */
  stroke: number;

  /** False if the shape is only a line. */
  isFilled: boolean;

  /** True if the ends of the line are round. */
  hasRoundEnds?: boolean;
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
 * How letters look: the font, the outline that makes them bolder, and what the font does not have.
 * `stroke` is the width of the outline, `spacing` more distance between the letters in relation to the font size, and
 * `slant` how far the letters lean to the right for each unit of their height.
 */
export interface LetterStyle {
  font: Font;
  stroke?: number;
  spacing?: number;
  slant?: number;
}

/** The size of the font in LabelPart.cs; the 1 below is drawn for it. */
const fontSize = 100;

/** The 1 and the free space around it, at the font size. */
const oneWidth = 50;

/** The 1 of Arimo has a foot, that of the original has none. At the font size, with the baseline at y = 0. */
const one: readonly (readonly [number, number])[] = [
  [30, -69], [38, -69], [38, 0], [27.5, 0], [27.5, -49], [14, -49], [14, -55], [25, -59],
];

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

/** The edges of the outline of a path, without the width of its line. */
export const findPathEdges = (d: string): Edges | undefined => findEdges(parsePath(d));

interface Edges {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** The outline of the letters in units of the font, with the baseline at y = 0 and the slant applied. */
interface Outline {
  segments: Segment[];
  edges: Edges;
}

/**
 * The outline of the text, letter by letter, without kerning, as FormattedText of each letter in LabelPart.cs.
 * @param drawsOne False for the 1 of the font.
 */
function createOutline(text: string, { font, spacing = 0, slant = 0 }: LetterStyle, drawsOne = true): Outline {
  const unit = font.unitsPerEm / fontSize;
  const segments: Segment[] = [];
  let x = 0;
  for (const character of text) {
    if (character === '1' && drawsOne) {
      const corners = one.map(([left, top]) => ({ x: x + left * unit, y: top * unit }));
      segments.push(
        { command: 'M', points: [corners[0]!] }, ...corners.slice(1).map((point) => ({ command: 'L' as const, points: [point] })),
        { command: 'Z', points: [] },
      );
      x += (oneWidth + spacing * fontSize) * unit;
      continue;
    }

    const glyph = font.glyphs[character];
    if (!glyph) {
      throw new Error(`The letter ${JSON.stringify(character)} is missing. Add it in extract-glyphs.py.`);
    }

    const offset = x;
    segments.push(...parsePath(glyph.path).map((segment) => ({
      ...segment, points: segment.points.map((point) => ({ x: point.x + offset, y: point.y })),
    }) as Segment));
    x += glyph.width + spacing * font.unitsPerEm;
  }

  // The letters lean to the right: the higher a point, the further.
  const slanted = segments.map((segment) => ({
    ...segment, points: segment.points.map(({ x, y }) => ({ x: x - slant * y, y })),
  }) as Segment);
  const edges = findEdges(slanted);
  if (!edges) {
    throw new Error(`The font has no outline for ${JSON.stringify(text)}.`);
  }

  return { segments: slanted, edges };
}

function stretch(
  { segments, edges }: Outline, { stroke = 0 }: LetterStyle, left: number, right: number, scaleY: number, baseline: number,
): LabelPart {
  const scaleX = (right - left - stroke) / (edges.right - edges.left);
  const moveX = left + stroke / 2 - edges.left * scaleX;
  const d = writePath(segments, ({ x, y }) => ({ x: moveX + x * scaleX, y: baseline + y * scaleY }));
  return { d, stroke, isFilled: true };
}

/**
 * Letters on a baseline.
 * @param height The height of the letter `reference` above the baseline.
 */
export function text(
  letters: string, style: LetterStyle, left: number, right: number, baseline: number, height: number, reference = 'H',
): LabelPart {
  const stroke = style.stroke ?? 0;
  const scaleY = (height - stroke) / -createOutline(reference, style).edges.top;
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
 * A line of text in its font, without stretching, around its centre, smaller if it is wider than the room, as
 * Paint.DrawText of Calcseum. The line has the height of ascender and descender of the font.
 */
export function centeredText(letters: string, font: Font, { x, y }: Point, size: number, room: number): LabelPart {
  const advance = Array.from(letters, (character) => font.glyphs[character]?.width ?? 0).reduce((sum, width) => sum + width, 0);
  const actual = (advance * size) / font.unitsPerEm > room ? (room * font.unitsPerEm) / advance : size;
  const scale = actual / font.unitsPerEm;
  const { segments } = createOutline(letters, { font }, false);
  const baseline = y + ((font.ascender + font.descender) / 2) * scale;
  const left = x - (advance * scale) / 2;
  return shape(writePath(segments, (point) => ({ x: left + point.x * scale, y: baseline + point.y * scale })));
}

/** A filled rectangle. */
export const bar = (left: number, right: number, top: number, bottom: number): LabelPart =>
  shape(roundedRect({ x: left, y: top, width: right - left, height: bottom - top }));

/** A shape of its own, filled or as a line. */
export const shape = (d: string, stroke = 0, isFilled = true, hasRoundEnds = false): LabelPart =>
  ({ d, stroke, isFilled, hasRoundEnds });

/** A line with the given corners. */
export const line = (thickness: number, ...points: Point[]): LabelPart => shape(polyline(...points), thickness, false);

export const dot = (x: number, y: number, diameter: number): LabelPart => shape(ellipse({ x, y }, diameter / 2, diameter / 2));

export const corners = (...points: Point[]): LabelPart => shape(polygon(...points));

/**
 * A horizontal arrow from its end to its tip.
 * @param back Where the head begins.
 */
export const arrow = (end: number, back: number, tip: number, middle: number, height: number, shaft: number): LabelPart =>
  corners(
    { x: end, y: middle - shaft / 2 }, { x: back, y: middle - shaft / 2 }, { x: back, y: middle - height / 2 },
    { x: tip, y: middle }, { x: back, y: middle + height / 2 }, { x: back, y: middle + shaft / 2 },
    { x: end, y: middle + shaft / 2 },
  );

/**
 * The sign √ with its bar to the right, which has a small hook at its end.
 * @param hook How far the hook hangs down from the top.
 */
export function root(box: Box, foot: number, thickness: number, hook: number): LabelPart {
  const [bar, right, bottom] = [box.y + thickness / 2, box.x + box.width - thickness / 2, box.y + box.height];
  return line(
    thickness,
    { x: box.x, y: box.y + box.height * 0.62 }, { x: box.x + foot * 0.35, y: box.y + box.height * 0.55 },
    { x: box.x + foot * 0.58, y: bottom - thickness * 1.2 }, { x: box.x + foot, y: bar }, { x: right, y: bar },
    { x: right, y: box.y + hook },
  );
}
