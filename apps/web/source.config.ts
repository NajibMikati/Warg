import { defineDocs, defineConfig } from "fumadocs-mdx/config";

/*
 * Fumadocs MDX source. Docs content lives in content/docs/** as MDX, kept apart
 * from the App-Router marketing/console code so the whole /docs surface can be
 * lifted to docs.trywarg.com later by routing/DNS alone (no content rewrite).
 */
export const { docs, meta } = defineDocs({
  dir: "content/docs",
});

export default defineConfig();
