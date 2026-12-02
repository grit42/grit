import { defineConfig, devices } from "@playwright/test";
import { createRequire } from "node:module";
import type { GalleryOptions } from "./test/playwright/fixtures";

const { version } = createRequire(import.meta.url)(
  "@playwright/test/package.json",
) as { version: string };

const CI = !!process.env.CI;
const port = Number(process.env.GRIT_PLOTS_GALLERY_PORT ?? 3012);
const browserPort = Number(process.env.GRIT_PW_BROWSER_PORT ?? 3333);
const gallery = `http://localhost:${port}/playwright/gallery/index.html`;
// Baselines come from the pinned image; local browsers are for debugging.
const docker = !process.env.GRIT_PW_LOCAL;

const browsers = [
  ["chromium", devices["Desktop Chrome"]],
  ["firefox", devices["Desktop Firefox"]],
  ["webkit", devices["Desktop Safari"]],
] as const;
const themes = ["dark", "light"] as const;

const browserServer = [
  "docker run --rm --init --ipc=host",
  `-p ${browserPort}:${browserPort}`,
  `mcr.microsoft.com/playwright:v${version}-noble`,
  `npx -y playwright@${version} run-server`,
  `--port ${browserPort} --host 0.0.0.0`,
].join(" ");

export default defineConfig<GalleryOptions>({
  testDir: "./test/playwright",
  snapshotPathTemplate:
    "{testDir}/__screenshots__/{testFilePath}/{arg}-{projectName}{ext}",
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 2 : 0,
  reporter: CI
    ? [["blob"], ["github"]]
    : [["failures"], ["html", { open: "never" }]],
  expect: {
    toHaveScreenshot: { animations: "disabled", caret: "hide" },
  },
  use: {
    baseURL: gallery,
    trace: "retain-on-failure",
    connectOptions: docker
      ? {
          wsEndpoint: `ws://127.0.0.1:${browserPort}/`,
          exposeNetwork: "<loopback>",
        }
      : undefined,
  },
  projects: browsers.flatMap(([browser, device]) =>
    themes.map((theme) => ({
      name: `${browser}-${theme}`,
      use: { ...device, theme },
      // Geometry and behaviour don't depend on the theme.
      testIgnore:
        theme === "light" ? /(layout|interactions)\.spec\.ts/ : undefined,
    })),
  ),
  webServer: [
    {
      name: "gallery",
      // The package's own vite, so a bare playwright binary works too.
      command: `node_modules/.bin/vite --port ${port}`,
      url: gallery,
      reuseExistingServer: !CI,
    },
    ...(docker
      ? [
          {
            name: "browsers",
            command: browserServer,
            // Docker opens the port before the server listens: no port check.
            wait: { stdout: /Listening on/ },
            stdout: "pipe" as const,
            gracefulShutdown: { signal: "SIGTERM" as const, timeout: 10_000 },
            timeout: 10 * 60_000,
          },
        ]
      : []),
  ],
});
