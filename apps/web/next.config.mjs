import nextra from "nextra";

/*
 * Docs integration choice — CO-LOCATED via the PAGES ROUTER (hybrid app + pages).
 *
 * The console is an App-Router app (app/). Nextra 3 (required, since Nextra 4 needs
 * Next 15 and we're on 14) is most stable in its Pages-Router mode, so the docs live
 * in pages/docs/*.mdx and render with nextra-theme-docs. Why co-located rather than a
 * separate sub-app: it ships in the SAME Vercel project/pipeline on the SAME domain,
 * so /docs "just works" with no multi-zone rewrites or second deployment.
 *
 * CSS isolation is automatic: Nextra's theme CSS is imported in pages/_app.tsx (loaded
 * only for Pages-Router routes) and the console's Tailwind globals are imported in
 * app/layout.tsx (loaded only for App-Router routes) — so neither bleeds into the
 * other. Adding a doc = add an MDX file under pages/docs + a pages/docs/_meta.json
 * entry (see that file).
 */
const withNextra = nextra({
  theme: "nextra-theme-docs",
  themeConfig: "./theme.config.tsx",
  defaultShowCopyCode: true,
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // @accountability/core ships as ESM; let Next transpile it from the workspace.
  transpilePackages: ["@accountability/core"],
};

export default withNextra(nextConfig);
