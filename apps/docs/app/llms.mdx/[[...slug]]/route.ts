import { source } from "@/lib/source";
import { getLLMText } from "@/lib/get-llm-text";
import { notFound } from "next/navigation";

export const revalidate = false;

/**
 * Raw-markdown endpoint for one docs page. Reached as `/docs/<path>.md` via the
 * `/:path*.md` rewrite (see next.config.mjs), which is what the "Copy page" /
 * "View as Markdown" actions fetch. Returns the page rendered to clean markdown.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug?: string[] }> },
) {
  const { slug = [] } = await params;
  // Defensively drop a trailing ".md" if one slips through.
  const clean = slug.map((s) => s.replace(/\.md$/, "")).filter(Boolean);

  const page = source.getPage(clean.length ? clean : undefined);
  if (!page) notFound();

  return new Response(await getLLMText(page), {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
}
