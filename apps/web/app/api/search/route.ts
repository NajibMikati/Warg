import { source } from "@/lib/source";
import { createFromSource } from "fumadocs-core/search/server";

/* Powers the ⌘K search dialog. The index is built from the same loader that
 * feeds the nav tree, so search and navigation never drift apart. */
export const { GET } = createFromSource(source);
