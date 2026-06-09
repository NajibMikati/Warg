import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Mirror the Next.js "@/..." path alias from tsconfig.json.
    alias: { "@": path.resolve(__dirname) },
  },
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
  },
});
