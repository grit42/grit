import { describe, expect, test } from "vitest";
import {
  coarserStep,
  cornerReach,
  keptLength,
  LOG_STEPS,
  logLabelsAt,
  namesCategories,
  neighboursOverlap,
  quadsOverlap,
  shortened,
  type Point,
} from "../lib/PlotBase/crowdedTicks";

/** A w×h rectangle at (x, y), turned by `degrees` about its corner. */
const rect = (x: number, y: number, w: number, h: number, degrees = 0) => {
  const a = (degrees * Math.PI) / 180;
  return [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
  ].map(([dx, dy]) => ({
    x: x + dx! * Math.cos(a) - dy! * Math.sin(a),
    y: y + dx! * Math.sin(a) + dy! * Math.cos(a),
  })) as Point[];
};

describe("logLabelsAt", () => {
  const tickvals = [10, 20, 30, 40, 50, 60, 70, 100];
  const ticktext = [
    "10¹",
    "2×10¹",
    "3×10¹",
    "4×10¹",
    "5×10¹",
    "6×10¹",
    "7×10¹",
    "10²",
  ];

  test("keeps 1, 2 and 5 and blanks the rest", () => {
    expect(logLabelsAt(tickvals, ticktext, LOG_STEPS[0]!)).toEqual([
      "10¹",
      "2×10¹",
      "",
      "",
      "5×10¹",
      "",
      "",
      "10²",
    ]);
  });

  test("then only the decades", () => {
    expect(logLabelsAt(tickvals, ticktext, LOG_STEPS[1]!)).toEqual([
      "10¹",
      "",
      "",
      "",
      "",
      "",
      "",
      "10²",
    ]);
  });

  test("reads mantissas below 1 and with float error", () => {
    expect(
      logLabelsAt([0.002, 0.005, 0.03], ["a", "b", "c"], [1, 2, 5]),
    ).toEqual(["a", "b", ""]);
    expect(logLabelsAt([3 * 0.1], ["x"], [3])).toEqual(["x"]);
  });
});

describe("quadsOverlap", () => {
  test("apart and overlapping rectangles", () => {
    expect(quadsOverlap(rect(0, 0, 10, 10), rect(20, 0, 10, 10))).toBe(false);
    expect(quadsOverlap(rect(0, 0, 10, 10), rect(5, 5, 10, 10))).toBe(true);
  });

  test("overlapping by under a pixel reads as apart", () => {
    expect(quadsOverlap(rect(0, 0, 10, 10), rect(9.2, 0, 10, 10))).toBe(false);
    expect(quadsOverlap(rect(0, 0, 10, 10), rect(8.5, 0, 10, 10))).toBe(true);
  });

  test("turned rectangles whose boxes meet but whose sides don't", () => {
    // Parallel at 45°, 12 px apart along x: bounding boxes overlap, they don't.
    expect(quadsOverlap(rect(0, 0, 40, 6, 45), rect(12, 0, 40, 6, 45))).toBe(
      false,
    );
  });
});

describe("neighboursOverlap", () => {
  test("only labels side by side along the axis are compared", () => {
    const apart = [rect(0, 0, 8, 10), rect(10, 0, 8, 10), rect(20, 0, 8, 10)];
    expect(neighboursOverlap(apart, "x")).toBe(false);
    const crowded = [rect(0, 0, 12, 10), rect(10, 0, 12, 10)];
    expect(neighboursOverlap(crowded, "x")).toBe(true);
  });

  test("sorts by position, whatever the drawing order", () => {
    const shuffled = [
      rect(20, 0, 8, 10),
      rect(0, 0, 8, 10),
      rect(10, 0, 8, 10),
    ];
    expect(neighboursOverlap(shuffled, "x")).toBe(false);
  });
});

describe("namesCategories", () => {
  const linear = { _id: "x", type: "linear" };

  test("a category axis", () => {
    expect(namesCategories({ _id: "x", type: "category" }, [], [])).toBe(true);
  });

  test("text ticks on a linear axis, as bars and boxes place them", () => {
    expect(namesCategories(linear, [0, 1], ["Site 02", "Site 03"])).toBe(true);
  });

  test("categories named by numbers sit at other values", () => {
    expect(namesCategories(linear, [0, 1, 2], ["2018", "2019", "2020"])).toBe(
      true,
    );
    expect(namesCategories(linear, [0, 1], ["0", "10"])).toBe(true);
  });

  test("a numeric scale's labels read as their values", () => {
    expect(namesCategories(linear, [0, 0.5, 1], ["0", "0.5", "1"])).toBe(false);
  });

  test("Plotly's own ticks", () => {
    expect(namesCategories(linear, undefined, undefined)).toBe(false);
  });
});

describe("cornerReach", () => {
  // A y label centred on the panel's bottom edge at y = 100.
  const zero = rect(-14, 93, 10, 14);

  test("how far a y label reaches past the top of an x label it meets", () => {
    const first = rect(-8, 103, 16, 14);
    expect(cornerReach([first], [zero])).toBe(4);
  });

  test("nothing when they don't meet", () => {
    const apart = rect(0, 103, 16, 14);
    expect(cornerReach([apart], [zero])).toBe(0);
  });
});

describe("coarserStep", () => {
  test("1, 2, 5, 10, 20", () => {
    expect([1, 2, 5, 10].map(coarserStep)).toEqual([2, 5, 10, 20]);
  });

  test("below one and between steps", () => {
    expect(coarserStep(0.5)).toBe(1);
    expect(coarserStep(3)).toBe(5);
  });
});

describe("shortened", () => {
  test("cut to the length, the last character an ellipsis", () => {
    expect(shortened("VACUOLATION, CORTICAL", 12)).toBe("VACUOLATION\u2026");
  });

  test("drops a trailing space before the ellipsis", () => {
    expect(shortened("HEPATOCELLULAR HYPERTROPHY", 16)).toBe(
      "HEPATOCELLULAR\u2026",
    );
  });

  test("leaves a label that fits", () => {
    expect(shortened("LIVER", 5)).toBe("LIVER");
  });
});

describe("keptLength", () => {
  test("the share of the characters that fits the limit", () => {
    expect(keptLength(48, 320, 160)).toBe(24);
  });

  test("at least two, so a label keeps a letter", () => {
    expect(keptLength(10, 1000, 10)).toBe(2);
  });
});
