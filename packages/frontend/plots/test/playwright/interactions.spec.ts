import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import type { PlotNotice } from "@grit42/plots";
import type {
  Figure,
  FigureWithSettings,
} from "../../playwright/gallery/stories";
import { expect, test } from "./fixtures";

const dataset = "dose-response";
const TITLE = "Concentration (µM) : Response (%)";
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** The first point of the first trace, where Plotly draws it. */
const firstPoint = async (page: Page) => {
  const point = page
    .locator(".scatterlayer .trace")
    .first()
    .locator("path.point")
    .first();
  await expect(point).toBeVisible();
  const box = (await point.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

/** Clicks a button in Plotly's toolbar, which shows on hover. */
const toolbar = async (page: Page, title: string) => {
  await page.locator(".main-svg").first().hover();
  await page.locator(`.modebar-btn[data-title="${title}"]`).click();
};

/** client-library's Dialog has no dialog role; its title is an attribute. */
const dialog = (page: Page, title: string) =>
  page.locator(`[data-title="${title}"]`);

/** Starts a note on the first point; returns its dialog. */
const startNote = async (page: Page) => {
  await toolbar(page, "Add note");
  await expect(
    page.getByText("Click where the note belongs.", { exact: true }),
  ).toBeVisible();
  const { x, y } = await firstPoint(page);
  await page.mouse.click(x, y);
  const note = dialog(page, "Add a note");
  await expect(note).toBeVisible();
  return note;
};

const omitted = (count: number): PlotNotice => ({
  kind: "omitted",
  count,
  reason: "records the host flagged",
});

test("hovering a point shows its values", async ({ mount, page, theme }) => {
  await mount<typeof Figure>("plots/Figure", { dataset, theme });
  const { x, y } = await firstPoint(page);
  await page.mouse.move(x, y);
  // Compounds share the lowest concentration; Plotly picks the closest.
  await expect(page.locator(".hoverlayer .hovertext")).toHaveText(
    /^GRT-000\d\s*Concentration \(µM\): 0\.003\s*Response \(%\): -?[\d.]+$/,
  );
});

for (const format of ["SVG", "PNG"]) {
  test(`Download saves the plot as ${format}`, async ({
    mount,
    page,
    theme,
  }, info) => {
    await mount<typeof Figure>("plots/Figure", { dataset, theme });
    await toolbar(page, "Download");
    const save = dialog(page, "Download plot");
    await save.getByRole("radio", { name: format, exact: true }).check();
    const downloading = page.waitForEvent("download");
    await save.getByRole("button", { name: "Download", exact: true }).click();
    const download = await downloading;

    // WebKit saves spaces as underscores.
    expect(download.suggestedFilename().replaceAll("_", " ")).toBe(
      `Concentration (µM) - Response (pct).${format.toLowerCase()}`,
    );
    const path = info.outputPath(download.suggestedFilename());
    await download.saveAs(path);
    const bytes = await readFile(path);
    if (format === "PNG") {
      expect([...bytes.subarray(0, 8)]).toEqual(PNG_SIGNATURE);
    } else {
      expect(bytes.toString("utf8")).toContain("<svg");
    }
  });
}

test("Add note puts a note on the plot", async ({ mount, page, theme }) => {
  const story = await mount<typeof FigureWithSettings>(
    "plots/FigureWithSettings",
    { dataset, theme },
  );
  const note = await startNote(page);
  await note.getByRole("textbox").fill("Check this well");
  await note.getByRole("button", { name: "Add note" }).click();
  await expect(
    story.locator(".main-svg", { hasText: "Check this well" }),
  ).toBeVisible();
});

test("the note field has focus when its dialog opens", async ({
  mount,
  page,
  theme,
}) => {
  test.fail("the dialog takes the focus the note field asks for");
  await mount<typeof FigureWithSettings>("plots/FigureWithSettings", {
    dataset,
    theme,
  });
  const note = await startNote(page);
  await expect(note.getByRole("textbox")).toBeFocused();
});

test("a settings change redraws the plot", async ({ mount, theme }) => {
  const story = await mount<typeof FigureWithSettings>(
    "plots/FigureWithSettings",
    { dataset, theme },
  );
  const title = story.locator(".gtitle");
  await expect(title).toHaveText(TITLE);
  await story.getByText("Labels", { exact: true }).click();
  // The field's label isn't tied to it, so its name is the placeholder.
  await story.getByPlaceholder("Generated from the axes").fill("Dose response");
  await expect(title).toHaveText("Dose response");
});

test("the notices chip says what changed, then clears", async ({
  mount,
  page,
  theme,
}) => {
  await page.clock.install();
  const story = await mount<typeof Figure>("plots/Figure", {
    dataset,
    theme,
    notices: [omitted(3)],
  });
  const chip = story.getByRole("button", { name: /1 notice/ });
  await expect(chip).not.toContainText("left out");
  await story.update({ dataset, theme, notices: [omitted(5)] });
  await expect(chip).toContainText("+2 left out");
  await page.clock.runFor(8_000);
  await expect(chip).not.toContainText("left out");
});
