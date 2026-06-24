import { createMDX } from "fumadocs-mdx/next";

const withMDX = createMDX();

/** @type {import('next').NextConfig} */
const config = {
  reactStrictMode: true,
  /* Served under /docs so the app is self-contained and portable: a multi-zone
     rewrite from the main site (/docs/:path*) maps straight onto it, and it can
     later move to docs.trywarg.com by dropping basePath. */
  basePath: "/docs",
};

export default withMDX(config);
