import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "server/**/*.test.ts"],
    isolate: true,
    env: {
      HOITO_DB: "memory",
      HOITO_LINK_ONLY: "1",
    },
  },
});
