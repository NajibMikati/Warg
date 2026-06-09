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
    // Store-backed test files chdir into their own temp dir and construct a
    // LocalFileStore from process.cwd(). worker_threads share one cwd, so the
    // default threads pool races chdir across files; forks isolate it.
    pool: "forks",
  },
});
