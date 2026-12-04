# Plots in the browser

Playwright tests that draw the playground's datasets in Chromium, Firefox
and WebKit, in the dark and light themes. No backend is needed.

- `screenshots.spec.ts`: each dataset against a committed PNG, in all
  browsers and both themes.
- `layout.spec.ts`: no two texts overlap, no text is cut off or leaves the
  figure, plot areas keep 60 px, legends don't scroll or cover a plot, and
  nothing scrolls. Two sizes, plus the settings panel, in all browsers
  (dark only).
- `interactions.spec.ts`: hover label, download, notes, settings and the
  notices chip, in all browsers (dark only).

A dataset added to `src/datasets.ts` gets screenshot and layout tests
without further code.

## Run

```bash
pnpm nx run @grit42/plots:test:plots          # builds what it needs first
pnpm nx run @grit42/plots:test:plots:report   # the last run's report

# from packages/frontend/plots
pnpm exec playwright test                     # everything
pnpm exec playwright test layout              # one spec
pnpm exec playwright test --project chromium-light
pnpm exec playwright show-report
```

`node_modules/.bin/playwright` works in place of `pnpm exec playwright`. In
a workspace that contains grit, run the Nx targets from that workspace's
root.

The full run is 144 tests in about a minute, of which about 10 s starts the
browsers.

## Browsers

The browsers run in the `mcr.microsoft.com/playwright` image whose version
matches the installed `@playwright/test`, so screenshots are the same on
every machine. The first run pulls the image (about 2 GB). You need Docker,
and ports 3012 (the gallery) and 3333 (the browsers) free; set
`GRIT_PLOTS_GALLERY_PORT` or `GRIT_PW_BROWSER_PORT` to move them.

To debug with browsers installed on your machine
(`pnpm exec playwright install chromium`):

```bash
GRIT_PW_LOCAL=1 pnpm exec playwright test --ui --project chromium-dark
```

Screenshots from local browsers won't match the baselines. Add
`--ignore-snapshots` to run the other checks.

## Baselines

The PNGs live in `__screenshots__/screenshots.spec.ts/`, named
`<dataset>-<browser>-<theme>.png`: 48 files, 2.4 MB.

When a change alters how a plot looks:

1. `pnpm nx run @grit42/plots:test:plots` fails on the figures that
   changed. The report shows the expected, actual and diff images.
2. If the change is intended, run
   `pnpm nx run @grit42/plots:test:plots:update`. It rewrites only the PNGs
   that differ, and writes the missing ones.
3. Commit the PNGs with the change.

In the pull request, GitHub shows each changed PNG side by side, as a swipe
or as an onion skin: the before and after of the change. Always update
baselines with the Docker browsers, never with `GRIT_PW_LOCAL`.

## Known failures

Defects the tests found but that are not fixed yet are marked as expected
failures: `KNOWN` in `layout.spec.ts`, and `test.fail(...)` in
`interactions.spec.ts`. They pass while the defect remains. Once it is
fixed, the test passes unexpectedly and fails the run: remove the mark with
the fix.

## How it works

`playwright/gallery/` is a page the package's Vite serves. It exposes
`window.mount()` and `window.unmount()`, which Playwright's `mount()`
fixture calls with a story and its props. The stories in
`playwright/gallery/stories.tsx`:

- `plots/Figure`: a dataset's plot in a fixed frame, with optional host
  notices.
- `plots/FigureWithSettings`: the plot with its settings panel. Changes and
  notes stay in state, as in a host.

Props are plain JSON, so a story takes a dataset id, not data.

With `CI` set, the config retries twice and reports as `blob` and `github`
instead of `failures` and `html`.
