import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const shared = {
  oxc: { jsx: { runtime: "automatic" as const } },
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
};

export default defineConfig({
  test: {
    projects: [
      {
        ...shared,
        test: {
          name: "components",
          environment: "jsdom",
          include: ["components/**/*.test.tsx"],
          setupFiles: ["./vitest.setup.ts"],
        },
      },
      {
        ...shared,
        test: {
          name: "node",
          environment: "node",
          include: ["**/*.test.{ts,tsx}"],
          exclude: ["node_modules/**", ".next/**", "components/**/*.test.tsx"],
        },
      },
    ],
  },
});
