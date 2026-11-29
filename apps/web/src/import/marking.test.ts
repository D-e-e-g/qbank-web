import { describe, expect, it } from "vitest";
import { inArea, type HotspotArea } from "../practice/hotspot";
import { areaAt, areaBox, areaFromDrag, dragHandle, emptyPlace, handlesOf, moveArea, questionFile, sizeText, type MarkDraft } from "./marking";

describe("drawing an area", () => {
  it("draws an oval or a box from a drag in either direction", () => {
    expect(areaFromDrag("ellipse", [0.6, 0.4], [0.2, 0.2])).toEqual({ shape: "ellipse", x: 0.4, y: 0.3, rx: 0.2, ry: 0.1 });
    expect(areaFromDrag("rect", [0.6, 0.4], [0.2, 0.2])).toEqual({ shape: "rect", x: 0.2, y: 0.2, w: 0.4, h: 0.2 });
  });

  it("draws an area at least as large as the import check accepts, toward the drag", () => {
    expect(areaFromDrag("rect", [0.5, 0.5], [0.51, 0.49])).toEqual({ shape: "rect", x: 0.5, y: 0.469, w: 0.031, h: 0.031 });
    // At the picture's edge the area grows back inside.
    expect(areaFromDrag("rect", [0.99, 0.2], [1, 0.5])).toEqual({ shape: "rect", x: 0.969, y: 0.2, w: 0.031, h: 0.3 });
    const oval = areaFromDrag("ellipse", [0.2, 0.2], [0.2, 0.2]);
    const box = areaBox(oval);
    expect(box.w).toBeGreaterThanOrEqual(0.03);
    expect(box.h).toBeGreaterThanOrEqual(0.03);
  });

  it("keeps a drag that leaves the picture inside it", () => {
    expect(areaFromDrag("rect", [0.8, 0.8], [1.3, 1.2])).toEqual({ shape: "rect", x: 0.8, y: 0.8, w: 0.2, h: 0.2 });
    const oval = areaFromDrag("ellipse", [-0.2, 0.5], [0.4, 0.7]);
    const box = areaBox(oval);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.w).toBeLessThanOrEqual(1);
  });

  it("never rounds an area past the picture's edge", () => {
    for (const start of [0.12345, 0.33333, 0.66667, 0.99999]) {
      const rect = areaFromDrag("rect", [start, start], [1, 1]);
      expect(rect.shape === "rect" && rect.x + rect.w <= 1 && rect.y + rect.h <= 1).toBe(true);
      const oval = areaFromDrag("ellipse", [start, start], [1, 1]);
      expect(oval.shape === "ellipse" && oval.x + oval.rx <= 1 && oval.x - oval.rx >= 0).toBe(true);
    }
  });
});

describe("moving and sizing an area", () => {
  const oval: HotspotArea = { shape: "ellipse", x: 0.5, y: 0.5, rx: 0.1, ry: 0.1 };

  it("moves an area and stops it at the edge", () => {
    expect(moveArea(oval, 0.1, -0.1)).toEqual({ shape: "ellipse", x: 0.6, y: 0.4, rx: 0.1, ry: 0.1 });
    expect(moveArea(oval, 0.9, 0)).toEqual({ shape: "ellipse", x: 0.9, y: 0.5, rx: 0.1, ry: 0.1 });
    const outline: HotspotArea = { shape: "polygon", points: [[0.1, 0.1], [0.3, 0.1], [0.2, 0.3]] };
    expect(moveArea(outline, -0.5, 0)).toEqual({ shape: "polygon", points: [[0, 0.1], [0.2, 0.1], [0.1, 0.3]] });
  });

  it("drags an oval's edge with the other edge held still", () => {
    expect(handlesOf(oval).map((handle) => handle.id)).toEqual(["top", "right", "bottom", "left"]);
    expect(dragHandle(oval, "right", [0.8, 0.5])).toEqual({ shape: "ellipse", x: 0.6, y: 0.5, rx: 0.2, ry: 0.1 });
    // Dragged past the other edge, it stops at the smallest size, on its own side.
    expect(dragHandle(oval, "right", [0.1, 0.5])).toEqual({ shape: "ellipse", x: 0.4155, y: 0.5, rx: 0.0155, ry: 0.1 });
  });

  it("drags a box's corner with the opposite corner held still", () => {
    const box: HotspotArea = { shape: "rect", x: 0.2, y: 0.2, w: 0.2, h: 0.2 };
    expect(dragHandle(box, "top-left", [0.1, 0.1])).toEqual({ shape: "rect", x: 0.1, y: 0.1, w: 0.3, h: 0.3 });
    expect(dragHandle(box, "bottom-right", [0.5, 0.6])).toEqual({ shape: "rect", x: 0.2, y: 0.2, w: 0.3, h: 0.4 });
  });

  it("says the area's size as parts of the picture", () => {
    expect(sizeText({ shape: "ellipse", x: 0.5, y: 0.35, rx: 0.14, ry: 0.055 })).toBe("28% wide, 11% tall");
  });

  it("finds the area drawn last under a point", () => {
    const places = [
      { ...emptyPlace(), areas: [{ shape: "rect", x: 0, y: 0, w: 0.5, h: 0.5 } as const] },
      { ...emptyPlace(), areas: [{ shape: "rect", x: 0.25, y: 0.25, w: 0.5, h: 0.5 } as const] },
    ];
    expect(areaAt(places, [0.3, 0.3], inArea)).toEqual({ place: 1, area: 0 });
    expect(areaAt(places, [0.1, 0.1], inArea)).toEqual({ place: 0, area: 0 });
    expect(areaAt(places, [0.9, 0.9], inArea)).toBeNull();
  });
});

describe("the question file", () => {
  const draft: MarkDraft = {
    topic: " Head and neck ",
    ask: "Tap the place where the thermometer goes first.",
    rationale: "",
    alt: "Line drawing of a face",
    credit: "",
    picture: { svg: "<svg/>" },
    places: [{ label: "Center of the forehead", why: "The scan starts there.", areas: [{ shape: "ellipse", x: 0.5, y: 0.35, rx: 0.14, ry: 0.05 }] }],
  };

  it("is nothing until there is a picture", () => {
    expect(questionFile({ ...draft, picture: null })).toBeNull();
  });

  it("writes one hot spot question the import check reads", () => {
    const file = JSON.parse(questionFile(draft) ?? "") as { title: string; questions: Record<string, unknown>[] };
    expect(file.title).toBe("Head and neck");
    expect(file.questions).toEqual([
      {
        id: "Q1",
        type: "hotspot",
        topic: "Head and neck",
        ask: "Tap the place where the thermometer goes first.",
        picture: { svg: "<svg/>", alt: "Line drawing of a face" },
        spots: [{ label: "Center of the forehead", areas: [{ shape: "ellipse", x: 0.5, y: 0.35, rx: 0.14, ry: 0.05 }], why: "The scan starts there." }],
      },
    ]);
  });

  it("carries the credit and the rationale when they are given", () => {
    const file = JSON.parse(questionFile({ ...draft, credit: "Drawn for this set", rationale: "Why." }) ?? "") as { questions: Record<string, unknown>[] };
    expect(file.questions[0]?.picture).toEqual({ svg: "<svg/>", alt: "Line drawing of a face", credit: "Drawn for this set" });
    expect(file.questions[0]?.rationale).toBe("Why.");
  });
});
