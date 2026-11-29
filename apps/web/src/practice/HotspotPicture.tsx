import { useId, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type RefObject } from "react";
import { Icon } from "../components/Icon";
import { clampPoint, onPicture, positionText, tapMarks, type HotspotArea, type HotspotMarks, type HotspotPicture, type HotspotPoint, type HotspotSpot, type MarkState } from "./hotspot";
import { markNear, pointFromClient, useSize } from "./hotspot-view";

/**
 * The picture of a hot spot question with its marks on it, and after checking, the right areas.
 * With `onMarks` the learner marks it: a tap (or click) places or picks up a mark, and from the keyboard
 * the arrow keys move a pointer by 1% of the picture (5% with Shift) and Enter acts as a tap.
 * `taps: false` leaves taps to a parent that tells a tap from a drag (the zoom viewer).
 */
export function HotspotPicture({
  picture,
  spots,
  marks,
  states,
  found,
  onMarks,
  taps = true,
  zoom = 1,
  stageRef,
}: {
  picture: HotspotPicture;
  spots: readonly HotspotSpot[];
  marks: HotspotMarks;
  /** Each mark's look; placed while the learner answers. */
  states?: readonly MarkState[];
  /** After checking, which places were found. Areas are drawn only then. */
  found?: readonly boolean[];
  onMarks?: ((marks: HotspotMarks) => void) | undefined;
  taps?: boolean;
  /** How much larger the viewer draws the picture, so marks keep their size on screen. */
  zoom?: number;
  stageRef?: RefObject<HTMLDivElement | null>;
}) {
  const ownRef = useRef<HTMLDivElement>(null);
  const ref = stageRef ?? ownRef;
  const size = useSize(ref);
  const [pointer, setPointer] = useState<HotspotPoint | null>(null);
  const [said, setSaid] = useState("");
  const describedBy = useId();
  const marking = onMarks !== undefined;

  const tapAt = (point: HotspotPoint, hit: number | null) => {
    if (!onMarks) return;
    const next = tapMarks(marks, point, hit);
    if (!next) {
      setSaid(`Every mark is placed. Move the pointer onto a mark and press Enter to pick it up.`);
      return;
    }
    onMarks(next);
    const changed = next.findIndex((mark, index) => mark !== marks[index]);
    const placed = next[changed];
    setSaid(placed ? `Mark ${String(changed + 1)} placed, ${positionText(placed)}` : `Mark ${String(changed + 1)} picked up`);
  };

  const click = (event: MouseEvent<HTMLDivElement>) => {
    if (!taps) return;
    const point = pointFromClient(ref.current, event.clientX, event.clientY);
    if (point) tapAt(point, markNear(ref.current, marks, event.clientX, event.clientY));
  };

  const key = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!marking) return;
    const step = event.shiftKey ? 0.05 : 0.01;
    const from = pointer ?? marks.findLast((mark) => mark !== null) ?? ([0.5, 0.5] as const);
    const moves: Record<string, readonly [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const move = moves[event.key];
    if (move) {
      event.preventDefault();
      const next = clampPoint(from[0] + move[0], from[1] + move[1]);
      setPointer(next);
      setSaid(pointerText(marks, next));
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const at = pointer ?? from;
      setPointer(at);
      tapAt(at, markAtPoint(marks, at));
    }
  };

  const placedCount = marks.filter((mark) => mark !== null).length;
  const label = marking ? `${picture.alt}. ${marks.length === 1 ? "Mark one place." : `Mark ${String(marks.length)} places.`}` : picture.alt;
  return (
    <div className="hotspot-frame">
      <div
        ref={ref}
        className={marking ? "hotspot-stage hotspot-stage-marking" : "hotspot-stage"}
        role={marking ? "application" : "img"}
        aria-label={label}
        aria-describedby={marking ? describedBy : undefined}
        tabIndex={marking ? 0 : undefined}
        style={{ "--zoom": String(zoom) } as CSSProperties}
        onClick={click}
        onKeyDown={key}
        onBlur={() => {
          setPointer(null);
        }}
      >
        <img className="hotspot-image" src={picture.url} alt="" draggable={false} decoding="async" />
        {found && size ? <AreaLayer spots={spots} found={found} width={size.width} height={size.height} /> : null}
        {marks.map((mark, index) =>
          mark && onPicture(mark) ? <Mark key={index} point={mark} number={marks.length > 1 ? index + 1 : null} state={states?.[index] ?? "placed"} /> : null,
        )}
        {marking && pointer ? <span className="hotspot-pointer" style={at(pointer)} aria-hidden="true" /> : null}
      </div>
      {marking ? (
        <>
          <p id={describedBy} className="sr-only">
            Arrow keys move the pointer by 1% of the picture, with Shift by 5%. Enter places a mark, or picks up the mark under the pointer.
            {placedCount > 0 ? ` ${marksText(marks)}` : ""}
          </p>
          <p className="sr-only" aria-live="polite">
            {said}
          </p>
        </>
      ) : null}
    </div>
  );
}

function Mark({ point, number, state }: { point: HotspotPoint; number: number | null; state: MarkState }) {
  return (
    <span className={`hotspot-mark hotspot-mark-${state}`} style={at(point)} aria-hidden="true">
      {state === "placed" ? <span className="hotspot-mark-dot" /> : <Icon name={state === "right" ? "check" : "x"} size={16} strokeWidth={3} />}
      {number === null ? null : <span className="hotspot-mark-number">{number}</span>}
    </span>
  );
}

/** The right areas, drawn over the picture in its own pixels: green, and dashed where no mark found the place. */
function AreaLayer({ spots, found, width, height }: { spots: readonly HotspotSpot[]; found: readonly boolean[]; width: number; height: number }) {
  return (
    <svg className="hotspot-areas" width={width} height={height} viewBox={`0 0 ${String(width)} ${String(height)}`} aria-hidden="true">
      {spots.flatMap((spot, index) =>
        spot.areas.map((area, part) => <AreaShape key={`${String(index)}-${String(part)}`} area={area} width={width} height={height} className={found[index] ? "hotspot-area hotspot-area-found" : "hotspot-area hotspot-area-missed"} />),
      )}
    </svg>
  );
}

/**
 * An area in the picture's pixels, its line drawn inside its edge: the shape clips its own stroke,
 * which the CSS draws twice as wide as it shows. Nothing that looks on the line lies outside the
 * area, so every point that looks inside is graded inside.
 */
export function AreaShape({ area, width, height, className }: { area: HotspotArea; width: number; height: number; className: string }) {
  const clip = useId();
  return (
    <g>
      <clipPath id={clip}>
        <Shape area={area} width={width} height={height} />
      </clipPath>
      <Shape area={area} width={width} height={height} className={className} clipPath={`url(#${clip})`} />
    </g>
  );
}

function Shape({ area, width, height, className, clipPath }: { area: HotspotArea; width: number; height: number; className?: string; clipPath?: string }) {
  switch (area.shape) {
    case "ellipse":
      return <ellipse className={className} clipPath={clipPath} cx={area.x * width} cy={area.y * height} rx={area.rx * width} ry={area.ry * height} />;
    case "rect":
      return <rect className={className} clipPath={clipPath} x={area.x * width} y={area.y * height} width={area.w * width} height={area.h * height} />;
    case "polygon":
      return <polygon className={className} clipPath={clipPath} points={area.points.map(([x, y]) => `${String(x * width)},${String(y * height)}`).join(" ")} />;
  }
}


/** The mark the keyboard pointer is on: within half a step of 1% each way. */
function markAtPoint(marks: HotspotMarks, point: HotspotPoint): number | null {
  const index = marks.findIndex((mark) => mark !== null && Math.abs(mark[0] - point[0]) < 0.005 && Math.abs(mark[1] - point[1]) < 0.005);
  return index === -1 ? null : index;
}

function pointerText(marks: HotspotMarks, point: HotspotPoint): string {
  const on = markAtPoint(marks, point);
  if (on !== null && marks.length > 1) return `On mark ${String(on + 1)}, ${positionText(point)}. Enter picks it up.`;
  const next = marks.length === 1 ? 0 : marks.findIndex((mark) => mark === null);
  return next === -1 ? `Pointer, ${positionText(point)}` : `Mark ${String(next + 1)}, ${positionText(point)}`;
}

function marksText(marks: HotspotMarks): string {
  return marks.flatMap((mark, index) => (mark ? [`Mark ${String(index + 1)}, ${positionText(mark)}.`] : [])).join(" ");
}

function at([x, y]: HotspotPoint): CSSProperties {
  return { left: `${String(x * 100)}%`, top: `${String(y * 100)}%` };
}

