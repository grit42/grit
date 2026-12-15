import type { Page } from "@playwright/test";
import { DATASETS } from "../../src/datasets";
import type { Figure } from "../../playwright/gallery/stories";
import { expect, test } from "./fixtures";

const FRAMES = [
  { frame: "wide", story: "plots/Figure", width: 960, height: 540 },
  { frame: "narrow", story: "plots/Figure", width: 480, height: 360 },
  {
    frame: "with settings",
    story: "plots/FigureWithSettings",
    width: 1200,
    height: 680,
  },
];

/** A plot area narrower or shorter than this can't show its data. */
const MIN_AREA = 60;

/** Known defects, to fix in their own PR; the mark goes with the fix. */
const KNOWN: Record<string, string> = {};

interface Point {
  x: number;
  y: number;
}

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface Measured {
  texts: {
    label: string;
    /** The glyph band, rotated, on screen. */
    corners: Point[];
    /** What may cut it: its SVG, and containers that clip. */
    within: Box[];
  }[];
  areas: Box[];
  legends: { box: Box; scrolls: boolean }[];
}

/** The figure's text, plot areas and legends, as drawn. */
const measure = (): Measured => {
  const frame = document.querySelector("[data-testid=figure]")!;
  const boxOf = (el: Element): Box => {
    const { left, top, right, bottom } = el.getBoundingClientRect();
    return { left, top, right, bottom };
  };

  const texts = [...frame.querySelectorAll<SVGTextElement>("svg text")]
    .filter((text) => {
      const style = getComputedStyle(text);
      return (
        text.textContent?.trim() &&
        style.display !== "none" &&
        style.visibility !== "hidden" &&
        Number(style.opacity) > 0
      );
    })
    .flatMap((text) => {
      const box = text.getBBox();
      const matrix = text.getScreenCTM();
      if (!matrix || box.width === 0) return [];
      // A scrolling legend clips the entries out of view; they aren't drawn.
      const view = text.closest(".legend")?.querySelector(".bg");
      if (view) {
        const shown = boxOf(view);
        const { top, bottom } = text.getBoundingClientRect();
        if (top < shown.top || bottom > shown.bottom) return [];
      }
      // The box spans the font's line gap; the glyphs fill the middle.
      const top = box.y + box.height * 0.1;
      const bottom = box.y + box.height * 0.9;
      const within: Box[] = [];
      const svg = text.ownerSVGElement;
      if (svg) within.push(boxOf(svg));
      const drawn = text.getBoundingClientRect();
      for (let el = svg?.parentElement; el && el !== frame.parentElement; ) {
        const { overflowX, overflowY } = getComputedStyle(el);
        // Scrolled out of view, not cut off: the reader scrolls to it.
        const scrolls =
          el.scrollHeight > el.clientHeight + 1 ||
          el.scrollWidth > el.clientWidth + 1;
        const box = boxOf(el);
        if (
          scrolls &&
          /auto|scroll/.test(overflowX + overflowY) &&
          (drawn.top < box.top || drawn.bottom > box.bottom)
        )
          return [];
        if (overflowX !== "visible" || overflowY !== "visible")
          within.push(box);
        el = el.parentElement;
      }
      return [
        {
          label: text.textContent!.trim(),
          corners: [
            [box.x, top],
            [box.x + box.width, top],
            [box.x + box.width, bottom],
            [box.x, bottom],
          ].map(([x, y]) => {
            const point = new DOMPoint(x, y).matrixTransform(matrix);
            return { x: point.x, y: point.y };
          }),
          within,
        },
      ];
    });

  const areas = [...frame.querySelectorAll(".nsewdrag")].map(boxOf);
  const legends = [...frame.querySelectorAll(".legend")].map((legend) => {
    const bar = legend.querySelector(".scrollbar");
    return {
      box: boxOf(legend.querySelector(".bg") ?? legend),
      scrolls: !!bar && bar.getBoundingClientRect().height > 0,
    };
  });
  return { texts, areas, legends };
};

/** What is wrong with the figure's layout, in words. */
const problems = ([{ texts, areas, legends }, minArea]: [Measured, number]) => {
  // As the plots library: bands overlapping under a px still read as apart.
  const SLACK = 1;
  const frame = document.querySelector("[data-testid=figure]")!;
  const bounds = frame.getBoundingClientRect();
  const found: string[] = [];

  // Separating axis test for two convex quadrilaterals.
  const overlap = (a: Point[], b: Point[]) =>
    ![a, b].some((shape) =>
      shape.some((p, i) => {
        const q = shape[(i + 1) % shape.length];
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
  const boxesMeet = (a: Box, b: Box) =>
    a.left < b.right - SLACK &&
    b.left < a.right - SLACK &&
    a.top < b.bottom - SLACK &&
    b.top < a.bottom - SLACK;
  const inside = ({ x, y }: Point, box: Box) =>
    x >= box.left - SLACK &&
    x <= box.right + SLACK &&
    y >= box.top - SLACK &&
    y <= box.bottom + SLACK;

  texts.forEach((a, i) =>
    texts.slice(i + 1).forEach((b) => {
      if (overlap(a.corners, b.corners))
        found.push(`"${a.label}" and "${b.label}" overlap`);
    }),
  );
  for (const { label, corners, within } of texts) {
    if (corners.some((p) => !inside(p, bounds)))
      found.push(`"${label}" reaches outside the figure`);
    else if (within.some((box) => corners.some((p) => !inside(p, box))))
      found.push(`"${label}" is cut off`);
  }
  for (const box of areas) {
    const width = Math.round(box.right - box.left);
    const height = Math.round(box.bottom - box.top);
    if (width < minArea || height < minArea)
      found.push(`a plot area is only ${width}×${height} px`);
  }
  for (const { box, scrolls } of legends) {
    if (scrolls) found.push("the legend scrolls");
    if (areas.some((area) => boxesMeet(area, box)))
      found.push("the legend covers a plot area");
  }

  // The frame, and any box that scrolls between it and its plots.
  const boxes = new Set([frame]);
  for (const plot of frame.querySelectorAll(".js-plotly-plot"))
    for (let el = plot.parentElement; el && el !== frame; ) {
      const { overflowX, overflowY } = getComputedStyle(el);
      if (/auto|scroll/.test(overflowX + overflowY)) boxes.add(el);
      el = el.parentElement;
    }
  for (const box of boxes) {
    const { scrollWidth, clientWidth, scrollHeight, clientHeight } = box;
    if (scrollWidth > clientWidth + 1)
      found.push(`content is ${scrollWidth}px wide in ${clientWidth}px`);
    if (scrollHeight > clientHeight + 1)
      found.push(`content is ${scrollHeight}px tall in ${clientHeight}px`);
  }
  return [...new Set(found)];
};

/** Measures until nothing moves: Plotly relays out after drawing. */
const settled = async (page: Page) => {
  let last = "";
  let measured: Measured | undefined;
  await expect
    .poll(
      async () => {
        measured = await page.evaluate(measure);
        const now = JSON.stringify(measured);
        const same = now === last;
        last = now;
        return same;
      },
      { intervals: [100] },
    )
    .toBe(true);
  return measured!;
};

for (const { id } of DATASETS) {
  for (const { frame, story: name, width, height } of FRAMES) {
    test(`${id} ${frame}`, async ({ mount, page, theme }) => {
      if (KNOWN[id]) test.fail(KNOWN[id]);
      const story = await mount<typeof Figure>(name, {
        dataset: id,
        theme,
        width,
        height,
      });
      await expect(story.locator(".main-svg").first()).toBeVisible();
      const input: [Measured, number] = [await settled(page), MIN_AREA];
      expect(await page.evaluate(problems, input)).toEqual([]);
    });
  }
}

test("category labels with no room are hidden and noted", async ({
  mount,
  page,
  theme,
}) => {
  const story = await mount<typeof Figure>("plots/Figure", {
    dataset: "awkward",
    theme,
    width: 300,
    height: 360,
  });
  await expect(story.locator(".main-svg").first()).toBeVisible();
  await settled(page);
  await expect(story.locator("g.xtick > text")).toHaveCount(0);
  await story.getByRole("button", { name: /notices/ }).click();
  const note = story
    .getByRole("row")
    .filter({ hasText: "x labels hidden: no room" });
  await expect(note).toContainText("30");
});
