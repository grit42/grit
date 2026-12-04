/**
 * Copyright 2025 grit42 A/S. <https://grit42.com/>
 *
 * This file is part of @grit42/plots.
 *
 * @grit42/plots is free software: you can redistribute it and/or modify it
 * under the terms of the GNU General Public License as published by the Free
 * Software Foundation, either version 3 of the License, or  any later version.
 *
 * @grit42/plots is distributed in the hope that it will be useful, but
 * WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY
 * or FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License for
 * more details.
 *
 * You should have received a copy of the GNU General Public License along with
 * @grit42/plots. If not, see <https://www.gnu.org/licenses/>.
 */

/** Lines across a panel at its mean, median and mean ±1, 2 or 3 SD. */
import type { Dash, ScatterData } from "plotly.js";
import type { ColorMap } from "./colors";
import { buildHoverTemplate } from "./hover";
import { statistics, zipFinite } from "./math";
import type { ControlLimit } from "./types";

export interface ControlStats {
  nSamples: number;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  mean: number;
  median: number;
  std: number;
  variance: number;
  lol: number;
  uol: number;
  lwl: number;
  uwl: number;
  lcl: number;
  ucl: number;
}

export interface ControlLineSpec {
  key: "mean" | "median" | "lol" | "uol" | "lcl" | "ucl" | "lwl" | "uwl";
  limit: ControlLimit;
  name: string;
  y: number;
  line: { dash: Dash; width: number; color: string };
}

export interface ControlLineTraceOptions {
  showlegend?: boolean;
  /** The line's value, as the figure writes numbers. */
  format?: string;
  xaxis?: string;
  yaxis?: string;
}

export const buildControlStats = (
  xSeries: number[],
  ySeries: number[],
): ControlStats | null => {
  const { x, y } = zipFinite(xSeries, ySeries);
  const xStats = statistics({ arr: x });
  const yStats = statistics({ arr: y });
  if (!xStats || !yStats) return null;

  return {
    nSamples: yStats.nSamples,
    xMin: xStats.minValue,
    xMax: xStats.maxValue,
    yMin: yStats.minValue,
    yMax: yStats.maxValue,
    mean: yStats.meanValue,
    median: yStats.medianValue,
    std: yStats.stdValue,
    variance: yStats.varianceValue,
    lol: yStats.lolValue,
    uol: yStats.uolValue,
    lwl: yStats.lwlValue,
    uwl: yStats.uwlValue,
    lcl: yStats.lclValue,
    ucl: yStats.uclValue,
  };
};

const CONTROL_LINE_WIDTH = 2.5;

type LineColor = "meanLine" | "oLine" | "wLine" | "clLine";

interface Limit {
  label: string;
  color: LineColor;
  dash: Dash;
  lines: [ControlLineSpec["key"], string][];
}

const LIMITS: Record<ControlLimit, Limit> = {
  mean: {
    label: "Mean",
    color: "meanLine",
    dash: "solid",
    lines: [["mean", "Mean"]],
  },
  median: {
    label: "Median",
    color: "meanLine",
    dash: "dot",
    lines: [["median", "Median"]],
  },
  sd1: {
    label: "Mean ±1 SD",
    color: "oLine",
    dash: "dot",
    lines: [
      ["lol", "LoL -1σ"],
      ["uol", "UoL +1σ"],
    ],
  },
  sd2: {
    label: "Mean ±2 SD",
    color: "wLine",
    dash: "dashdot",
    lines: [
      ["lwl", "LWL -2σ"],
      ["uwl", "UWL +2σ"],
    ],
  },
  sd3: {
    label: "Mean ±3 SD",
    color: "clLine",
    dash: "dash",
    lines: [
      ["lcl", "LCL -3σ"],
      ["ucl", "UCL +3σ"],
    ],
  },
};

export const CONTROL_LIMITS = Object.keys(LIMITS) as readonly ControlLimit[];

export const limitLabel = (limit: ControlLimit) => LIMITS[limit].label;

export const controlLineSpecs = (
  stats: ControlStats,
  colorMap: ColorMap,
  limits: readonly ControlLimit[],
): ControlLineSpec[] =>
  CONTROL_LIMITS.filter((limit) => limits.includes(limit)).flatMap((limit) => {
    const { color, dash, lines } = LIMITS[limit];
    return lines.map(([key, name]) => ({
      key,
      limit,
      name,
      y: stats[key],
      line: { color: colorMap[color], width: CONTROL_LINE_WIDTH, dash },
    }));
  });

export const controlLineTraces = ({
  specs,
  orientation,
  range,
  opts = {},
}: {
  specs: ControlLineSpec[];
  orientation: "h" | "v";
  range: [number, number];
  opts?: ControlLineTraceOptions;
}): Partial<ScatterData>[] => {
  const { showlegend = false, format = ".2f", xaxis = "x", yaxis = "y" } = opts;
  const isV = orientation === "v";

  const hover = (name: string) =>
    buildHoverTemplate([
      { value: name },
      { key: "Value", value: isV ? "%{x}" : "%{y}", format },
    ]);

  const CONTROL_LINE_HOVER_POINTS = 10;
  const [start, end] = range;
  const along = Array.from(
    { length: CONTROL_LINE_HOVER_POINTS },
    (_, i) => start + (i * (end - start)) / (CONTROL_LINE_HOVER_POINTS - 1),
  );

  // One legend entry per limit, as the settings name it; a ± pair is one.
  const listed = new Set<ControlLimit>();
  return specs.flatMap((s) => {
    const { limit } = s;
    const entry = { name: limitLabel(limit), legendgroup: `limit ${limit}` };
    const line: Partial<ScatterData> = {
      type: "scatter",
      mode: "lines",
      x: isV ? [s.y, s.y] : [start, end],
      y: isV ? [start, end] : [s.y, s.y],
      xaxis,
      yaxis,
      ...entry,
      showlegend: showlegend && !listed.has(limit),
      line: s.line,
      hoverinfo: "skip",
    };
    listed.add(limit);
    const hoverTrace: Partial<ScatterData> = {
      type: "scatter",
      mode: "markers",
      x: isV ? along.map(() => s.y) : along,
      y: isV ? along : along.map(() => s.y),
      xaxis,
      yaxis,
      ...entry,
      showlegend: false,
      marker: { size: 5, opacity: 0 },
      hovertemplate: hover(s.name),
    };
    return [line, hoverTrace];
  });
};

export const limitsOf = (
  def: { limits?: ControlLimit[] },
  fallback: readonly ControlLimit[] = [],
): ControlLimit[] => [...(def.limits ?? fallback)];
