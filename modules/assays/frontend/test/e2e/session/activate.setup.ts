import { test as setup, expect } from "@playwright/test";

setup("activate admin user", async ({ page }) => {
  await page.goto("http://localhost:3001/app/core/authenticate");

  await page.getByPlaceholder("username").fill("admin");
  await page.getByPlaceholder("password").fill("testtest");
  await page.getByText("Please let me in").click();

  // Login reports an inactive account as an invalid login
  const inactiveMessage = page.getByText("Invalid login or password");
  const experimentsUrl = "http://localhost:3001/app/assays/experiments";

  // Use Promise.race to detect which scenario we're in
  const result = await Promise.race([
    page.waitForURL(experimentsUrl).then(() => "activated"),
    inactiveMessage.waitFor({ state: "visible" }).then(() => "inactive"),
  ]);

  if (result === "inactive") {
    // User is inactive, need to activate them
    await page.goto("http://localhost:3001/app/core/activate/admin");
    await page
      .getByRole("textbox", { name: "Password", exact: true })
      .fill("testtest");
    await page
      .getByRole("textbox", { name: "Confirm password", exact: true })
      .fill("testtest");
    await page.getByRole("button", { name: "activate" }).click();
    await page.waitForURL(experimentsUrl);
  }

  // Verify we ended up on the experiments page
  await expect(page).toHaveURL(experimentsUrl);
});
