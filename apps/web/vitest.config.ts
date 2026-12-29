import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const shared = {
  oxc: { jsx: { runtime: "automatic" as const } },
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
};

// The first renderArticle call loads Shiki and Mermaid, which takes seconds.
const testTimeout = 20_000;
// Error boundaries are client components, so their tests click in a DOM.
const domTests = ["components/**/*.test.tsx", "app/**/*error.test.tsx"];

export default defineConfig({
  test: {
    projects: [
      {
        ...shared,
        test: {
          name: "components",
          environment: "jsdom",
          testTimeout,
          include: domTests,
          setupFiles: ["./vitest.setup.ts"],
        },
      },
      {
        ...shared,
        test: {
          name: "node",
          environment: "node",
          testTimeout,
          include: ["**/*.test.{ts,tsx}"],
          exclude: ["node_modules/**", ".next/**", ...domTests],
        },
      },
    ],
  },
});
