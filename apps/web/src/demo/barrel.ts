// The hot spot sample's picture: a line graph drawn here from invented readings, so the picture,
// its description and its right area always agree.

import type { HotspotBody } from "../practice/hotspot";

/** The water in the barrel: [hour of the day, liters]. */
export const BARREL_READINGS: readonly (readonly [number, number])[] = [
  [8, 60],
  [9, 90],
  [12, 50],
  [14, 70],
  [15, 30],
  [16, 30],
];

const WIDTH = 400;
const HEIGHT = 280;
const LEFT = 48;
const RIGHT = 376;
const TOP = 36;
const BOTTOM = 246;

function across(hour: number): number {
  return LEFT + ((hour - 8) / 8) * (RIGHT - LEFT);
}

function down(liters: number): number {
  return BOTTOM - (liters / 100) * (BOTTOM - TOP);
}

function clock(hour: number): string {
  if (hour === 12) return "12 PM";
  return hour < 12 ? `${String(hour)} AM` : `${String(hour - 12)} PM`;
}

function drawing(): string {
  const levels = [0, 20, 40, 60, 80, 100].map(
    (liters) =>
      `<path d="M${String(LEFT)} ${String(down(liters))}H${String(RIGHT)}" stroke="#d9d4ca"/>` +
      `<text x="${String(LEFT - 8)}" y="${String(down(liters) + 5)}" text-anchor="end">${String(liters)}</text>`,
  );
  const hours = [8, 9, 10, 11, 12, 13, 14, 15, 16].map(
    (hour) =>
      `<path d="M${String(across(hour))} ${String(TOP)}V${String(BOTTOM)}" stroke="#ebe7df"/>` +
      (hour % 2 === 0 ? `<text x="${String(across(hour))}" y="${String(BOTTOM + 22)}" text-anchor="middle">${clock(hour)}</text>` : ""),
  );
  const line = BARREL_READINGS.map(([hour, liters]) => `${String(across(hour))},${String(down(liters))}`).join(" ");
  const dots = BARREL_READINGS.map(([hour, liters]) => `<circle cx="${String(across(hour))}" cy="${String(down(liters))}" r="4" fill="#1f5f7a"/>`);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${String(WIDTH)}" height="${String(HEIGHT)}" viewBox="0 0 ${String(WIDTH)} ${String(HEIGHT)}">` +
    `<rect width="100%" height="100%" fill="#fff"/>` +
    `<g font-family="system-ui, -apple-system, sans-serif" font-size="13" fill="#4a463f">` +
    `<text x="12" y="20" font-weight="600">Water in the barrel (L)</text>${hours.join("")}${levels.join("")}</g>` +
    `<polyline points="${line}" fill="none" stroke="#1f5f7a" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>${dots.join("")}</svg>`
  );
}

/** Room above and below the falling line, so a finger that lands beside it still counts. */
const MARGIN = 14;

export const BARREL: HotspotBody = {
  picture: {
    url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(drawing())}`,
    alt: `Line graph of the water in a rain barrel: ${BARREL_READINGS.map(([hour, liters]) => `${String(liters)} L at ${clock(hour)}`).join(", ")}`,
    credit: null,
  },
  spots: [
    {
      label: "2 PM to 3 PM",
      areas: [
        {
          shape: "rect",
          x: across(14) / WIDTH,
          y: (down(70) - MARGIN) / HEIGHT,
          w: (across(15) - across(14)) / WIDTH,
          h: (down(30) - down(70) + 2 * MARGIN) / HEIGHT,
        },
      ],
      why: "The barrel lost 40 L in one hour, the steepest fall on the graph.",
    },
  ],
};
