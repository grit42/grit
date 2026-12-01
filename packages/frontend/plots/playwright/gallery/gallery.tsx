import "../../src/index.scss";
import type { ComponentType } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { STORIES } from "./stories";

interface MountParams {
  story: string;
  props?: Record<string, unknown>;
}

declare global {
  interface Window {
    mount: (params: MountParams) => Promise<void>;
    unmount: () => Promise<void>;
  }
}

let root: Root | undefined;
let renderError: unknown;

// Called by Playwright's mount(); one root, so update() keeps state.
window.mount = async ({ story, props }) => {
  const Story = STORIES[story] as
    | ComponentType<Record<string, unknown>>
    | undefined;
  if (!Story) throw new Error(`Unknown story: ${story}`);
  root ??= createRoot(document.getElementById("root")!, {
    onUncaughtError: (error) => {
      renderError = error;
    },
  });
  renderError = undefined;
  flushSync(() => root!.render(<Story {...props} />));
  if (renderError) throw renderError;
};

window.unmount = async () => {
  root?.unmount();
  root = undefined;
};
