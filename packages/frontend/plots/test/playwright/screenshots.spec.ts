import { DATASETS } from "../../src/datasets";
import type { Figure } from "../../playwright/gallery/stories";
import { expect, test } from "./fixtures";

for (const { id } of DATASETS) {
  test(id, async ({ mount, page, theme }) => {
    const story = await mount<typeof Figure>("plots/Figure", {
      dataset: id,
      theme,
    });
    await expect(story.locator(".main-svg").first()).toBeVisible();
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    // Off the figure, so Plotly shows no modebar or hover label.
    await page.mouse.move(-1, -1);
    await expect(story.getByTestId("figure")).toHaveScreenshot(`${id}.png`);
  });
}
