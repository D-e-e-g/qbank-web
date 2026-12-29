import { useLayoutEffect, useState, type RefObject } from "react";

/** Whether the element itself, not the window, is at least this many pixels wide. False until it is laid out. */
export function useAtLeastWide(element: RefObject<HTMLElement | null>, width: number): boolean {
  const [wideEnough, setWideEnough] = useState(false);
  useLayoutEffect(() => {
    const target = element.current;
    if (!target) return;
    const measure = () => {
      setWideEnough(target.clientWidth >= width);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(target);
    return () => {
      observer.disconnect();
    };
  }, [element, width]);
  return wideEnough;
}
