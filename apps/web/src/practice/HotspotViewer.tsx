import { useEffect, useEffectEvent, useRef, useState, type PointerEvent } from "react";
import { Button } from "../components/Button";
import { Icon } from "../components/Icon";
import { ViewerDialog } from "./Exhibits";
import { marksLine, tapMarks, type HotspotBody, type HotspotMarks } from "./hotspot";
import { HotspotPicture } from "./HotspotPicture";
import { clampView, fitSize, markNear, pointFromClient, usePictureRatio, useSize, type View } from "./hotspot-view";

/** The viewer zooms up to 5 times the picture's size on screen, as the iPhone does. */
const MAX_ZOOM = 5;
/** A press that moves farther than this, in screen pixels, is a drag, not a tap. */
const TAP_SLOP = 6;
/** One press of + or − zooms by this much. */
const ZOOM_STEP = 1.5;

type Gesture =
  | { kind: "none" }
  | { kind: "press"; startX: number; startY: number; from: View; moved: boolean }
  | { kind: "pinch"; distance: number; midX: number; midY: number; from: View };

/**
 * The hot spot picture full screen, for a small picture or a small place. Pinch (or + and −, or a
 * trackpad pinch) zooms up to 5 times, a drag moves around, and a tap places or picks up a mark,
 * all at once. The marks keep their size while the picture grows. Double-tap does not zoom here,
 * so two quick taps are two taps. Done brings the marks back to the question.
 */
export function HotspotViewer({
  question,
  marks,
  onMarks,
  onClose,
}: {
  question: HotspotBody;
  marks: HotspotMarks;
  onMarks: (marks: HotspotMarks) => void;
  onClose: () => void;
}) {
  const portRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const port = useSize(portRef);
  const ratio = usePictureRatio(question.picture.url);
  const [view, setView] = useState<View>({ scale: 1, x: 0, y: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<Gesture>({ kind: "none" });

  const fit = port && ratio ? fitSize(port.width, port.height, ratio) : null;
  const settle = (next: View): View => (port && fit ? clampView(next, port, fit) : next);

  // Zooms to `scale`, keeping the point at (focusX, focusY) on the port where it is.
  const zoomAround = (from: View, scale: number, focusX: number, focusY: number): View => {
    if (!port || !fit) return from;
    const next = Math.min(MAX_ZOOM, Math.max(1, scale));
    const baseX = (port.width - fit.width) / 2;
    const baseY = (port.height - fit.height) / 2;
    const u = (focusX - baseX - from.x) / from.scale;
    const v = (focusY - baseY - from.y) / from.scale;
    return settle({ scale: next, x: focusX - baseX - next * u, y: focusY - baseY - next * v });
  };

  // A trackpad pinch arrives as a wheel with Control held; a plain wheel or two-finger swipe moves.
  // The listener is not passive, so it can keep the page itself from zooming or scrolling.
  const wheel = useEffectEvent((event: WheelEvent) => {
    const box = portRef.current?.getBoundingClientRect();
    if (!box) return;
    event.preventDefault();
    if (event.ctrlKey) {
      setView((last) => zoomAround(last, last.scale * Math.exp(-event.deltaY * 0.01), event.clientX - box.left, event.clientY - box.top));
    } else {
      setView((last) => settle({ ...last, x: last.x - event.deltaX, y: last.y - event.deltaY }));
    }
  });
  useEffect(() => {
    const element = portRef.current;
    if (!element) return;
    const listener = (event: WheelEvent) => {
      wheel(event);
    };
    element.addEventListener("wheel", listener, { passive: false });
    return () => {
      element.removeEventListener("wheel", listener);
    };
  }, []);

  const local = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };

  const down = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, local(event));
    const points = [...pointers.current.values()];
    const [a, b] = points;
    if (points.length === 1 && a) gesture.current = { kind: "press", startX: a.x, startY: a.y, from: view, moved: false };
    else if (a && b) gesture.current = { kind: "pinch", distance: Math.hypot(a.x - b.x, a.y - b.y), midX: (a.x + b.x) / 2, midY: (a.y + b.y) / 2, from: view };
  };

  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, local(event));
    const now = gesture.current;
    const [a, b] = [...pointers.current.values()];
    if (now.kind === "press" && a) {
      const dx = a.x - now.startX;
      const dy = a.y - now.startY;
      if (!now.moved && Math.hypot(dx, dy) < TAP_SLOP) return;
      now.moved = true;
      setView(settle({ ...now.from, x: now.from.x + dx, y: now.from.y + dy }));
    } else if (now.kind === "pinch" && a && b && port && fit) {
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      // The picture point under the fingers' first middle follows the fingers' middle now.
      const scale = Math.min(MAX_ZOOM, Math.max(1, (now.from.scale * distance) / Math.max(1, now.distance)));
      const baseX = (port.width - fit.width) / 2;
      const baseY = (port.height - fit.height) / 2;
      const u = (now.midX - baseX - now.from.x) / now.from.scale;
      const v = (now.midY - baseY - now.from.y) / now.from.scale;
      setView(settle({ scale, x: midX - baseX - scale * u, y: midY - baseY - scale * v }));
    }
  };

  const up = (event: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.delete(event.pointerId);
    const now = gesture.current;
    if (now.kind === "press" && !now.moved && event.type === "pointerup") {
      const point = pointFromClient(stageRef.current, event.clientX, event.clientY);
      const next = point ? tapMarks(marks, point, markNear(stageRef.current, marks, event.clientX, event.clientY)) : null;
      if (next) onMarks(next);
    }
    // Lifting one finger of a pinch ends the gesture; the finger left on the glass is not a tap.
    gesture.current = { kind: "none" };
  };

  const zoomBy = (factor: number) => {
    if (!port) return;
    setView((last) => zoomAround(last, last.scale * factor, port.width / 2, port.height / 2));
  };

  const several = marks.length > 1;
  return (
    <ViewerDialog
      label={question.picture.alt}
      onClose={onClose}
      bar={
        <div className="hotspot-viewer-bar">
          <h2 className="hotspot-viewer-title">{several ? "Place your marks" : "Place your mark"}</h2>
          <Button variant="plain" className="exhibit-viewer-close" onClick={onClose}>
            <Icon name="check" size={20} />
            Done
          </Button>
        </div>
      }
    >
      <div className="hotspot-viewer-body">
        <div ref={portRef} className="hotspot-viewer-port" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          {fit && port ? (
            <div
              className="hotspot-viewer-canvas"
              style={{
                width: `${String(fit.width)}px`,
                height: `${String(fit.height)}px`,
                left: `${String((port.width - fit.width) / 2)}px`,
                top: `${String((port.height - fit.height) / 2)}px`,
                transform: `translate(${String(view.x)}px, ${String(view.y)}px) scale(${String(view.scale)})`,
              }}
            >
              <HotspotPicture picture={question.picture} spots={question.spots} marks={marks} onMarks={onMarks} taps={false} zoom={view.scale} stageRef={stageRef} />
            </div>
          ) : null}
        </div>
        <div className="hotspot-viewer-tools">
          <span className="hotspot-status" aria-live="polite">
            {marksLine(marks)}
          </span>
          <span className="hotspot-zoom">
            <button
              type="button"
              className="hotspot-zoom-button"
              aria-label="Zoom out"
              disabled={view.scale <= 1}
              onClick={() => {
                zoomBy(1 / ZOOM_STEP);
              }}
            >
              <Icon name="zoom-out" size={20} />
            </button>
            <span className="hotspot-zoom-level">{Math.round(view.scale * 100)}%</span>
            <button
              type="button"
              className="hotspot-zoom-button"
              aria-label="Zoom in"
              disabled={view.scale >= MAX_ZOOM}
              onClick={() => {
                zoomBy(ZOOM_STEP);
              }}
            >
              <Icon name="zoom-in" size={20} />
            </button>
          </span>
        </div>
        <p className="hotspot-viewer-hint">Pinch or use + and − to zoom, drag to move, tap to place a mark.</p>
      </div>
    </ViewerDialog>
  );
}



