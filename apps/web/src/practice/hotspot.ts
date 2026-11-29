// A hot spot question: a picture, and the places on it the learner must mark. Every position is a
// fraction of the picture's width and height, from 0 to 1, so it holds at any size and zoom. The
// server grades the marks; the screens use the same rule only to draw the result: a mark counts
// when its exact point is inside an area or on its line, with no tolerance added.

/** A point on the picture: [across, down], each from 0 to 1. */
export type HotspotPoint = readonly [number, number];

export type HotspotArea =
  /** An oval or a circle: its center and its two radii. */
  | { shape: "ellipse"; x: number; y: number; rx: number; ry: number }
  /** A box: its top left corner, its width and its height. */
  | { shape: "rect"; x: number; y: number; w: number; h: number }
  /** A free outline: its corners in order. */
  | { shape: "polygon"; points: HotspotPoint[] };

export interface HotspotSpot {
  label: string;
  areas: HotspotArea[];
  why?: string;
}

export interface HotspotPicture {
  /** A data URL that is safe to put in an img src. */
  url: string;
  alt: string;
  credit: string | null;
}

export interface HotspotBody {
  picture: HotspotPicture;
  spots: HotspotSpot[];
}

/** A slot for each place: the mark put down for it, or null while it is still to place. */
export type HotspotMarks = readonly (HotspotPoint | null)[];

/** The picture and places a question body carries, or null when it cannot be drawn. */
export function readHotspotBody(body: Record<string, unknown>): HotspotBody | null {
  const picture = readPicture(body.picture);
  if (!picture || !Array.isArray(body.spots) || body.spots.length === 0) return null;
  const spots: HotspotSpot[] = [];
  for (const item of body.spots) {
    const spot = readSpot(item);
    if (!spot) return null;
    spots.push(spot);
  }
  return { picture, spots };
}

function readPicture(value: unknown): HotspotPicture | null {
  if (!isRecord(value) || typeof value.alt !== "string") return null;
  const credit = typeof value.credit === "string" && value.credit.trim() !== "" ? value.credit.trim() : null;
  const url = pictureUrl(value);
  return url === null ? null : { url, alt: value.alt.trim(), credit };
}

/**
 * The picture as an img src. A data URL of an image is used as it is; SVG markup becomes a data URL.
 * Drawn through an img tag, an SVG runs no script and loads nothing from outside.
 */
export function pictureUrl(value: Record<string, unknown>): string | null {
  if (typeof value.src === "string" && /^data:image\/(png|jpeg|webp|svg\+xml)[;,]/i.test(value.src.trim())) return value.src.trim();
  if (typeof value.svg === "string" && value.svg.toLowerCase().includes("<svg")) {
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(value.svg.trim())}`;
  }
  return null;
}

function readSpot(value: unknown): HotspotSpot | null {
  if (!isRecord(value) || typeof value.label !== "string" || !Array.isArray(value.areas) || value.areas.length === 0) return null;
  const areas: HotspotArea[] = [];
  for (const item of value.areas) {
    const area = readArea(item);
    if (!area) return null;
    areas.push(area);
  }
  const spot: HotspotSpot = { label: value.label, areas };
  if (typeof value.why === "string") spot.why = value.why;
  return spot;
}

/** An area as a file or a question body writes it, or null when it cannot be drawn. */
export function readArea(value: unknown): HotspotArea | null {
  if (!isRecord(value)) return null;
  switch (value.shape) {
    case "ellipse":
      return num(value.x) && num(value.y) && num(value.rx) && num(value.ry) ? { shape: "ellipse", x: value.x, y: value.y, rx: value.rx, ry: value.ry } : null;
    case "rect":
      return num(value.x) && num(value.y) && num(value.w) && num(value.h) ? { shape: "rect", x: value.x, y: value.y, w: value.w, h: value.h } : null;
    case "polygon": {
      if (!Array.isArray(value.points) || value.points.length < 3) return null;
      const points: HotspotPoint[] = [];
      for (const point of value.points) {
        const read = readPoint(point);
        if (!read) return null;
        points.push(read);
      }
      return { shape: "polygon", points };
    }
    default:
      return null;
  }
}

/**
 * A mark as an answer carries it: any two finite numbers. The server takes a mark off the picture
 * as a miss, so one is kept to be named as a miss, and the picture leaves it out.
 */
export function readMark(value: unknown): HotspotPoint | null {
  if (!Array.isArray(value) || value.length !== 2) return null;
  const [x, y] = value as unknown[];
  return num(x) && num(y) ? [x, y] : null;
}

/** Whether a mark lies on the picture, its edges included. */
export function onPicture([x, y]: HotspotPoint): boolean {
  return x >= 0 && x <= 1 && y >= 0 && y <= 1;
}

/** A corner of an outline: two numbers from 0 to 1. */
export function readPoint(value: unknown): HotspotPoint | null {
  if (!Array.isArray(value) || value.length !== 2) return null;
  const [x, y] = value as unknown[];
  if (!num(x) || !num(y) || x < 0 || x > 1 || y < 0 || y > 1) return null;
  return [x, y];
}

/** Whether the exact point is inside the area or on its line. */
export function inArea(area: HotspotArea, [px, py]: HotspotPoint): boolean {
  switch (area.shape) {
    case "ellipse": {
      if (area.rx <= 0 || area.ry <= 0) return false;
      const dx = (px - area.x) / area.rx;
      const dy = (py - area.y) / area.ry;
      return dx * dx + dy * dy <= 1;
    }
    case "rect":
      return area.x <= px && px <= area.x + area.w && area.y <= py && py <= area.y + area.h;
    case "polygon":
      return inPolygon(area.points, px, py);
  }
}

// The steps below are the server's (packages/questions/src/area.ts in the server), written out in
// the same order with the same comparisons, so a mark the server counts is the one drawn as found.

/**
 * Whether the point (x, y) is inside the outline or on one of its sides. Off the sides, a line from
 * the point to the right crosses the outline an odd number of times when the point is inside.
 */
function inPolygon(points: readonly HotspotPoint[], x: number, y: number): boolean {
  const point: HotspotPoint = [x, y];
  const count = points.length;
  for (let index = 0; index < count; index += 1) {
    const a = points[index] ?? point;
    const b = points[(index + 1) % count] ?? point;
    if (orient(a, b, point) === 0 && onSegment(a, b, point)) return true;
  }
  let inside = false;
  for (let index = 0, previous = count - 1; index < count; previous = index, index += 1) {
    const [xi, yi] = points[index] ?? point;
    const [xj, yj] = points[previous] ?? point;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Which side of the line a-b the point p is on: above 0 on one side, below on the other, 0 on it. */
function orient(a: HotspotPoint, b: HotspotPoint, p: HotspotPoint): number {
  return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
}

/** For a point p on the line a-b, whether it is between a and b, ends included. */
function onSegment(a: HotspotPoint, b: HotspotPoint, p: HotspotPoint): boolean {
  return Math.min(a[0], b[0]) <= p[0] && p[0] <= Math.max(a[0], b[0]) && Math.min(a[1], b[1]) <= p[1] && p[1] <= Math.max(a[1], b[1]);
}

/** The place a mark landed on, as an index into the spots, or null when it is on none. */
export function spotAt(spots: readonly HotspotSpot[], point: HotspotPoint): number | null {
  const index = spots.findIndex((spot) => spot.areas.some((area) => inArea(area, point)));
  return index === -1 ? null : index;
}

/** For each place, the number of the first mark on it (from 1), or null when no mark found it. */
export function foundBy(spots: readonly HotspotSpot[], marks: HotspotMarks): (number | null)[] {
  return spots.map((spot) => {
    const at = marks.findIndex((mark) => mark !== null && spot.areas.some((area) => inArea(area, mark)));
    return at === -1 ? null : at + 1;
  });
}

/**
 * The marks after a tap at `point`. A tap on a placed mark picks it up again. Otherwise the
 * tap fills the first empty slot; with one place, it moves the one mark. With every slot full
 * and several places, a tap elsewhere changes nothing.
 */
export function tapMarks(marks: HotspotMarks, point: HotspotPoint, hit: number | null): HotspotMarks | null {
  const next: (HotspotPoint | null)[] = [...marks];
  if (next.length === 1) {
    next[0] = point;
    return next;
  }
  if (hit !== null && next[hit]) {
    next[hit] = null;
    return next;
  }
  const empty = next.findIndex((mark) => mark === null);
  if (empty === -1) return null;
  next[empty] = point;
  return next;
}

/** Keeps a point on the picture, at whole hundredths of a percent. */
export function clampPoint(x: number, y: number): HotspotPoint {
  const keep = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 10_000) / 10_000;
  return [keep(x), keep(y)];
}

/** The mark the keyboard pointer is on: within half a step of 1% each way. */
export function markAtPoint(marks: HotspotMarks, point: HotspotPoint): number | null {
  const index = marks.findIndex((mark) => mark !== null && Math.abs(mark[0] - point[0]) < 0.005 && Math.abs(mark[1] - point[1]) < 0.005);
  return index === -1 ? null : index;
}

/**
 * Where the keyboard pointer starts. With one place it is on the mark, which Enter moves. With
 * several it is the middle of the picture, or a step right of it until no mark is under it, so
 * Enter places the next mark and never picks one up unasked.
 */
export function startPointer(marks: HotspotMarks): HotspotPoint {
  const placed = marks[0];
  if (marks.length === 1 && placed) return placed;
  let point = clampPoint(0.5, 0.5);
  for (let step = 1; markAtPoint(marks, point) !== null; step += 1) point = clampPoint(0.5 + step * 0.01, 0.5);
  return point;
}

/** A position as a screen reader says it: "64% across, 59% down". */
export function positionText([x, y]: HotspotPoint): string {
  return `${String(Math.round(x * 100))}% across, ${String(Math.round(y * 100))}% down`;
}

/** The line under the picture while the learner answers. */
export function marksLine(marks: HotspotMarks): string {
  const placed = marks.filter((mark) => mark !== null).length;
  if (marks.length === 1) return placed === 1 ? "Mark placed. Tap to move it." : "Tap the picture to place your mark.";
  if (placed === 0) return `Tap the picture to place ${String(marks.length)} marks.`;
  if (placed < marks.length) return `${String(placed)} of ${String(marks.length)} marks placed`;
  return `${String(placed)} of ${String(marks.length)} marks placed. Tap a mark to pick it up.`;
}

function num(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** What a mark shows: being placed, or once checked, on a right place or on none. */
export type MarkState = "placed" | "right" | "wrong";

/** For each mark, whether it found a right place: a later mark on a place already found earns nothing. */
export function markStates(spots: readonly HotspotSpot[], marks: HotspotMarks): MarkState[] {
  const finders = foundBy(spots, marks);
  return marks.map((_, index) => (finders.includes(index + 1) ? "right" : "wrong"));
}

/** For each mark that found no place but is on one, the number of the mark that found it first; otherwise null. */
export function sameAs(spots: readonly HotspotSpot[], marks: HotspotMarks): (number | null)[] {
  const finders = foundBy(spots, marks);
  return marks.map((mark, index) => {
    if (mark === null || finders.includes(index + 1)) return null;
    const spot = spotAt(spots, mark);
    return spot === null ? null : (finders[spot] ?? null);
  });
}
