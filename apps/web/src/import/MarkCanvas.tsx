import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { inArea, type HotspotArea, type HotspotPoint } from "../practice/hotspot";
import { AreaShape } from "../practice/HotspotPicture";
import { pointFromClient, useSize } from "../practice/hotspot-view";
import { PlacesLayer } from "./PlacesLayer";
import { areaAt, areaFromDrag, dragHandle, handlesOf, MAX_CORNERS, moveArea, type Place, type Tool } from "./marking";

/** How near, in screen pixels, a press must be to a handle or an outline's first corner to take it. */
const GRAB = 14;
/** A drag shorter than this, in screen pixels, draws nothing. */
const MIN_DRAG = 6;

/** Which area is selected: its place, and its place in that place's list. */
export interface Selection {
  place: number;
  area: number;
}

type Drag =
  | { kind: "draw"; tool: "ellipse" | "rect"; from: HotspotPoint; to: HotspotPoint; startX: number; startY: number }
  | { kind: "move"; from: HotspotPoint; original: HotspotArea; at: Selection }
  | { kind: "handle"; handle: string; original: HotspotArea; at: Selection };

/**
 * The picture with every place's areas over it. A drag on the picture draws an oval or a box for
 * the active place; with Free outline each tap adds a corner, and a tap on the first corner (or
 * Finish outline, or Enter) closes it. A press on an area selects it, a drag moves it, and its
 * handles change its size. From the keyboard, the arrow keys move the selected area (Shift for
 * more), Alt with an arrow changes its size, and Delete removes it.
 */
export function MarkCanvas({
  url,
  alt,
  places,
  active,
  selected,
  tool,
  outline,
  onPlaces,
  onSelect,
  onOutline,
}: {
  url: string;
  alt: string;
  places: readonly Place[];
  active: number;
  selected: Selection | null;
  tool: Tool;
  /** The corners of a free outline being drawn. */
  outline: readonly HotspotPoint[];
  onPlaces: (places: Place[]) => void;
  onSelect: (selection: Selection | null) => void;
  onOutline: (corners: HotspotPoint[]) => void;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const size = useSize(stageRef);
  const [drag, setDrag] = useState<Drag | null>(null);
  const selectedArea = selected ? places[selected.place]?.areas[selected.area] : undefined;

  const withArea = (at: Selection, area: HotspotArea | null): Place[] =>
    places.map((place, index) =>
      index !== at.place
        ? place
        : { ...place, areas: area === null ? place.areas.filter((_, part) => part !== at.area) : place.areas.map((old, part) => (part === at.area ? area : old)) },
    );

  const addArea = (area: HotspotArea) => {
    const next = places.map((place, index) => (index === active ? { ...place, areas: [...place.areas, area] } : place));
    onPlaces(next);
    onSelect({ place: active, area: (next[active]?.areas.length ?? 1) - 1 });
  };

  const near = (point: HotspotPoint, target: HotspotPoint) =>
    size !== null && Math.hypot((point[0] - target[0]) * size.width, (point[1] - target[1]) * size.height) <= GRAB;

  const down = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const point = pointFromClient(stageRef.current, event.clientX, event.clientY);
    if (!point) return;
    stageRef.current?.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    if (outline.length > 0 || (tool === "polygon" && !areaAt(places, point, inArea))) {
      const first = outline[0];
      if (first && outline.length >= 3 && near(point, first)) finishOutline();
      else if (outline.length < MAX_CORNERS) onOutline([...outline, point]);
      return;
    }
    if (selected && selectedArea) {
      const handle = handlesOf(selectedArea).find((item) => near(point, item.point));
      if (handle) {
        setDrag({ kind: "handle", handle: handle.id, original: selectedArea, at: selected });
        return;
      }
    }
    const hit = areaAt(places, point, inArea);
    if (hit) {
      const area = places[hit.place]?.areas[hit.area];
      onSelect(hit);
      if (area) setDrag({ kind: "move", from: point, original: area, at: hit });
      return;
    }
    onSelect(null);
    if (tool !== "polygon") setDrag({ kind: "draw", tool, from: point, to: point, startX: event.clientX, startY: event.clientY });
  };

  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    const stage = stageRef.current?.getBoundingClientRect();
    if (!stage) return;
    const point: HotspotPoint = [(event.clientX - stage.left) / stage.width, (event.clientY - stage.top) / stage.height];
    if (drag.kind === "draw") setDrag({ ...drag, to: point });
    else if (drag.kind === "move") onPlaces(withArea(drag.at, moveArea(drag.original, point[0] - drag.from[0], point[1] - drag.from[1])));
    else onPlaces(withArea(drag.at, dragHandle(drag.original, drag.handle, point)));
  };

  const up = (event: PointerEvent<HTMLDivElement>) => {
    if (drag?.kind === "draw" && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) >= MIN_DRAG) {
      addArea(areaFromDrag(drag.tool, drag.from, drag.to));
    }
    setDrag(null);
  };

  const finishOutline = () => {
    if (outline.length >= 3) addArea({ shape: "polygon", points: [...outline] });
    onOutline([]);
  };

  const key = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      if (outline.length > 0) onOutline([]);
      else onSelect(null);
      return;
    }
    if (event.key === "Enter" && outline.length > 0) {
      event.preventDefault();
      finishOutline();
      return;
    }
    if (!selected || !selectedArea) return;
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      onPlaces(withArea(selected, null));
      onSelect(null);
      return;
    }
    const step = event.shiftKey ? 0.05 : 0.01;
    const arrows: Record<string, readonly [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const arrow = arrows[event.key];
    if (!arrow) return;
    event.preventDefault();
    onPlaces(withArea(selected, event.altKey ? grow(selectedArea, arrow[0], arrow[1]) : moveArea(selectedArea, arrow[0], arrow[1])));
  };

  const preview = drag?.kind === "draw" ? areaFromDrag(drag.tool, drag.from, drag.to) : null;
  return (
    <div className="mark-frame">
      <div
        ref={stageRef}
        className={`mark-stage mark-stage-${tool}`}
        role="application"
        aria-label={`${alt || "The picture"}. Drag to draw an area; select one to move it with the arrow keys, Alt with an arrow to size it, Delete to remove it.`}
        tabIndex={0}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => {
          setDrag(null);
        }}
        onKeyDown={key}
      >
        <img className="mark-image" src={url} alt="" draggable={false} />
        {size ? (
          <PlacesLayer places={places} width={size.width} height={size.height} active={active} selected={selected}>
            {preview ? <AreaShape area={preview} width={size.width} height={size.height} className="mark-area mark-area-active mark-area-preview" /> : null}
            {outline.length > 0 ? (
              <>
                <polyline className="mark-outline" points={outline.map(([x, y]) => `${String(x * size.width)},${String(y * size.height)}`).join(" ")} />
                {outline.map(([x, y], index) => (
                  <circle key={index} className={index === 0 ? "mark-corner mark-corner-first" : "mark-corner"} cx={x * size.width} cy={y * size.height} r={index === 0 ? 6 : 4} />
                ))}
              </>
            ) : null}
            {selectedArea && !drag
              ? handlesOf(selectedArea).map((handle) => (
                  <rect key={handle.id} className="mark-handle" x={handle.point[0] * size.width - 5} y={handle.point[1] * size.height - 5} width={10} height={10} rx={2} />
                ))
              : null}
          </PlacesLayer>
        ) : null}
      </div>
      {outline.length > 0 ? (
        <div className="mark-outline-bar">
          <span className="field-hint">
            {outline.length} {outline.length === 1 ? "corner" : "corners"}. Tap the first corner, or Finish outline, to close it.
          </span>
          <button type="button" className="mark-link" disabled={outline.length < 3} onClick={finishOutline}>
            Finish outline
          </button>
          <button
            type="button"
            className="mark-link"
            onClick={() => {
              onOutline([]);
            }}
          >
            Cancel
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** The area made wider or narrower, taller or shorter, about its middle; a free outline as a whole. */
function grow(area: HotspotArea, dx: number, dy: number): HotspotArea {
  switch (area.shape) {
    case "ellipse":
      return dragHandle(dragHandle(area, "right", [area.x + area.rx + dx / 2, area.y]), "bottom", [area.x, area.y + area.ry + dy / 2]);
    case "rect":
      return dragHandle(area, "bottom-right", [area.x + area.w + dx, area.y + area.h + dy]);
    case "polygon": {
      const xs = area.points.map(([x]) => x);
      const ys = area.points.map(([, y]) => y);
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
      const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
      const width = Math.max(...xs) - Math.min(...xs) || 1;
      const height = Math.max(...ys) - Math.min(...ys) || 1;
      const sx = Math.max(0.05, 1 + dx / width);
      const sy = Math.max(0.05, 1 + dy / height);
      const points = area.points.map(([x, y]) => [Math.min(1, Math.max(0, cx + (x - cx) * sx)), Math.min(1, Math.max(0, cy + (y - cy) * sy))] as const);
      return { shape: "polygon", points };
    }
  }
}
