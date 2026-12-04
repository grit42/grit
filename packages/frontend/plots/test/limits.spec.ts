import { describe, expect, test } from "vitest";
import {
  CONTROL_LIMITS,
  buildControlStats,
  controlLineSpecs,
  controlLineTraces,
} from "../lib/limits";
import type { ColorMap } from "../lib/colors";

const colorMap = {
  meanLine: "#000",
  oLine: "#ff0",
  wLine: "#f80",
  clLine: "#f00",
} as unknown as ColorMap;

const stats = buildControlStats([1, 2, 3, 4, 5], [9, 10, 10, 11, 12])!;

const traces = (showlegend: boolean) =>
  controlLineTraces({
    specs: controlLineSpecs(stats, colorMap, CONTROL_LIMITS),
    orientation: "h",
    range: [0, 6],
    opts: { showlegend },
  });

describe("the limit lines", () => {
  test("are the chosen limits' lines, in a fixed order", () => {
    const specs = controlLineSpecs(stats, colorMap, ["sd2", "mean"]);
    expect(specs.map((spec) => spec.key)).toEqual(["mean", "lwl", "uwl"]);
  });

  test("list each limit once, named as the settings name it", () => {
    const listed = traces(true).filter((trace) => trace.showlegend);
    expect(listed.map((trace) => trace.name)).toEqual([
      "Mean",
      "Median",
      "Mean ±1 SD",
      "Mean ±2 SD",
      "Mean ±3 SD",
    ]);
  });

  test("share an entry with their pair and their hover traces", () => {
    const sd2 = traces(true).filter((trace) => trace.name === "Mean ±2 SD");
    expect(sd2).toHaveLength(4);
    expect(new Set(sd2.map((trace) => trace.legendgroup)).size).toBe(1);
  });

  test("keep each line's own name in its hover", () => {
    const hovers = traces(true)
      .filter((trace) => trace.mode === "markers")
      .map((trace) => trace.hovertemplate);
    expect(hovers[6]).toContain("LCL -3σ");
    expect(hovers[7]).toContain("UCL +3σ");
  });

  test("are left out of the legend in a later panel", () => {
    expect(traces(false).some((trace) => trace.showlegend)).toBe(false);
  });
});
