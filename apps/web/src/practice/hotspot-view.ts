// The hot spot picture on the page: its measured size, where a tap lands on it, and how the zoom
// viewer keeps it on screen. Positions on the picture are fractions from 0 to 1 (hotspot.ts).

import { useEffect, useState, type RefObject } from "react";
import { clampPoint, type HotspotMarks, type HotspotPoint } from "./hotspot";

/** How far from a mark's center, in screen pixels, a tap still lands on that mark. */
const MARK_REACH = 22;

/** The viewer's zoom and where the picture is moved to, in screen pixels from where it sits centered. */
export interface View {
  scale: number;
  x: number;
  y: number;
}

/** The element's size on the page before any zoom, kept up to date. Null until it is measured. */
export function useSize(ref: RefObject<HTMLElement | null>): { width: number; height: number } | null {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      const width = element.offsetWidth;
      const height = element.offsetHeight;
      setSize((last) => (last?.width === width && last.height === height ? last : width > 0 && height > 0 ? { width, height } : null));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [ref]);
  return size;
}

/** The picture's width over its height, once it loads. */
export function usePictureRatio(url: string): number | null {
  const [ratio, setRatio] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    const image = new Image();
    image.onload = () => {
      if (live) setRatio(image.naturalWidth > 0 && image.naturalHeight > 0 ? image.naturalWidth / image.naturalHeight : 1);
    };
    image.src = url;
    return () => {
      live = false;
    };
  }, [url]);
  return ratio;
}

/** Where a point on the screen falls on the picture, from 0 to 1 each way, or null when it is off it. */
export function pointFromClient(stage: HTMLElement | null, clientX: number, clientY: number): HotspotPoint | null {
  if (!stage) return null;
  const box = stage.getBoundingClientRect();
  if (box.width <= 0 || box.height <= 0) return null;
  const x = (clientX - box.left) / box.width;
  const y = (clientY - box.top) / box.height;
  if (x < 0 || x > 1 || y < 0 || y > 1) return null;
  return clampPoint(x, y);
}

/** The mark a tap at this point on the screen lands on, or null. */
export function markNear(stage: HTMLElement | null, marks: HotspotMarks, clientX: number, clientY: number): number | null {
  if (!stage) return null;
  const box = stage.getBoundingClientRect();
  let best: number | null = null;
  let bestDistance = MARK_REACH;
  marks.forEach((mark, index) => {
    if (!mark) return;
    const distance = Math.hypot(box.left + mark[0] * box.width - clientX, box.top + mark[1] * box.height - clientY);
    if (distance <= bestDistance) {
      best = index;
      bestDistance = distance;
    }
  });
  return best;
}

/** The largest size of the picture that fits the port. */
export function fitSize(width: number, height: number, ratio: number): { width: number; height: number } {
  const fitWidth = Math.min(width, height * ratio);
  return { width: fitWidth, height: fitWidth / ratio };
}

/**
 * Keeps the zoomed picture on screen: a side smaller than the port stays centered, and a larger
 * one cannot be dragged past its edges.
 */
export function clampView(view: View, port: { width: number; height: number }, fit: { width: number; height: number }): View {
  const axis = (offset: number, portSide: number, fitSide: number) => {
    const shown = fitSide * view.scale;
    const base = (portSide - fitSide) / 2;
    if (shown <= portSide) return (fitSide - shown) / 2;
    return Math.min(0 - base, Math.max(portSide - base - shown, offset));
  };
  return { scale: view.scale, x: axis(view.x, port.width, fit.width), y: axis(view.y, port.height, fit.height) };
}
