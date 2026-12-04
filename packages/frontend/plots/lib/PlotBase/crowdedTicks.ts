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
}

interface InputAxis {
  tickvals?: unknown;
  ticktext?: unknown;
  showticklabels?: unknown;
}

type Relayout = (gd: HTMLElement, update: Record<string, unknown>) => unknown;

export interface HiddenLabels {
  axis: "x" | "y";
  count: number;
}

/** The figure's own labels, kept before a fit first changes them. */
const originals = new WeakMap<InputAxis, InputAxis>();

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
      });
      continue;
    }
    if (!same(input.ticktext, kept.ticktext))
      update[`${name}.ticktext`] = kept.ticktext ?? null;
    if (!same(input.showticklabels, kept.showticklabels))
      update[`${name}.showticklabels`] = kept.showticklabels ?? null;
  }
  if (Object.keys(update).length) await relayout(gd, update);
};

/** Each change moves the other axes; check them all again, this often. */
const MAX_PASSES = 4;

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
      }
    }
    if (!changed) break;
  }
  return (["x", "y"] as const)
    .filter((axis) => hidden[axis].size > 0)
    .map((axis) => ({ axis, count: hidden[axis].size }));
};
