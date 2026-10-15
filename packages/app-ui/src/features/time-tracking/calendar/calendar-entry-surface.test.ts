import { describe, expect, it } from "vite-plus/test";

import { createCalendarEntrySurface } from "./calendar-entry-surface.ts";

function layoutPiece(
  topPercent: number,
  heightPercent: number,
  leftPercent: number,
  widthPercent: number
) {
  return { topPercent, heightPercent, leftPercent, widthPercent };
}

describe("calendar entry surface", () => {
  it("joins both repeated occurrences without internal borders", () => {
    const surface = createCalendarEntrySurface([
      layoutPiece(0, 20, 0, 100),
      layoutPiece(20, 10, 0, 50),
      layoutPiece(20, 10, 50, 50),
      layoutPiece(30, 10, 0, 100),
    ]);

    expect(surface).toMatchObject({
      topPercent: 0,
      heightPercent: 40,
      leftPercent: 0,
      widthPercent: 100,
    });
    expect(surface.isRectangle).toBe(true);
    expect(surface.label).toStrictEqual({
      topPercent: 0,
      heightPercent: 100,
      leftPercent: 0,
      widthPercent: 100,
    });
    expect(surface.path.match(/M /gu)).toHaveLength(1);
    expect(surface.path).not.toContain("50,50");
    expect(surface.path).not.toContain("50,75");
  });

  it("keeps a step when only one repeated occurrence is occupied", () => {
    const surface = createCalendarEntrySurface([
      layoutPiece(0, 20, 0, 100),
      layoutPiece(20, 20, 0, 50),
    ]);

    expect(surface.path.match(/M /gu)).toHaveLength(1);
    expect(surface.path).toContain("50,50");
    expect(surface.path).toContain("50,100");
    expect(surface.path).not.toContain("100,100");
    expect(surface.isRectangle).toBe(false);
  });

  it("joins fractional percentage boundaries without tiny seams", () => {
    const hour = 100 / 24;

    const surface = createCalendarEntrySurface([
      layoutPiece(hour, hour, 0, 100),
      layoutPiece(hour * 2, hour, 0, 50),
      layoutPiece(hour * 2, hour, 50, 50),
      layoutPiece(hour * 3, hour / 2, 0, 100),
    ]);

    expect(surface.isRectangle).toBe(true);
    expect(surface.path.match(/M /gu)).toHaveLength(1);
  });

  it("leaves spring-forward gaps open", () => {
    const surface = createCalendarEntrySurface([
      layoutPiece(0, 10, 0, 100),
      layoutPiece(20, 10, 0, 100),
    ]);

    expect(
      surface.path
        .split(" Z")
        .filter(Boolean)
        .map((path) => path.trim())
    ).toStrictEqual([
      "M 0,0 L 100,0 L 100,33.333333 L 0,33.333333",
      "M 0,66.666667 L 100,66.666667 L 100,100 L 0,100",
    ]);
    expect(surface.isRectangle).toBe(false);
  });

  it("preserves gaps reserved for overlapping entries", () => {
    const surface = createCalendarEntrySurface([
      layoutPiece(0, 10, 0, 25),
      layoutPiece(0, 20, 75, 25),
    ]);

    expect(
      surface.path
        .split(" Z")
        .filter(Boolean)
        .map((path) => path.trim())
    ).toStrictEqual([
      "M 0,0 L 25,0 L 25,50 L 0,50",
      "M 75,0 L 100,0 L 100,100 L 75,100",
    ]);
    expect(surface.label).toStrictEqual({
      topPercent: 0,
      heightPercent: 100,
      leftPercent: 75,
      widthPercent: 25,
    });
  });

  it("rounds outer and inset corners with independent view-box radii", () => {
    const surface = createCalendarEntrySurface(
      [layoutPiece(0, 20, 0, 100), layoutPiece(20, 20, 0, 50)],
      2,
      { x: 2, y: 3 }
    );

    expect(surface.path.match(/ A /gu)).toHaveLength(6);
    expect(surface.path).toContain("A 2,3 0 0 1");
    expect(surface.path).toContain("A 2,3 0 0 0");
    expect(surface.path).toContain("50,50 A 2,3 0 0 0 48,53");
  });

  it("limits corner radii to fit short pieces without joining gaps", () => {
    const surface = createCalendarEntrySurface(
      [layoutPiece(0, 1, 0, 100), layoutPiece(20, 20, 0, 100)],
      0,
      { x: 6, y: 6 }
    );

    expect(surface.path.match(/M /gu)).toHaveLength(2);
    expect(surface.path).toContain("A 1.25,1.25");
    expect(surface.path).not.toMatch(/NaN|Infinity/u);
  });
});
