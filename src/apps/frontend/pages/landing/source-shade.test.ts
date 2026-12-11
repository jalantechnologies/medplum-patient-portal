import { describe, expect, it } from "vitest";

import shadeSource, { findShadeIndex } from "./source-shade";

describe("shadeSource", () => {
  it.each([
    ["Oak Dermatology", 0, "#000000"],
    ["Harbor Laboratory", 1, "#3A3A3A"],
    ["Maple Dental", 2, "#A6A6A6"],
    ["Pine Family Clinic", 3, "#6B6B6B"],
    ["Westside Primary Care", 4, "#D4D4D4"],
    ["Cedar Urgent Care", 5, "#FFFFFF"],
  ])("gives %s its own shade, as D10 draws it", (source, index, shade) => {
    expect(findShadeIndex(source)).toBe(index);
    expect(shadeSource(source)).toBe(shade);
  });

  it("gives a source D10 does not name the same one of the six shades every time", () => {
    const index = findShadeIndex("Birch Eye Center");

    expect(index).toBe(findShadeIndex("Birch Eye Center"));
    expect(Number.isInteger(index)).toBe(true);
    expect(index).toBeGreaterThanOrEqual(0);
    expect(index).toBeLessThan(6);
    expect(shadeSource("Birch Eye Center")).toMatch(/^#[0-9A-F]{6}$/);
  });
});
