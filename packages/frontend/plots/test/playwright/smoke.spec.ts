import type { Figure } from "../../playwright/gallery/stories";
import { expect, test } from "./fixtures";

test("mounts a playground figure", async ({ mount, theme }) => {
  const figure = await mount<typeof Figure>("plots/Figure", {
    dataset: "dose-response",
    theme,
  });
  await expect(figure.locator(".main-svg").first()).toBeVisible();
  await expect(figure).toContainText("Concentration");
});
