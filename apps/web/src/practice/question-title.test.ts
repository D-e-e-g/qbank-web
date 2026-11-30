import { describe, expect, it } from "vitest";
import { questionTitle } from "./model";

const ask = "Which action comes first?";

describe("a question's title", () => {
  it("is its topic, else its stem, else its ask", () => {
    expect(questionTitle({ topic: "Sleep", stem: "A client naps late.", ask })).toBe("Sleep");
    expect(questionTitle({ topic: "", stem: "A client naps late.", ask })).toBe("A client naps late.");
    expect(questionTitle({ topic: "  ", stem: " \n ", ask })).toBe(ask);
  });

  it("is one line", () => {
    expect(questionTitle({ topic: "", stem: "  A client naps late.\n\nWhat   follows?\t", ask })).toBe("A client naps late. What follows?");
  });

  it("takes a title that comes alone, as a Review row's does", () => {
    expect(questionTitle({ topic: "Sleep" })).toBe("Sleep");
  });

  it("keeps 60 characters whole", () => {
    const line = `${"word ".repeat(11)}wordy`;
    expect(line).toHaveLength(60);
    expect(questionTitle({ topic: "", stem: line, ask })).toBe(line);
  });

  it("cuts a longer one at a word, with an ellipsis", () => {
    const stem = "A client who works nights says that sleep during the day is short and broken. The client asks what would help most.";
    expect(questionTitle({ topic: "", stem, ask })).toBe("A client who works nights says that sleep during the day is…");
  });

  it("keeps a word that ends at the limit", () => {
    const kept = `${"word ".repeat(11)}wordy`;
    expect(questionTitle({ topic: "", stem: `${kept} more`, ask })).toBe(`${kept}…`);
  });

  it("drops the word the limit falls in, and the punctuation left before it", () => {
    const kept = "word ".repeat(10).trim();
    expect(questionTitle({ topic: "", stem: `${kept}, unfinished`, ask })).toBe(`${kept}…`);
  });

  it("cuts a single long word at the limit, never inside a character", () => {
    expect(questionTitle({ topic: "", stem: "🩺".repeat(90), ask })).toBe(`${"🩺".repeat(60)}…`);
  });

  it("is empty only when the question has no text at all", () => {
    expect(questionTitle({ topic: "", stem: "", ask: " " })).toBe("");
  });
});
