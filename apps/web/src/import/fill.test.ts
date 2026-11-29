import { describe, expect, it } from "vitest";
import { fileHotspots, startDraft, withQuestion, type FileHotspot } from "./fill";
import type { MarkDraft } from "./marking";

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>';

const file = {
  title: "Invented set",
  questions: [
    { id: "Q1", type: "single", stem: "A stem.", options: [{ t: "A", ok: true }, { t: "B" }] },
    {
      id: 2,
      type: "hotspot",
      topic: "Pulses",
      stem: "Kept as written.",
      ask: "Tap the two pulse points.",
      picture: { svg: SVG, alt: "A drawing", credit: "Drawn here", note: "kept" },
      spots: [
        { label: "Left", areas: [{ shape: "rect", x: 0.1, y: 0.1, w: 0.2, h: 0.2 }, { shape: "nonsense" }], why: "Why left." },
        { label: "Right", areas: [] },
      ],
      takeaway: "Kept too.",
    },
  ],
};

const draft: MarkDraft = {
  topic: "Pulses",
  ask: "Tap the two pulse points.",
  rationale: "",
  alt: "A drawing",
  credit: "",
  picture: { svg: SVG },
  places: [
    { label: "Left", why: "Why left.", areas: [{ shape: "rect", x: 0.1, y: 0.1, w: 0.2, h: 0.2 }] },
    { label: "Right", why: " ", areas: [{ shape: "ellipse", x: 0.7, y: 0.5, rx: 0.1, ry: 0.1 }] },
  ],
};

function opened(raw: string): FileHotspot {
  const question = fileHotspots(raw)[0];
  if (!question) throw new Error("no hot spot question");
  return question;
}

describe("a file's hot spot questions", () => {
  it("reads each one with its place in the file, its picture and the areas that can be drawn", () => {
    const [question, ...rest] = fileHotspots(JSON.stringify(file));
    expect(rest).toEqual([]);
    expect(question?.index).toBe(1);
    expect(question?.id).toBe("2");
    expect(question?.picture?.source).toEqual({ svg: SVG });
    expect(question?.picture?.url.startsWith("data:image/svg+xml;charset=utf-8,")).toBe(true);
    expect(question?.credit).toBe("Drawn here");
    expect(question?.places).toEqual([
      { label: "Left", why: "Why left.", areas: [{ shape: "rect", x: 0.1, y: 0.1, w: 0.2, h: 0.2 }] },
      { label: "Right", why: "", areas: [] },
    ]);
  });

  it("reads a file in a code fence, and one that is a bare list of questions, as the check does", () => {
    expect(fileHotspots("```json\n" + JSON.stringify(file) + "\n```")).toHaveLength(1);
    expect(fileHotspots(JSON.stringify(file.questions))[0]?.index).toBe(1);
    expect(fileHotspots("not json")).toEqual([]);
  });

  it("writes the marked places into that question and keeps everything else as written", () => {
    const raw = "```\n" + JSON.stringify(file) + "\n```";
    const written = JSON.parse(withQuestion(raw, opened(raw), draft) ?? "") as typeof file;
    expect(written.title).toBe("Invented set");
    expect(written.questions[0]).toEqual(file.questions[0]);
    const question = written.questions[1] as Record<string, unknown>;
    expect(question.stem).toBe("Kept as written.");
    expect(question.takeaway).toBe("Kept too.");
    expect(question.id).toBe(2);
    expect(question).not.toHaveProperty("rationale");
    // The credit was cleared in the tool, so it goes; the picture's own other fields stay.
    expect(question.picture).toEqual({ note: "kept", svg: SVG, alt: "A drawing" });
    expect(question.spots).toEqual([
      file.questions[1]?.spots?.[0],
      { label: "Right", areas: [{ shape: "ellipse", x: 0.7, y: 0.5, rx: 0.1, ry: 0.1 }] },
    ]);
  });

  it("swaps the picture's source for a new one, and writes into a bare list", () => {
    const raw = JSON.stringify(file.questions);
    const written = JSON.parse(withQuestion(raw, opened(raw), { ...draft, picture: { src: "data:image/png;base64,AAAA" } }) ?? "") as Record<string, unknown>[];
    expect(written[1]?.picture).toEqual({ note: "kept", src: "data:image/png;base64,AAAA", alt: "A drawing" });
    expect(withQuestion(JSON.stringify(file), { ...opened(raw), index: 7 }, draft)).toBeNull();
  });

  it("leaves the file exactly as written until the tool changes something", () => {
    const edgy = {
      questions: [
        {
          type: "hotspot",
          ask: "  Tap the place.  ",
          picture: { svg: SVG, alt: "A drawing " },
          spots: [{ label: "Edge", areas: [{ shape: "ellipse", x: 0.95, y: 0.5, rx: 0.1, ry: 0.1 }, { shape: "circle", r: 1 }], note: "kept" }],
        },
      ],
    };
    const raw = "```json\n" + JSON.stringify(edgy) + "\n```";
    const question = opened(raw);
    expect(withQuestion(raw, question, startDraft(question))).toBe(raw);
  });

  it("writes only the places the tool changed, keeping every other spot as the file wrote it", () => {
    const two = {
      questions: [
        {
          type: "hotspot",
          ask: "Tap both.",
          picture: { svg: SVG, alt: "A drawing" },
          spots: [
            { label: "Edge", areas: [{ shape: "ellipse", x: 0.95, y: 0.5, rx: 0.1, ry: 0.1 }, { shape: "circle", r: 1 }], note: "kept" },
            { label: "Middle", areas: [{ shape: "rect", x: 0.4, y: 0.4, w: 0.2, h: 0.2 }] },
          ],
        },
      ],
    };
    const raw = JSON.stringify(two);
    const question = opened(raw);
    const begin = startDraft(question);
    const places = begin.places.map((place, index) => (index === 1 ? { ...place, label: "Center" } : place));
    const written = JSON.parse(withQuestion(raw, question, { ...begin, places }) ?? "") as typeof two;
    expect(written.questions[0]?.spots).toEqual([two.questions[0]?.spots[0], { label: "Center", areas: [{ shape: "rect", x: 0.4, y: 0.4, w: 0.2, h: 0.2 }] }]);
    expect(written.questions[0]?.ask).toBe("Tap both.");
    expect(written.questions[0]?.picture).toEqual(two.questions[0]?.picture);
  });
});
