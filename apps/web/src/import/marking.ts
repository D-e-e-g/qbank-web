// The marking tool on Import (MarkPicture.tsx): a picture, the places on it that are right, each
// drawn as one or more ovals, boxes or free outlines, and the question file they make. Every
// position is a fraction of the picture's width and height, from 0 to 1, as the file stores it.
// The tool keeps every area inside the picture; the import check judges the rest.

import type { HotspotArea, HotspotPoint } from "../practice/hotspot";

export type Tool = HotspotArea["shape"];

/** A question can ask for one to six places. */
export const MAX_PLACES = 6;
/** A free outline has at most this many corners. */
export const MAX_CORNERS = 40;
/**
 * The narrowest and shortest an oval or a box is drawn: a hair over the 3% of the picture under
 * which the import check refuses an area as too small to tap, so rounding never takes it below.
 */
export const MIN_SIZE = 0.031;

export interface Place {
  label: string;
  why: string;
  areas: HotspotArea[];
}

/** The picture as the file carries it: SVG markup, or a data URL of a PNG, JPEG or WebP. */
export type PictureSource = { svg: string } | { src: string };

export interface MarkDraft {
  topic: string;
  ask: string;
  rationale: string;
  alt: string;
  credit: string;
  picture: PictureSource | null;
  places: Place[];
}

export function emptyPlace(): Place {
  return { label: "", why: "", areas: [] };
}

/** The area a drag from `a` to `b` draws with the oval or the box, at least MIN_SIZE each way. */
export function areaFromDrag(tool: "ellipse" | "rect", a: HotspotPoint, b: HotspotPoint): HotspotArea {
  const [x1, y1] = clampInside(a);
  const [x2, y2] = clampInside(b);
  return areaOf(tool, reach(x1, x2, x2 >= x1 ? 1 : -1), reach(y1, y2, y2 >= y1 ? 1 : -1));
}

/** An oval or a box filling the box from `across[0]` to `across[1]` and `down[0]` to `down[1]`. */
function areaOf(tool: "ellipse" | "rect", [left, right]: [number, number], [top, bottom]: [number, number]): HotspotArea {
  if (tool === "rect") return roundArea({ shape: "rect", x: left, y: top, w: right - left, h: bottom - top });
  return roundArea({ shape: "ellipse", x: (left + right) / 2, y: (top + bottom) / 2, rx: (right - left) / 2, ry: (bottom - top) / 2 });
}

/**
 * The span from a `fixed` edge toward `moving`, in the direction `toward` (never past `fixed`), at
 * least MIN_SIZE long, as [start, end]. At the picture's edge the fixed side gives way instead.
 */
function reach(fixed: number, moving: number, toward: 1 | -1): [number, number] {
  const length = Math.max(MIN_SIZE, toward * (moving - fixed));
  if (toward === 1) {
    const end = Math.min(1, fixed + length);
    return [end - length, end];
  }
  const start = Math.max(0, fixed - length);
  return [start, start + length];
}

/** The area moved by (dx, dy), stopped at the picture's edges so it stays whole. */
export function moveArea(area: HotspotArea, dx: number, dy: number): HotspotArea {
  const box = areaBox(area);
  const sx = Math.min(1 - (box.x + box.w), Math.max(-box.x, dx));
  const sy = Math.min(1 - (box.y + box.h), Math.max(-box.y, dy));
  switch (area.shape) {
    case "ellipse":
      return roundArea({ ...area, x: area.x + sx, y: area.y + sy });
    case "rect":
      return roundArea({ ...area, x: area.x + sx, y: area.y + sy });
    case "polygon":
      return roundArea({ shape: "polygon", points: area.points.map(([x, y]) => [x + sx, y + sy] as const) });
  }
}

/** A handle on the selected area: an edge of an oval, a corner of a box, a corner of an outline. */
export interface Handle {
  id: string;
  point: HotspotPoint;
}

export function handlesOf(area: HotspotArea): Handle[] {
  switch (area.shape) {
    case "ellipse":
      return [
        { id: "top", point: [area.x, area.y - area.ry] },
        { id: "right", point: [area.x + area.rx, area.y] },
        { id: "bottom", point: [area.x, area.y + area.ry] },
        { id: "left", point: [area.x - area.rx, area.y] },
      ];
    case "rect":
      return [
        { id: "top-left", point: [area.x, area.y] },
        { id: "top-right", point: [area.x + area.w, area.y] },
        { id: "bottom-right", point: [area.x + area.w, area.y + area.h] },
        { id: "bottom-left", point: [area.x, area.y + area.h] },
      ];
    case "polygon":
      return area.points.map((point, index) => ({ id: String(index), point }));
  }
}

/** The area with one handle dragged to `to`. The opposite side stays where it is. */
export function dragHandle(area: HotspotArea, handle: string, to: HotspotPoint): HotspotArea {
  const [px, py] = clampInside(to);
  switch (area.shape) {
    case "ellipse": {
      const box = areaBox(area);
      const right = box.x + box.w;
      const bottom = box.y + box.h;
      const across: [number, number] = handle === "left" ? reach(right, px, -1) : handle === "right" ? reach(box.x, px, 1) : [box.x, right];
      const down: [number, number] = handle === "top" ? reach(bottom, py, -1) : handle === "bottom" ? reach(box.y, py, 1) : [box.y, bottom];
      return areaOf("ellipse", across, down);
    }
    case "rect": {
      const fixedX = handle.endsWith("left") ? area.x + area.w : area.x;
      const fixedY = handle.startsWith("top") ? area.y + area.h : area.y;
      return areaFromDrag("rect", [fixedX, fixedY], [px, py]);
    }
    case "polygon": {
      const at = Number(handle);
      return roundArea({ shape: "polygon", points: area.points.map((point, index) => (index === at ? ([px, py] as const) : point)) });
    }
  }
}

/** The smallest box around the area, from 0 to 1 each way. */
export function areaBox(area: HotspotArea): { x: number; y: number; w: number; h: number } {
  switch (area.shape) {
    case "ellipse":
      return { x: area.x - area.rx, y: area.y - area.ry, w: area.rx * 2, h: area.ry * 2 };
    case "rect":
      return { x: area.x, y: area.y, w: area.w, h: area.h };
    case "polygon": {
      const xs = area.points.map(([x]) => x);
      const ys = area.points.map(([, y]) => y);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
    }
  }
}

/** How big the area is on the picture, as the import check measures it: "28% wide, 11% tall". */
export function sizeText(area: HotspotArea): string {
  const box = areaBox(area);
  return `${String(Math.round(box.w * 100))}% wide, ${String(Math.round(box.h * 100))}% tall`;
}

/** The place and area under a point: the one drawn last, since it lies on top. */
export function areaAt(places: readonly Place[], point: HotspotPoint, inArea: (area: HotspotArea, point: HotspotPoint) => boolean): { place: number; area: number } | null {
  for (let place = places.length - 1; place >= 0; place -= 1) {
    const areas = places[place]?.areas ?? [];
    for (let area = areas.length - 1; area >= 0; area -= 1) {
      const shape = areas[area];
      if (shape && inArea(shape, point)) return { place, area };
    }
  }
  return null;
}

/**
 * The question file the tool makes: one hot spot question, ready for the import check, or null
 * until there is a picture. Empty words stay empty, so the check can say what is missing.
 */
export function questionFile(draft: MarkDraft): string | null {
  if (!draft.picture) return null;
  const question: Record<string, unknown> = {
    id: "Q1",
    type: "hotspot",
    topic: draft.topic.trim(),
    ask: draft.ask.trim(),
    picture: pictureOf(draft.picture, draft),
    spots: spotsOf(draft.places),
  };
  if (draft.rationale.trim() !== "") question.rationale = draft.rationale.trim();
  const title = draft.topic.trim() || "Hot spot question";
  return JSON.stringify({ title, questions: [question] }, null, 2);
}

/** The file's "picture": the picture itself, its description, and its credit when there is one. */
export function pictureOf(source: PictureSource, draft: Pick<MarkDraft, "alt" | "credit">): Record<string, string> {
  const picture: Record<string, string> = { ...source, alt: draft.alt.trim() };
  if (draft.credit.trim() !== "") picture.credit = draft.credit.trim();
  return picture;
}

/** The file's "spots": each place's name, its areas at four places, and why when it says. */
export function spotsOf(places: readonly Place[]): Record<string, unknown>[] {
  return places.map((place) => {
    const spot: Record<string, unknown> = { label: place.label.trim(), areas: place.areas.map(roundArea) };
    if (place.why.trim() !== "") spot.why = place.why.trim();
    return spot;
  });
}

function clampInside([x, y]: HotspotPoint): HotspotPoint {
  return [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))];
}

/**
 * Every number at four places, which is finer than a pixel of any picture under 300 KB. Sizes round
 * down, so an area drawn to the picture's edge still fits inside it.
 */
function roundArea(area: HotspotArea): HotspotArea {
  switch (area.shape) {
    case "ellipse": {
      const x = round(area.x);
      const y = round(area.y);
      return { shape: "ellipse", x, y, rx: fit(x, area.rx), ry: fit(y, area.ry) };
    }
    case "rect": {
      const x = round(area.x);
      const y = round(area.y);
      return { shape: "rect", x, y, w: Math.min(down(area.w), room(x)), h: Math.min(down(area.h), room(y)) };
    }
    case "polygon":
      return { shape: "polygon", points: area.points.map(([x, y]) => [round(x), round(y)] as const) };
  }
}

const round = (value: number) => Math.min(1, Math.max(0, Math.round(value * 10_000) / 10_000));
const down = (value: number) => Math.max(0, Math.floor(value * 10_000 + 1e-6) / 10_000);
/** How far there is from `start` to the far edge, at four places, never past it even in floating point. */
function room(start: number): number {
  let size = down(1 - start);
  while (size > 0 && start + size > 1) size = down(size - 0.0001);
  return size;
}
/** A radius from `center` that reaches neither edge. */
const fit = (center: number, radius: number) => Math.min(down(radius), down(center), room(center));
