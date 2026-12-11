import { describe, expect, it } from "vitest";

import findShadeIndex from "./source-shade";

describe("findShadeIndex", () => {
  it.each([
    ["Oak Dermatology", 0],
    ["Harbor Laboratory", 1],
    ["Maple Dental", 2],
    ["Pine Family Clinic", 3],
    ["Westside Primary Care", 4],
    ["Cedar Urgent Care", 5],
  ])("gives %s its own shade on the first page", (source, index) => {
    expect(findShadeIndex(source)).toBe(index);
  });

  it("gives a source the first page does not name the same one of the six shades every time", () => {
    const index = findShadeIndex("Birch Eye Center");

    expect(index).toBe(findShadeIndex("Birch Eye Center"));
    expect(Number.isInteger(index)).toBe(true);
    expect(index).toBeGreaterThanOrEqual(0);
    expect(index).toBeLessThan(6);
  });
});
