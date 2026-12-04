import { describe, expect, test } from "vitest";
import { facetColumns, keptTitle } from "../lib/PlotBase/facetGrid";
import { buildFacetGrid } from "../lib/utils";

describe("facetColumns", () => {
  const wide = { width: 900, height: 330 };
  const square = { width: 650, height: 380 };

  test("a wide figure lays four panels in one row", () => {
    expect(facetColumns(4, wide, buildFacetGrid(4).columns)).toBe(4);
  });

  test("a squarer figure keeps them two by two", () => {
    expect(facetColumns(4, square, buildFacetGrid(4).columns)).toBe(2);
  });

  test("two panels stay side by side", () => {
    expect(facetColumns(2, wide, 2)).toBe(2);
    expect(facetColumns(2, square, 2)).toBe(2);
  });

  test("a tall figure stacks them", () => {
    expect(facetColumns(2, { width: 300, height: 800 }, 2)).toBe(1);
  });

  test("never more than four columns", () => {
    expect(facetColumns(12, { width: 4000, height: 200 }, 4)).toBe(4);
  });

  test("keeps the shape when another is barely better", () => {
    // Two columns: 230 px panels; one: 229 px. Not worth a flip.
    expect(facetColumns(2, { width: 500, height: 506 }, 2)).toBe(2);
    expect(facetColumns(2, { width: 500, height: 506 }, 1)).toBe(1);
  });
});

describe("keptTitle", () => {
  test("the middle one of an odd count, the first of two", () => {
    expect(keptTitle(3)).toBe(1);
    expect(keptTitle(2)).toBe(0);
  });
});
