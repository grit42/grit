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

// Tick labels that collide: a log axis labels fewer, a category axis none.

export interface Point {
  x: number;
  y: number;
}

/** Labels shown by a log axis that collides, tried in turn. */
export const LOG_STEPS = [[1, 2, 5], [1]];

/** Glyph bands overlapping by less than this many px still read as apart. */
const SLACK = 1;

/** A log axis's labels at these mantissas only; the rest go blank. */
export const logLabelsAt = (
  tickvals: readonly number[],
  ticktext: readonly string[],
  mantissas: readonly number[],
): string[] =>
  tickvals.map((value, i) => {
    const decade = 10 ** Math.floor(Math.log10(value) + 1e-9);
    return mantissas.includes(Math.round(value / decade))
      ? (ticktext[i] ?? "")
      : "";
  });

/** Separating axis test for two convex quadrilaterals. */
export const quadsOverlap = (a: Point[], b: Point[]): boolean =>
  ![a, b].some((shape) =>
    shape.some((p, i) => {
      const q = shape[(i + 1) % shape.length]!;
      const length = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      const normal = { x: (q.y - p.y) / length, y: (p.x - q.x) / length };
      const along = (points: Point[]) =>
        points.map((r) => r.x * normal.x + r.y * normal.y);
      const [pa, pb] = [along(a), along(b)];
      const depth = Math.min(
        Math.max(...pa) - Math.min(...pb),
        Math.max(...pb) - Math.min(...pa),
      );
      return depth <= SLACK;
    }),
  );

/** Whether any two labels side by side along the axis overlap. */
export const neighboursOverlap = (
  quads: Point[][],
  along: "x" | "y",
): boolean => {
  const centre = (quad: Point[]) =>
    quad.reduce((sum, point) => sum + point[along], 0) / quad.length;
  const sorted = [...quads].sort((a, b) => centre(a) - centre(b));
  return sorted.some((quad, i) => i > 0 && quadsOverlap(sorted[i - 1]!, quad));
};

/** Each label's glyph band as drawn; its box also spans the line gap. */
const quadsOf = (labels: SVGTextElement[]): Point[][] =>
  labels.flatMap((label) => {
    const box = label.getBBox();
    const matrix = label.getScreenCTM();
    if (!matrix || box.width === 0) return [];
    const top = box.y + box.height * 0.1;
    const bottom = box.y + box.height * 0.9;
    return [
      [
        [box.x, top],
        [box.x + box.width, top],
        [box.x + box.width, bottom],
        [box.x, bottom],
      ].map(([x, y]) => {
        const point = new DOMPoint(x, y).matrixTransform(matrix);
        return { x: point.x, y: point.y };
      }),
    ];
  });

interface DrawnAxis {
  _id: string;
  type?: string;
  /** The ticks Plotly drew; a category's `x` is its index. */
  _vals?: { x: number; text?: string }[];
  _categories?: string[];
}

interface InputAxis {
  tickvals?: unknown;
  ticktext?: unknown;
  showticklabels?: unknown;
  ticklabelstandoff?: unknown;
  tickmode?: unknown;
  dtick?: unknown;
  title?: { standoff?: unknown };
}

interface KeptAxis extends Omit<InputAxis, "title"> {
  titleStandoff?: unknown;
}

type Relayout = (gd: HTMLElement, update: Record<string, unknown>) => unknown;

export interface HiddenLabels {
  axis: "x" | "y";
  count: number;
  /** Cut short rather than hidden. */
  shortened?: true;
}

/** The figure's own labels, kept before a fit first changes them. */
const originals = new WeakMap<InputAxis, KeptAxis>();

const axesOf = (gd: HTMLElement) => {
  const full =
    (gd as unknown as { _fullLayout?: Record<string, unknown> })._fullLayout ??
    {};
  const input =
    (gd as unknown as { layout?: Record<string, InputAxis> }).layout ?? {};
  return Object.keys(full)
    .filter((name) => /^[xy]axis\d*$/.test(name) && input[name])
    .map((name) => ({
      name,
      along: name[0] as "x" | "y",
      drawn: full[name] as DrawnAxis,
      input: input[name]!,
    }));
};

const labelsOf = (gd: HTMLElement, id: string) =>
  [...gd.querySelectorAll<SVGTextElement>(`g.${id}tick > text`)].filter(
    (label) => label.textContent?.trim(),
  );

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

/** Puts back labels an earlier fit changed, so a larger figure shows them. */
export const restoreTicks = async (gd: HTMLElement, relayout: Relayout) => {
  const update: Record<string, unknown> = {};
  for (const { name, input } of axesOf(gd)) {
    const kept = originals.get(input);
    if (!kept) {
      originals.set(input, {
        ticktext: input.ticktext,
        showticklabels: input.showticklabels,
        ticklabelstandoff: input.ticklabelstandoff,
        dtick: input.dtick,
        tickmode: input.tickmode,
        tickvals: input.tickvals,
        titleStandoff: input.title?.standoff,
      });
      continue;
    }
    if (!same(input.title?.standoff, kept.titleStandoff))
      update[`${name}.title.standoff`] = kept.titleStandoff ?? null;
    for (const key of [
      "ticktext",
      "showticklabels",
      "ticklabelstandoff",
      "dtick",
      "tickmode",
      "tickvals",
    ] as const) {
      if (!same(input[key], kept[key]))
        update[`${name}.${key}`] = kept[key] ?? null;
    }
  }
  if (Object.keys(update).length) await relayout(gd, update);
};

/** Each change moves the other axes; check them all again, this often. */
const MAX_PASSES = 4;

/** The next step of 1, 2 or 5 times a power of ten. */
export const coarserStep = (step: number): number => {
  const decade = 10 ** Math.floor(Math.log10(step) + 1e-9);
  const next = [2, 5, 10].find((times) => times * decade > step * (1 + 1e-9));
  return next! * decade;
};

/** A category label may take this share of the figure across its axis. */
const LABEL_SHARE = 1 / 3;

/** The text in `keep` characters, the last an ellipsis. */
export const shortened = (text: string, keep: number): string =>
  text.length <= keep
    ? text
    : `${text.slice(0, Math.max(keep - 1, 1)).trimEnd()}\u2026`;

/** The characters that fit in `limit` px, from the label's drawn length. */
export const keptLength = (
  length: number,
  extent: number,
  limit: number,
): number => Math.max(2, Math.floor((length * limit) / extent));

/** A scale's label reads as its own value; a category's needn't, as "2018". */
const readsAs = (text: unknown, value: unknown) =>
  typeof text === "string" && text.trim() !== "" && +text === value;

/** Bars and boxes name their categories as text ticks on a linear axis. */
export const namesCategories = (
  drawn: DrawnAxis,
  tickvals: unknown,
  ticktext: unknown,
) =>
  drawn.type === "category" ||
  (Array.isArray(ticktext) &&
    ticktext.some(
      (text, i) =>
        !readsAs(text, Array.isArray(tickvals) ? tickvals[i] : undefined),
    ));

/** Run after every draw; changes the drawn layout only, never the figure's. */
export const thinCrowdedTicks = async (
  gd: HTMLElement,
  relayout: Relayout,
): Promise<HiddenLabels[]> => {
  const hidden = { x: new Set<string>(), y: new Set<string>() };
  const steps = new Map<string, number>();
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    let changed = false;
    for (const { name, along, drawn, input } of axesOf(gd)) {
      const labels = labelsOf(gd, drawn._id);
      if (!neighboursOverlap(quadsOf(labels), along)) continue;

      const tickvals = input.tickvals;
      const ticktext = originals.get(input)?.ticktext ?? input.ticktext;
      const step = steps.get(name) ?? 0;
      if (
        drawn.type === "log" &&
        Array.isArray(tickvals) &&
        Array.isArray(ticktext) &&
        step < LOG_STEPS.length
      ) {
        steps.set(name, step + 1);
        await relayout(gd, {
          [`${name}.ticktext`]: logLabelsAt(
            tickvals,
            ticktext,
            LOG_STEPS[step]!,
          ),
        });
        changed = true;
      } else if (namesCategories(drawn, tickvals, ticktext)) {
        for (const label of labels)
          hidden[along].add(label.textContent!.trim());
        await relayout(gd, { [`${name}.showticklabels`]: false });
        changed = true;
      } else if (
        drawn.type === "linear" &&
        input.tickmode === "linear" &&
        typeof input.dtick === "number"
      ) {
        // A fixed step, as counts take, labels every tick however short.
        await relayout(gd, { [`${name}.dtick`]: coarserStep(input.dtick) });
        changed = true;
      }
    }
    if (!changed) break;
  }
  return (["x", "y"] as const)
    .filter((axis) => hidden[axis].size > 0)
    .map((axis) => ({ axis, count: hidden[axis].size }));
};

/** How far y labels reach down past the top of x labels they meet, in px. */
export const cornerReach = (xLabels: Point[][], yLabels: Point[][]): number => {
  let reach = 0;
  for (const x of xLabels) {
    for (const y of yLabels) {
      if (!quadsOverlap(x, y)) continue;
      const bottom = Math.max(...y.map((point) => point.y));
      const top = Math.min(...x.map((point) => point.y));
      reach = Math.max(reach, bottom - top);
    }
  }
  return reach;
};

interface PlotAxis extends DrawnAxis {
  _name: string;
  side?: string;
}

interface DrawnPlots {
  _plots?: Record<string, { xaxis: PlotAxis; yaxis: PlotAxis }>;
}

/** The lowest y label and the first x label can meet at a panel's corner. */
export const clearCorners = async (gd: HTMLElement, relayout: Relayout) => {
  const plots =
    (gd as unknown as { _fullLayout?: DrawnPlots })._fullLayout?._plots ?? {};
  const input =
    (gd as unknown as { layout?: Record<string, InputAxis> }).layout ?? {};
  const update: Record<string, number> = {};
  for (const { xaxis, yaxis } of Object.values(plots)) {
    if (xaxis.side === "top") continue;
    const reach = cornerReach(
      quadsOf(labelsOf(gd, xaxis._id)),
      quadsOf(labelsOf(gd, yaxis._id)),
    );
    if (reach <= 0) continue;
    const key = `${xaxis._name}.ticklabelstandoff`;
    const now = Number(input[xaxis._name]?.ticklabelstandoff ?? 0);
    update[key] = Math.max(update[key] ?? 0, now + Math.ceil(reach) + SLACK);
  }
  if (Object.keys(update).length) await relayout(gd, update);
};

/** Category labels longer than a third of the figure end in an ellipsis. */
export const shortenLongLabels = async (
  gd: HTMLElement,
  relayout: Relayout,
): Promise<HiddenLabels[]> => {
  const figure =
    (gd as unknown as { _fullLayout?: { width?: number; height?: number } })
      ._fullLayout ?? {};
  const kept = new Map<string, Map<string, number>>();
  const counts = { x: new Set<string>(), y: new Set<string>() };
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    let changed = false;
    for (const { name, along, drawn, input } of axesOf(gd)) {
      const own = originals.get(input) ?? input;
      if (!namesCategories(drawn, own.tickvals, own.ticktext)) continue;
      const limit =
        ((along === "x" ? figure.height : figure.width) ?? 0) * LABEL_SHARE;
      const keep = kept.get(name) ?? new Map<string, number>();
      const originalOf = new Map(
        [...keep].map(([text, length]) => [shortened(text, length), text]),
      );
      let over = false;
      for (const label of labelsOf(gd, drawn._id)) {
        // Its length, not its extent: a later turn mustn't make it too long.
        const extent = label.getBBox().width;
        if (!limit || extent <= limit) continue;
        const shown = label.textContent!.trim();
        const text = originalOf.get(shown) ?? shown;
        keep.set(text, keptLength(shown.length, extent, limit));
        counts[along].add(text);
        over = true;
      }
      if (!over) continue;
      kept.set(name, keep);
      const cut = (text: unknown) =>
        typeof text === "string" && keep.has(text)
          ? shortened(text, keep.get(text)!)
          : text;
      if (Array.isArray(own.ticktext)) {
        await relayout(gd, { [`${name}.ticktext`]: own.ticktext.map(cut) });
      } else {
        // Plotly's own category ticks, which may skip some when crowded.
        const tickvals = Array.isArray(input.tickvals)
          ? input.tickvals
          : (drawn._vals ?? [])
              .map(({ x }) => drawn._categories?.[Math.round(x)])
              .filter((value) => value !== undefined);
        await relayout(gd, {
          [`${name}.tickmode`]: "array",
          [`${name}.tickvals`]: tickvals,
          [`${name}.ticktext`]: tickvals.map(cut),
        });
      }
      changed = true;
    }
    if (!changed) break;
  }
  return (["x", "y"] as const)
    .filter((axis) => counts[axis].size > 0)
    .map((axis) => ({ axis, count: counts[axis].size, shortened: true }));
};
