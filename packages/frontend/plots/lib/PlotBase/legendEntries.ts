/**
 * Copyright 2025 grit42 A/S. <https://grit42.com/>
 *
 * This file is part of @grit42/plots.
 *
 * @grit42/plots is free software: you can redistribute it and/or modify it
 * under the terms of the GNU General Public License as published by the Free
 * Software Foundation, either version 3 of the License, or (at your option) any
 * later version.
 *
 * @grit42/plots is distributed in the hope that it will be useful, but
 * WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY
 * or FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License for
 * more details.
 *
 * You should have received a copy of the GNU General Public License along with
 * @grit42/plots. If not, see <https://www.gnu.org/licenses/>.
 */

type Visible = boolean | "legendonly";

interface LegendTrace {
  name?: string;
  legendgroup?: string;
  showlegend?: boolean;
  visible?: Visible;
}

const entryOf = (trace: LegendTrace) =>
  JSON.stringify([trace.legendgroup, trace.name]);

/**
 * The traces left out of the legend that should follow the entry with their
 * group and name, as in other panels. Plotly's `toggleitem` hides only the
 * trace that was clicked.
 */
export const legendFollowers = (data: readonly LegendTrace[]) => {
  const entries = new Map<string, LegendTrace>();
  for (const trace of data) {
    const key = entryOf(trace);
    const listed = trace.showlegend !== false && trace.visible !== false;
    if (trace.legendgroup && listed && !entries.has(key))
      entries.set(key, trace);
  }

  const indices: number[] = [];
  const visible: Visible[] = [];
  data.forEach((trace, i) => {
    if (trace.showlegend !== false || trace.visible === false) return;
    const entry = entries.get(entryOf(trace));
    if (!entry) return;
    const wanted = entry.visible ?? true;
    if ((trace.visible ?? true) === wanted) return;
    indices.push(i);
    visible.push(wanted);
  });
  return { indices, visible };
};
