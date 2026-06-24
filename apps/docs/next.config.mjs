import { createMDX } from "fumadocs-mdx/next";

const withMDX = createMDX();

/** @type {import('next').NextConfig} */
const config = {
  reactStrictMode: true,
  /* Served under /docs so the app is self-contained and portable: a multi-zone
     rewrite from the main site (/docs/:path*) maps straight onto it, and it can
     later move to docs.trywarg.com by dropping basePath. */
  basePath: "/docs",
  /* `<page>.md` serves the page's clean markdown (the "Copy page" / "View as
     Markdown" actions). basePath is auto-prepended to both sides, so the browser
     hits /docs/<path>.md and it maps to the /docs/llms.mdx/<path> route. */
  async rewrites() {
    return [{ source: "/:path*.md", destination: "/llms.mdx/:path*" }];
  },
};

export default withMDX(config);
