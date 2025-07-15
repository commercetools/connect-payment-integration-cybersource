import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    deps: {
      registerNodeLoader: true,
    },
    globals: true,

    environment: "node",
    setupFiles: ["./test/vitest.setup.ts"],
    include: ["src/**/*.{test,spec}.{js,ts}", "test/**/*.{test,spec}.{js,ts}"],
    exclude: ["node_modules", "dist", "build"],
    testTimeout: 30000,
    hookTimeout: 30000,
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html"],
      exclude: [
        "node_modules/",
        "test/",
        "dist/",
        "**/*.d.ts",
        "**/*.config.*",
        "src/connectors/",
        "src/main.ts",
      ],
    },
  },
});
