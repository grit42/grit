import { test as base } from "@playwright/test";

export interface GalleryOptions {
  theme: "dark" | "light";
}

export const test = base.extend<GalleryOptions>({
  theme: ["dark", { option: true }],
});

export { expect } from "@playwright/test";
