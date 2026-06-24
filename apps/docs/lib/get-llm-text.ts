import type { InferPageType } from "fumadocs-core/source";
import type { source } from "@/lib/source";

/**
 * Strip MDX/JSX down to clean markdown an LLM can read. We only cover the
 * components warg's docs actually use (Callout, Card/Cards, Tabs/Tab, Steps/Step,
 * Accordion/Accordions, the landing-only DocsHero/HomeFeatures), then drop any
 * remaining capitalized tags and collapse blank runs.
 */
export function mdxToCleanMarkdown(content: string): string {
  let result = content;

  // Frontmatter.
  result = result.replace(/^---[\s\S]*?---\n*/m, "");

  // Callout (with or without a title) -> blockquote.
  result = result.replace(
    /<Callout[^>]*title="([^"]*)"[^>]*>([\s\S]*?)<\/Callout>/g,
    (_m, title, inner) => `> **${title}**: ${inner.trim()}`,
  );
  result = result.replace(
    /<Callout[^>]*>([\s\S]*?)<\/Callout>/g,
    (_m, inner) => `> ${inner.trim()}`,
  );

  // Cards wrapper, then each Card -> a markdown list link (any attribute order).
  result = result.replace(/<\/?Cards\b[^>]*>/g, "");
  result = result.replace(
    /<Card\b[\s\S]*?title="([^"]*)"[\s\S]*?href="([^"]*)"[\s\S]*?description="([^"]*)"[\s\S]*?\/>/g,
    "- [$1]($2): $3",
  );
  result = result.replace(
    /<Card\b[\s\S]*?href="([^"]*)"[\s\S]*?title="([^"]*)"[\s\S]*?description="([^"]*)"[\s\S]*?\/>/g,
    "- [$2]($1): $3",
  );
  result = result.replace(
    /<Card\b[\s\S]*?title="([^"]*)"[\s\S]*?href="([^"]*)"[\s\S]*?>([\s\S]*?)<\/Card>/g,
    "- [$1]($2): $3",
  );
  result = result.replace(/^[ \t]+(- \[)/gm, "$1");

  // Tabs: keep each tab's body under a bold label.
  result = result.replace(
    /<Tab[\s\S]*?value="([^"]*)"[\s\S]*?>([\s\S]*?)<\/Tab>/g,
    "\n**$1**\n$2",
  );

  // Steps: "<Step>### Title" -> "#### Title", then drop the wrappers.
  result = result.replace(/<Step>\s*###\s*(.+)/g, "#### $1");
  result = result.replace(/<\/?Steps>/g, "");
  result = result.replace(/<\/?Step>/g, "");

  // Accordion title -> bold lead.
  result = result.replace(
    /<Accordion[\s\S]*?title="([^"]*)"[\s\S]*?>([\s\S]*?)<\/Accordion>/g,
    "\n**$1**\n$2",
  );
  result = result.replace(/<\/?Accordions\b[^>]*>/g, "");

  // Anything left that is a capitalized component (DocsHero, HomeFeatures, etc.).
  result = result.replace(/<[A-Z][a-zA-Z]*[\s\S]*?\/>/g, "");
  result = result.replace(/<\/?[A-Z][a-zA-Z]*[^>]*>/g, "");

  // Collapse 3+ blank lines.
  result = result.replace(/\n{3,}/g, "\n\n");

  return result.trim();
}

/**
 * Render a docs page as a single markdown document: an H1 title, then the cleaned
 * body. Mirrors Composio's getLLMText for the same Fumadocs stack.
 */
export async function getLLMText(
  page: InferPageType<typeof source>,
): Promise<string> {
  const { title, description } = page.data;
  const getText = (page.data as { getText?: (mode: "raw" | "processed") => Promise<string> }).getText;

  let content: string | null = null;
  if (typeof getText === "function") {
    try {
      content = await getText("processed");
    } catch {
      try {
        content = await getText("raw");
      } catch {
        content = null;
      }
    }
  }

  if (!content) {
    return `# ${title}\n\n${description ?? ""}`.trim();
  }

  return `# ${title}\n\n${mdxToCleanMarkdown(content)}`.trim();
}
