import { createMDX } from "fumadocs-mdx/next";

/*
 * Docs run on Fumadocs (Core + UI + MDX) mounted at /docs as an App-Router
 * route group, isolated from the marketing/console layouts. Content lives in
 * content/docs/**; createMDX generates the .source the loader reads. Pinned to
 * the Fumadocs v14 line because it still supports Next 14 / React 18 (the same
 * reason the rest of the app is on Next 14). The whole /docs surface can move
 * to docs.trywarg.com later by routing/DNS alone.
 */
const withMDX = createMDX();

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // @accountability/core ships as ESM; let Next transpile it from the workspace.
  transpilePackages: ["@accountability/core"],
};

export default withMDX(nextConfig);
