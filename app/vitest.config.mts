import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/** Vitest runs the pure economy/placement modules under Node — no browser,
 *  no GPU. `@/` mirrors the tsconfig path alias so tests import the same
 *  way the app does. */
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
  },
});
