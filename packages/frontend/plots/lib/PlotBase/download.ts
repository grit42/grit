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

import type { Data, Layout, Margin } from "plotly.js";
import type { PlotExportFormat, PlotExportOptions } from "../types";

export const EXPORT_FORMATS: { label: string; value: PlotExportFormat }[] = [
  { label: "SVG", value: "svg" },
  { label: "PNG", value: "png" },
  { label: "JPEG", value: "jpeg" },
  { label: "WebP", value: "webp" },
];

const RASTER_FORMATS: PlotExportFormat[] = ["png", "jpeg", "webp"];

export const isRasterFormat = (format: PlotExportFormat) =>
  RASTER_FORMATS.includes(format);

export const EXPORT_SCALES: { label: string; value: number }[] = [
  { label: "1× (screen size)", value: 1 },
  { label: "2×", value: 2 },
  { label: "3×", value: 3 },
  { label: "4×", value: 4 },
];

export const DEFAULT_EXPORT_SCALE = 1;

export const sanitiseFilename = (name: string, fallback = "plot"): string => {
  const cleaned = name
    .replace(/%/g, "pct")
    .replace(/[/\\?*:|"<>]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/-{2,}/g, "-")
    .trim()
    .replace(/^[-.\s]+|[-.\s]+$/g, "");
  return cleaned.length > 0 ? cleaned.slice(0, 200) : fallback;
};

export const suggestedFilename = (
  options: PlotExportOptions | undefined,
  title: string | undefined,
): string => sanitiseFilename(options?.filename ?? title ?? "plot");

/**
 * Plotly's `downloadImage` options for a request.
 *
 * `width`/`height` are `null` on purpose — that is Plotly's documented way of
 * saying "use the graph's current size".
 */
export const buildDownloadRequest = ({
  format,
  filename,
  scale,
}: {
  format: PlotExportFormat;
  filename: string;
  scale?: number;
}) => ({
  format,
  filename: sanitiseFilename(filename),
  width: null,
  height: null,
  ...(scale !== undefined && isRasterFormat(format) ? { scale } : {}),
});

interface LegendTrace {
  name?: string;
  showlegend?: boolean;
  visible?: boolean | "legendonly";
}

interface Drawn {
  data?: Data[];
  layout?: Partial<Layout>;
  _fullLayout?: { width: number; height: number };
}

/** The screen hides a legend that has entries, as when a host draws one. */
export const hidesLegend = (graphDiv: HTMLElement | null) => {
  const { data = [], layout } = (graphDiv ?? {}) as Drawn;
  return (
    layout?.showlegend === false &&
    (data as LegendTrace[]).some(
      (trace) =>
        trace.showlegend !== false &&
        trace.visible !== false &&
        trace.name !== undefined,
    )
  );
};

/** A copy of the figure with its legend, beside the plot. */
export const withLegendShown = (
  data: Data[],
  layout: Partial<Layout>,
): { data: Data[]; layout: Partial<Layout> } => ({
  data: structuredClone(data),
  layout: {
    ...structuredClone(layout),
    showlegend: true,
    // Fixed margins leave no room; the plot narrows to fit the legend.
    margin: { ...layout.margin, autoexpand: true } as Partial<Margin>,
  },
});

/** Plotly's legend: its full height, and the plot height it may take. */
interface LegendSize {
  _height?: number;
  _maxHeight?: number;
}

/** A figure tall enough that its legend needn't scroll and lose entries. */
export const heightForLegend = (height: number, legend?: LegendSize) => {
  const over = (legend?._height ?? 0) - (legend?._maxHeight ?? Infinity);
  return over > 0 ? Math.ceil(height + over) : height;
};

type Plotly = (typeof import("plotly.js-cartesian-dist-min"))["default"];
type Figure = ReturnType<typeof withLegendShown>;

/** Draws a copy off screen to measure its legend. */
const fittedHeight = async (
  Plotly: Plotly,
  figure: Figure,
  width: number,
  height: number,
) => {
  const probe = document.createElement("div");
  probe.style.cssText = "position: fixed; left: -100000px; top: 0";
  document.body.append(probe);
  try {
    const { data, layout } = structuredClone(figure);
    await Plotly.newPlot(probe, data, { ...layout, width, height });
    const drawn = probe as unknown as {
      _fullLayout?: { legend?: LegendSize };
    };
    return heightForLegend(height, drawn._fullLayout?.legend);
  } finally {
    Plotly.purge(probe);
    probe.remove();
  }
};

export const downloadPlot = async (
  graphDiv: HTMLElement,
  request: ReturnType<typeof buildDownloadRequest>,
  { legend = false }: { legend?: boolean } = {},
): Promise<void> => {
  const { default: Plotly } = await import("plotly.js-cartesian-dist-min");
  const { data, layout, _fullLayout: drawn } = graphDiv as Drawn;
  if (!legend || !data || !layout || !drawn) {
    await Plotly.downloadImage(graphDiv, request);
    return;
  }
  // A figure, not the graph, so the screen keeps its own legend.
  const figure = withLegendShown(data, layout);
  const { width } = drawn;
  const height = await fittedHeight(Plotly, figure, width, drawn.height);
  await Plotly.downloadImage(figure as unknown as HTMLElement, {
    ...request,
    width,
    height,
  });
};
