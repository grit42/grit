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

import { MAX_FACET_COLUMNS, titledPanel } from "../utils";

/** What one more row costs: its panel titles and x labels, in px. */
const ROW_COST = 48;
/** What one more column costs: its y labels, in px. */
const COLUMN_COST = 40;
/** A new shape must beat the current one by this much, so it doesn't flip. */
const GAIN = 1.1;

/** The columns whose panels have the longest shorter side in this room. */
export const facetColumns = (
  facets: number,
  { width, height }: { width: number; height: number },
  current: number,
): number => {
  const shorter = (columns: number) => {
    const rows = Math.ceil(facets / columns);
    return Math.min(
      (width - (columns - 1) * COLUMN_COST) / columns,
      (height - (rows - 1) * ROW_COST) / rows,
    );
  };
  let best = current;
  const most = Math.min(facets, MAX_FACET_COLUMNS);
  for (let columns = 1; columns <= most; columns++) {
    if (shorter(columns) > shorter(best) * GAIN) best = columns;
  }
  return best;
};

/** Of titles that collide, the one nearest the middle of the grid stays. */
export const keptTitle = (titles: number) => Math.floor((titles - 1) / 2);

type Relayout = (gd: HTMLElement, update: Record<string, unknown>) => unknown;

interface Title {
  text?: string;
}

interface DrawnLayout {
  grid?: { pattern?: string; columns?: number };
  _size?: { w: number; h: number };
}

const textOf = (title: unknown) =>
  typeof title === "string" ? title : (title as Title | undefined)?.text;

const axisName = (along: "x" | "y", panel: number) =>
  `${along}axis${panel === 0 ? "" : panel + 1}`;

const layoutsOf = (gd: HTMLElement) => ({
  drawn: (gd as unknown as { _fullLayout?: DrawnLayout })._fullLayout,
  input:
    (gd as unknown as { layout?: Record<string, { title?: unknown }> })
      .layout ?? {},
});

/** The title the figure gives its axes along x or y, from any panel. */
const titleOf = (gd: HTMLElement, along: "x" | "y", facets: number) => {
  const { input } = layoutsOf(gd);
  for (let panel = 0; panel < facets; panel++) {
    const title = input[axisName(along, panel)]?.title;
    if (textOf(title))
      return typeof title === "string" ? { text: title } : (title as Title);
  }
  return undefined;
};

/**
 * Run after every draw; changes the drawn layout only, never the figure's.
 * Reshapes the grid grit composed to the room the figure has, and puts the
 * axis titles back on the outer panels.
 */
export const fitFacetGrid = async (
  gd: HTMLElement,
  relayout: Relayout,
  facets: number,
): Promise<void> => {
  const { drawn, input } = layoutsOf(gd);
  const grid = drawn?.grid;
  if (facets < 2 || grid?.pattern !== "independent" || !drawn?._size) return;

  const current = grid.columns ?? facets;
  const columns = facetColumns(
    facets,
    { width: drawn._size.w, height: drawn._size.h },
    current,
  );
  const update: Record<string, unknown> = {};
  if (columns !== current) {
    update["grid.columns"] = columns;
    update["grid.rows"] = Math.ceil(facets / columns);
  }
  for (const along of ["x", "y"] as const) {
    const title = titleOf(gd, along, facets);
    if (!title) continue;
    for (let panel = 0; panel < facets; panel++) {
      const name = axisName(along, panel);
      const outer = titledPanel(along, panel, columns, facets);
      if (outer === !!textOf(input[name]?.title)) continue;
      update[`${name}.title`] = { ...title, text: outer ? title.text : "" };
    }
  }
  if (Object.keys(update).length) await relayout(gd, update);
};

const meet = (a: DOMRect, b: DOMRect) =>
  a.left < b.right - 1 &&
  b.left < a.right - 1 &&
  a.top < b.bottom - 1 &&
  b.top < a.bottom - 1;

/** A title repeated on each row or column, longer than the row or column. */
export const oneOfCollidingTitles = async (
  gd: HTMLElement,
  relayout: Relayout,
  facets: number,
): Promise<void> => {
  const { input } = layoutsOf(gd);
  const update: Record<string, unknown> = {};
  for (const along of ["x", "y"] as const) {
    const titled: { name: string; box: DOMRect }[] = [];
    for (let panel = 0; panel < facets; panel++) {
      const name = axisName(along, panel);
      const id = `${along}${panel === 0 ? "" : panel + 1}title`;
      const text = gd.querySelector(`.infolayer text.${id}`);
      if (textOf(input[name]?.title) && text)
        titled.push({ name, box: text.getBoundingClientRect() });
    }
    const collide = titled.some(({ box }, i) =>
      titled.slice(i + 1).some((other) => meet(box, other.box)),
    );
    if (!collide) continue;
    const kept = keptTitle(titled.length);
    titled.forEach(({ name }, i) => {
      if (i !== kept) update[`${name}.title.text`] = "";
    });
  }
  if (Object.keys(update).length) await relayout(gd, update);
};
