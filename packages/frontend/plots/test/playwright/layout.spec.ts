import type { Page } from "@playwright/test";
import { DATASETS } from "../../src/datasets";
import type { Figure } from "../../playwright/gallery/stories";
import { expect, test } from "./fixtures";

const SIZES = [
  { size: "wide", width: 960, height: 540 },
  { size: "narrow", width: 480, height: 360 },
];

/** Known collisions, to fix in their own PR; the mark goes with the fix. */
const KNOWN: Record<string, string> = {};

interface Point {
  x: number;
  y: number;
}

interface Text {
  label: string;
  /** "x" or "y" for a tick label. */
  axis?: string;
  /** The rotated rectangle on screen. */
  corners: Point[];
}

/** Every visible plot text. */
const measure = (): Text[] =>
  [...document.querySelectorAll<SVGTextElement>(".main-svg text")]
    .filter((text) => text.textContent?.trim())
    .flatMap((text) => {
      const box = text.getBBox();
      const matrix = text.getScreenCTM();
      if (!matrix || box.width === 0) return [];
      const group = text.parentElement?.getAttribute("class") ?? "";
      // The box spans the font's line gap; the glyphs fill the middle.
      const top = box.y + box.height * 0.1;
      const bottom = box.y + box.height * 0.9;
      return [
        {
          label: text.textContent!.trim(),
          axis: /^([xy])\d*tick$/.exec(group)?.[1],
          corners: [
            [box.x, top],
            [box.x + box.width, top],
            [box.x + box.width, bottom],
            [box.x, bottom],
          ].map(([x, y]) => {
            const point = new DOMPoint(x, y).matrixTransform(matrix);
            return { x: point.x, y: point.y };
          }),
        },
      ];
    });

/** What is wrong with the figure's layout, in words. */
const problems = (texts: Text[]) => {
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

  for (const axis of ["x", "y"]) {
    const labels = texts.filter((text) => text.axis === axis);
    labels.forEach((a, i) =>
      labels.slice(i + 1).forEach((b) => {
        if (overlap(a.corners, b.corners))
          found.push(`${axis} labels "${a.label}" and "${b.label}" overlap`);
      }),
    );
  }

  for (const { label, corners } of texts) {
    const outside = corners.some(
      ({ x, y }) =>
        x < bounds.left - SLACK ||
        x > bounds.right + SLACK ||
        y < bounds.top - SLACK ||
        y > bounds.bottom + SLACK,
    );
    if (outside) found.push(`"${label}" reaches outside the figure`);
  }

  if (frame.scrollWidth > frame.clientWidth + 1)
    found.push(`content is ${frame.scrollWidth}px wide, the figure is not`);
  if (frame.scrollHeight > frame.clientHeight + 1)
    found.push(`content is ${frame.scrollHeight}px tall, the figure is not`);
  return found;
};

/** Measures until the text stops moving: Plotly relays out after drawing. */
const settled = async (page: Page) => {
  let last = "";
  let texts: Text[] = [];
  await expect
    .poll(
      async () => {
        texts = await page.evaluate(measure);
        const now = JSON.stringify(texts);
        const same = now === last;
        last = now;
        return same;
      },
      { intervals: [100] },
    )
    .toBe(true);
  return texts;
};

for (const { id } of DATASETS) {
  for (const { size, width, height } of SIZES) {
    test(`${id} ${size}`, async ({ mount, page, theme }) => {
      if (KNOWN[id]) test.fail(KNOWN[id]);
      const story = await mount<typeof Figure>("plots/Figure", {
        dataset: id,
        theme,
        width,
        height,
      });
      await expect(story.locator(".main-svg").first()).toBeVisible();
      const texts = await settled(page);
      expect(await page.evaluate(problems, texts)).toEqual([]);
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
