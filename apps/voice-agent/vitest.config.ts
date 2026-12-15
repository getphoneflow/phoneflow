import { defineProject } from "vitest/config"

export default defineProject({
  resolve: { tsconfigPaths: true },
  test: {
    name: "voice-agent",
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
})
