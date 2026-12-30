import { describe, expect, it } from "vitest";
import { dateSpan } from "./when";

// Settings lists each semester with its dates in one line.
describe("dateSpan", () => {
  it("writes the year once when both days are in it, and twice across a new year", () => {
    expect(dateSpan("2026-08-24", "2026-12-11", "en-US")).toBe("Aug 24 to Dec 11, 2026");
    expect(dateSpan("2026-08-24", "2027-01-08", "en-US")).toBe("Aug 24, 2026 to Jan 8, 2027");
  });

  it("says the one day it has, or that there are none", () => {
    expect(dateSpan("2027-01-01", null, "en-US")).toBe("Starts Jan 1, 2027");
    expect(dateSpan(null, "2026-12-31", "en-US")).toBe("Ends Dec 31, 2026");
    expect(dateSpan(null, null, "en-US")).toBe("No dates yet");
  });
});
