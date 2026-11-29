import { describe, expect, it } from "vitest";
import { hasViewBox, kb } from "./shrink";

describe("readying a picture", () => {
  it("keeps an SVG as markup only when its outermost <svg> has a viewBox, as the import check asks", () => {
    expect(hasViewBox('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect/></svg>')).toBe(true);
    expect(hasViewBox('<?xml version="1.0"?>\n<svg width="40" height="40"\n  viewBox = "0 0 40 40"></svg>')).toBe(true);
    // XML names are case-sensitive: another spelling is no viewBox, and the tool draws the SVG into a PNG.
    expect(hasViewBox('<svg width="40" height="40" viewbox="0 0 40 40"></svg>')).toBe(false);
    expect(hasViewBox('<SVG width="40" height="40" viewBox="0 0 40 40"></SVG>')).toBe(false);
    expect(hasViewBox('<svg width="40" height="40"><svg viewBox="0 0 1 1"/></svg>')).toBe(false);
    expect(hasViewBox('<svg data-viewbox="0 0 1 1"></svg>')).toBe(false);
    expect(hasViewBox("not a picture")).toBe(false);
  });

  it("says sizes in kilobytes rounded up, so a picture shown at 300 KB is never over", () => {
    expect(kb(300 * 1024)).toBe("300 KB");
    expect(kb(300 * 1024 - 1)).toBe("300 KB");
    expect(kb(1)).toBe("1 KB");
  });
});
