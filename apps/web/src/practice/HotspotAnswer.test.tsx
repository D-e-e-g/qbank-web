import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { HotspotBody, HotspotMarks } from "./hotspot";
import { HotspotAnswer } from "./HotspotAnswer";

const question: HotspotBody = {
  picture: { url: "data:image/png;base64,AAAA", alt: "Line drawing of a face", credit: "Drawn for this set" },
  spots: [
    { label: "Temple, left of the picture", areas: [{ shape: "ellipse", x: 0.2, y: 0.4, rx: 0.06, ry: 0.06 }], why: "The temporal artery runs over the temple." },
    { label: "Temple, right of the picture", areas: [{ shape: "ellipse", x: 0.8, y: 0.4, rx: 0.06, ry: 0.06 }], why: "The same artery on the other side." },
  ],
};

function render(marks: HotspotMarks, revealed: boolean, body: HotspotBody = question): string {
  return renderToStaticMarkup(<HotspotAnswer question={body} marks={marks} revealed={revealed} onMarks={() => undefined} />);
}

/** The visible words of the markup, one space between pieces. */
function words(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

describe("the hot spot answer area", () => {
  it("while answering, says how many marks are placed and offers Zoom in and Clear marks", () => {
    const html = render([[0.2, 0.4], null], false);
    expect(words(html)).toContain("1 of 2 marks placed");
    expect(words(html)).toContain("Clear marks");
    expect(words(html)).toContain("Zoom in");
    expect(words(html)).toContain("Drawn for this set");
    expect(html).toContain('role="application"');
    expect(html).not.toContain("segment-note");
  });

  it("after checking, names each place: found by a mark, the mark on nothing, and the one missed", () => {
    const html = render([[0.2, 0.4], [0.5, 0.9]], true);
    const text = words(html);
    expect(text).toContain("Your mark, right");
    expect(text).toContain("Your mark, not right");
    expect(text).toContain("A right place you missed");
    expect(text.indexOf("Temple, left of the picture Mark 1 - Correct The temporal artery runs over the temple.")).toBeGreaterThan(-1);
    expect(text.indexOf("Mark 2 Not on a right place")).toBeGreaterThan(text.indexOf("Mark 1 - Correct"));
    expect(text.indexOf("Temple, right of the picture Missed The same artery on the other side.")).toBeGreaterThan(text.indexOf("Mark 2 Not on a right place"));
    expect(html).toContain("hotspot-mark-right");
    expect(html).toContain("hotspot-mark-wrong");
    expect(html).toContain('role="img"');
    expect(text).not.toContain("Zoom in");
  });

  it("after checking, shows a second mark on a place already found as earning nothing", () => {
    const html = render([[0.2, 0.4], [0.21, 0.4]], true);
    const text = words(html);
    expect(html.match(/hotspot-mark-right/g)).toHaveLength(1);
    expect(html.match(/hotspot-mark-wrong/g)).toHaveLength(1);
    expect(text).toContain("Your mark, not right");
    expect(text).toContain("Temple, left of the picture Mark 1 - Correct");
    expect(text).toContain("Mark 2 Same place as mark 1, no extra point");
    expect(text).not.toContain("Not on a right place");
    expect(text).toContain("Temple, right of the picture Missed");
  });

  it("with one place, says Your mark and The right place", () => {
    const one: HotspotBody = { picture: question.picture, spots: [question.spots[0] ?? { label: "", areas: [] }] };
    const right = words(render([[0.2, 0.4]], true, one));
    expect(right).toContain("Your mark The right place");
    expect(right).toContain("Your mark - Correct");
    const wrong = words(render([[0.9, 0.9]], true, one));
    expect(wrong).toContain("Temple, left of the picture Missed");
    expect(wrong).not.toContain("Not on a right place");
  });

  it("for a question never answered, shows every place as missed", () => {
    const text = words(render([null, null], true));
    expect(text).toContain("A right place you missed");
    expect(text).not.toContain("Your mark");
    expect(text.match(/Missed/g)).toHaveLength(2);
  });
});
