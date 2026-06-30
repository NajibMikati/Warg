import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createMDX } from "fumadocs-mdx/next";

/*
 * Single source of truth for env vars: load the MONOREPO-ROOT .env (the one you
 * paste keys into) into process.env before the app compiles, so a key pasted
 * once in the root .env reaches the web app, no separate apps/web/.env.local
 * needed. Dependency-free parser; existing process.env (e.g. the Vercel
 * dashboard at build time) always wins, and Next still also reads apps/web/.env*.
 */
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
for (const file of [".env", ".env.local"]) {
  try {
    const raw = fs.readFileSync(path.join(repoRoot, file), "utf8");
    for (const line of raw.split("\n")) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
      if (!m || process.env[m[1]] !== undefined) continue;
      let val = m[2].trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      process.env[m[1]] = val;
    }
  } catch {
    /* no root env file at this path; fine */
  }
}

/*
 * Docs are migrating to their own zone (apps/docs) on Composio's exact stack
 * (Next 16 / React 19 / Fumadocs 16). This app keeps the legacy Fumadocs 14
 * /docs surface as a fallback; when DOCS_URL is set, a multi-zone rewrite
 * proxies /docs/* to the new docs deployment instead, so trywarg.vercel.app/docs
 * keeps the same URL while serving the new shell. Unset DOCS_URL => unchanged.
 */
const withMDX = createMDX();

const DOCS_URL = process.env.DOCS_URL;

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // @accountability/core ships as ESM; let Next transpile it from the workspace.
  transpilePackages: ["@accountability/core"],
  async rewrites() {
    if (!DOCS_URL) return [];
    const base = DOCS_URL.replace(/\/$/, "");
    /* beforeFiles so the external docs zone wins over the legacy local /docs
       route group. The docs app runs with basePath '/docs', so we proxy the
       /docs prefix straight through (including its static assets). */
    return {
      beforeFiles: [
        { source: "/docs", destination: `${base}/docs` },
        { source: "/docs/:path*", destination: `${base}/docs/:path*` },
      ],
    };
  },
};

export default withMDX(nextConfig);
