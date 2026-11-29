import type { ReactNode } from "react";
import type { HotspotArea, HotspotPoint } from "../practice/hotspot";
import { AreaShape } from "../practice/HotspotPicture";
import type { Place } from "./marking";

/**
 * The places drawn over a picture in its own pixels, as the marking tool and the check result's
 * preview show them: every area, the active place's stronger, and with several places each area's
 * place number at its middle. `children` draws on top: a drag's preview, an outline, handles.
 */
export function PlacesLayer({
  places,
  width,
  height,
  active = null,
  selected = null,
  children,
}: {
  places: readonly Place[];
  width: number;
  height: number;
  active?: number | null;
  selected?: { place: number; area: number } | null;
  children?: ReactNode;
}) {
  return (
    <svg className="mark-layer" width={width} height={height} viewBox={`0 0 ${String(width)} ${String(height)}`} aria-hidden="true">
      {places.flatMap((place, placeIndex) =>
        place.areas.map((area, areaIndex) => {
          const isSelected = selected?.place === placeIndex && selected.area === areaIndex;
          const className = ["mark-area", placeIndex === active ? "mark-area-active" : "", isSelected ? "mark-area-selected" : ""].filter(Boolean).join(" ");
          return <AreaShape key={`${String(placeIndex)}-${String(areaIndex)}`} area={area} width={width} height={height} className={className} />;
        }),
      )}
      {places.length > 1
        ? places.flatMap((place, placeIndex) =>
            place.areas.map((area, areaIndex) => {
              const [x, y] = labelPoint(area);
              return (
                <g key={`label-${String(placeIndex)}-${String(areaIndex)}`} className="mark-badge" transform={`translate(${String(x * width)} ${String(y * height)})`}>
                  <circle r={10} />
                  <text>{placeIndex + 1}</text>
                </g>
              );
            }),
          )
        : null}
      {children}
    </svg>
  );
}

/** Where an area's place number is drawn: its middle. */
function labelPoint(area: HotspotArea): HotspotPoint {
  switch (area.shape) {
    case "ellipse":
      return [area.x, area.y];
    case "rect":
      return [area.x + area.w / 2, area.y + area.h / 2];
    case "polygon": {
      const xs = area.points.map(([x]) => x);
      const ys = area.points.map(([, y]) => y);
      return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
    }
  }
}
