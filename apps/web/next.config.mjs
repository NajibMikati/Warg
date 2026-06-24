import { createMDX } from "fumadocs-mdx/next";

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
