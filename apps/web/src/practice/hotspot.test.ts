import { describe, expect, it } from "vitest";
import { foundBy, inArea, marksLine, markStates, onPicture, pictureUrl, positionText, markAtPoint, readHotspotBody, sameAs, spotAt, startPointer, tapMarks, type HotspotArea, type HotspotSpot } from "./hotspot";
import { clampView, fitSize } from "./hotspot-view";
import { draftFromResponse, initialDraft, makeLayout, readLayout, toResponse, type Question } from "./model";
// The server's own scoring cases for this type (packages/questions/conformance in the server, at
// the commit apps/web/contract/pin.json names), points on and just past every line included.
import SCORE_CASES from "./hotspot-score-cases.json";

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100" fill="#eee"/></svg>';

const forehead: HotspotArea = { shape: "ellipse", x: 0.5, y: 0.3, rx: 0.2, ry: 0.1 };
const box: HotspotArea = { shape: "rect", x: 0.1, y: 0.6, w: 0.2, h: 0.2 };
const triangle: HotspotArea = { shape: "polygon", points: [[0.6, 0.6], [0.9, 0.6], [0.75, 0.9]] };

const spots: HotspotSpot[] = [
  { label: "Forehead", areas: [forehead], why: "The scan starts there." },
  { label: "Left hand", areas: [box, triangle] },
];

describe("inArea", () => {
  it("counts a point inside an oval or on its line, and nothing outside it however close", () => {
    expect(inArea(forehead, [0.5, 0.3])).toBe(true);
    expect(inArea(forehead, [0.7, 0.3])).toBe(true);
    expect(inArea(forehead, [0.5, 0.2])).toBe(true);
    expect(inArea(forehead, [0.7001, 0.3])).toBe(false);
    expect(inArea(forehead, [0.5, 0.1999])).toBe(false);
  });

  it("counts a box's edges and corners, and nothing past them", () => {
    expect(inArea(box, [0.1, 0.6])).toBe(true);
    expect(inArea(box, [0.3, 0.8])).toBe(true);
    expect(inArea(box, [0.2, 0.7])).toBe(true);
    expect(inArea(box, [0.0999, 0.7])).toBe(false);
    expect(inArea(box, [0.2, 0.8001])).toBe(false);
  });

  it("counts a free outline's inside, its edges and its corners", () => {
    expect(inArea(triangle, [0.75, 0.7])).toBe(true);
    expect(inArea(triangle, [0.75, 0.6])).toBe(true);
    expect(inArea(triangle, [0.9, 0.6])).toBe(true);
    expect(inArea(triangle, [0.675, 0.75])).toBe(true);
    expect(inArea(triangle, [0.62, 0.85])).toBe(false);
    expect(inArea(triangle, [0.75, 0.5999])).toBe(false);
  });
});

describe("grading as the screen draws it", () => {
  it("finds a place when a mark lands on any of its areas", () => {
    expect(spotAt(spots, [0.5, 0.3])).toBe(0);
    expect(spotAt(spots, [0.8, 0.65])).toBe(1);
    expect(spotAt(spots, [0.05, 0.05])).toBeNull();
    expect(foundBy(spots, [[0.8, 0.65], [0.05, 0.05]])).toEqual([null, 1]);
    expect(foundBy(spots, [[0.5, 0.3], [0.2, 0.7]])).toEqual([1, 2]);
    expect(markStates(spots, [[0.5, 0.3], [0.05, 0.05]])).toEqual(["right", "wrong"]);
  });

  it("counts two marks on one place as that place found once", () => {
    expect(foundBy(spots, [[0.5, 0.3], [0.55, 0.3]])).toEqual([1, null]);
    expect(markStates(spots, [[0.5, 0.3], [0.55, 0.3]])).toEqual(["right", "wrong"]);
    expect(sameAs(spots, [[0.5, 0.3], [0.55, 0.3]])).toEqual([null, 1]);
    expect(sameAs(spots, [[0.5, 0.3], [0.05, 0.05]])).toEqual([null, null]);
  });
});

describe("startPointer", () => {
  it("starts on the one mark of a one-place question, and in the middle while it has none", () => {
    expect(startPointer([[0.2, 0.3]])).toEqual([0.2, 0.3]);
    expect(startPointer([null])).toEqual([0.5, 0.5]);
  });

  it("with several places, starts off every placed mark, so Enter places a mark and picks none up", () => {
    expect(startPointer([[0.2, 0.3], null])).toEqual([0.5, 0.5]);
    const marks = [[0.5, 0.5], [0.51, 0.5], null] as const;
    const start = startPointer(marks);
    expect(start).toEqual([0.52, 0.5]);
    expect(markAtPoint(marks, start)).toBeNull();
    expect(tapMarks(marks, start, markAtPoint(marks, start))).toEqual([[0.5, 0.5], [0.51, 0.5], [0.52, 0.5]]);
  });
});

describe("tapMarks", () => {
  it("moves the one mark of a one-place question", () => {
    expect(tapMarks([null], [0.2, 0.2], null)).toEqual([[0.2, 0.2]]);
    expect(tapMarks([[0.2, 0.2]], [0.4, 0.4], 0)).toEqual([[0.4, 0.4]]);
  });

  it("fills the first empty slot, picks a mark up, and stops when every place has a mark", () => {
    const one = tapMarks([null, null], [0.1, 0.1], null);
    expect(one).toEqual([[0.1, 0.1], null]);
    const two = tapMarks(one ?? [], [0.2, 0.2], null);
    expect(two).toEqual([[0.1, 0.1], [0.2, 0.2]]);
    expect(tapMarks(two ?? [], [0.3, 0.3], null)).toBeNull();
    const picked = tapMarks(two ?? [], [0.1, 0.1], 0);
    expect(picked).toEqual([null, [0.2, 0.2]]);
    expect(tapMarks(picked ?? [], [0.5, 0.5], null)).toEqual([[0.5, 0.5], [0.2, 0.2]]);
  });
});

describe("reading a hot spot question", () => {
  const body = {
    picture: { svg: SVG, alt: "A grey box", credit: " Drawn for this set " },
    spots: [{ label: "Top", areas: [{ shape: "rect", x: 0, y: 0, w: 1, h: 0.5 }], why: "It is on top." }],
  };

  it("draws SVG markup through a data URL and keeps the credit", () => {
    const read = readHotspotBody(body);
    expect(read?.picture.url.startsWith("data:image/svg+xml;charset=utf-8,")).toBe(true);
    expect(read?.picture.alt).toBe("A grey box");
    expect(read?.picture.credit).toBe("Drawn for this set");
    expect(read?.spots[0]?.why).toBe("It is on top.");
  });

  it("refuses a body it cannot draw", () => {
    expect(readHotspotBody({ ...body, spots: [] })).toBeNull();
    expect(readHotspotBody({ ...body, picture: { src: "https://example.com/a.png", alt: "x" } })).toBeNull();
    expect(readHotspotBody({ ...body, spots: [{ label: "Top", areas: [{ shape: "star" }] }] })).toBeNull();
    expect(pictureUrl({ src: "data:image/png;base64,AAAA" })).toBe("data:image/png;base64,AAAA");
    expect(pictureUrl({ src: "data:text/html;base64,AAAA" })).toBeNull();
  });
});

describe("a hot spot answer", () => {
  const question: Question = { type: "hotspot", picture: { url: "data:image/png;base64,AAAA", alt: "Face", credit: null }, spots };

  it("starts with one empty slot per place and is sent only with every slot filled", () => {
    const draft = initialDraft(question, makeLayout(question));
    expect(draft).toEqual({ type: "hotspot", marks: [null, null] });
    expect(toResponse(draft)).toBeNull();
    expect(toResponse({ type: "hotspot", marks: [[0.5, 0.3], null] })).toBeNull();
    expect(toResponse({ type: "hotspot", marks: [[0.5, 0.3], [0.2, 0.7]] })).toEqual({ type: "hotspot", marks: [[0.5, 0.3], [0.2, 0.7]] });
  });

  it("reads a saved answer back into its slots as the server grades it, and refuses one that does not fit", () => {
    expect(readLayout(question, null)).toEqual({ kind: "plain" });
    expect(draftFromResponse(question, { type: "hotspot", marks: [[0.5, 0.3], [0.2, 0.7]] })).toEqual({ type: "hotspot", marks: [[0.5, 0.3], [0.2, 0.7]] });
    expect(draftFromResponse(question, { type: "hotspot", marks: [[0.5, 0.3]] })).toEqual({ type: "hotspot", marks: [[0.5, 0.3], null] });
    // Only as many marks count as there are places, the first placed.
    expect(draftFromResponse(question, { type: "hotspot", marks: [[0.5, 0.3], [0.2, 0.7], [0.1, 0.1]] })).toEqual({ type: "hotspot", marks: [[0.5, 0.3], [0.2, 0.7]] });
    // A mark off the picture is kept, to be named as a miss; the picture leaves it out.
    expect(draftFromResponse(question, { type: "hotspot", marks: [[1.5, 0.3]] })).toEqual({ type: "hotspot", marks: [[1.5, 0.3], null] });
    expect(onPicture([1.5, 0.3])).toBe(false);
    expect(onPicture([1, 0])).toBe(true);
    expect(draftFromResponse(question, { type: "hotspot", marks: [["0.5", 0.3]] })).toBeNull();
    expect(draftFromResponse(question, { type: "hotspot", marks: "none" })).toBeNull();
    expect(draftFromResponse(question, { type: "single", choice: 0 })).toBeNull();
  });
});

describe("words", () => {
  it("says where a mark is and how many are placed", () => {
    expect(positionText([0.643, 0.587])).toBe("64% across, 59% down");
    expect(marksLine([null])).toBe("Tap the picture to place your mark.");
    expect(marksLine([[0.1, 0.1]])).toBe("Mark placed. Tap to move it.");
    expect(marksLine([null, null])).toBe("Tap the picture to place 2 marks.");
    expect(marksLine([[0.1, 0.1], null])).toBe("1 of 2 marks placed");
    expect(marksLine([[0.1, 0.1], [0.2, 0.2]])).toBe("2 of 2 marks placed. Tap a mark to pick it up.");
  });
});

describe("the zoom viewer", () => {
  it("fits the picture inside the screen", () => {
    expect(fitSize(400, 800, 2)).toEqual({ width: 400, height: 200 });
    expect(fitSize(800, 300, 2)).toEqual({ width: 600, height: 300 });
  });

  it("keeps a small picture centered and a large one from leaving the screen", () => {
    const port = { width: 400, height: 800 };
    const fit = { width: 400, height: 200 };
    expect(clampView({ scale: 1, x: 50, y: 50 }, port, fit)).toEqual({ scale: 1, x: 0, y: 0 });
    // Twice as large: 800 wide on a 400 screen, so it moves at most 400 to the left and not right at all.
    expect(clampView({ scale: 2, x: 100, y: 0 }, port, fit)).toEqual({ scale: 2, x: 0, y: -100 });
    expect(clampView({ scale: 2, x: -1000, y: 0 }, port, fit)).toEqual({ scale: 2, x: -400, y: -100 });
  });
});

describe("the server's scoring cases", () => {
  it.each(SCORE_CASES.map((item) => [item.name, item] as const))("%s: the picture shows as found exactly the places the server counts", (_name, item) => {
    const body = readHotspotBody(item.question);
    expect(body).not.toBeNull();
    if (!body) return;
    const question: Question = { type: "hotspot", ...body };
    const draft = draftFromResponse(question, item.response);
    expect(draft?.type).toBe("hotspot");
    if (draft?.type !== "hotspot") return;
    const found = foundBy(question.spots, draft.marks).filter((mark) => mark !== null).length;
    expect(found).toBe(item.score.points);
    expect(question.spots.length).toBe(item.score.maxPoints);
  });
});
