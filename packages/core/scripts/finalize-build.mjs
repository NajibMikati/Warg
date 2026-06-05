/**
 * Post-build: drop a `package.json` into each output dir so Node interprets the
 * module format correctly regardless of the root package's "type": "module".
 *   • dist/esm → { "type": "module" }
 *   • dist/cjs → { "type": "commonjs" }
 * This is the standard dual-package trick for shipping ESM + CJS from tsc.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

for (const [dir, type] of [
  ["dist/esm", "module"],
  ["dist/cjs", "commonjs"],
]) {
  const out = resolve(root, dir);
  mkdirSync(out, { recursive: true });
  writeFileSync(resolve(out, "package.json"), JSON.stringify({ type }, null, 2));
}

console.log("[finalize-build] wrote dist/esm + dist/cjs package.json type markers");
