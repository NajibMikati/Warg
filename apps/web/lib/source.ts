import { docs, meta } from "@/.source";
import { loader } from "fumadocs-core/source";
import { createMDXSource } from "fumadocs-mdx";

/*
 * The Fumadocs page-tree + page lookup, built from the generated .source. The
 * left nav, on-page rail, search index, and prev/next all derive from this one
 * loader, so adding an MDX file under content/docs is all it takes to ship a doc.
 */
export const source = loader({
  baseUrl: "/docs",
  source: createMDXSource(docs, meta),
});
