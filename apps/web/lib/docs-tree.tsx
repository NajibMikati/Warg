import type { PageTree } from "fumadocs-core/server";
import { ConnectorLogo } from "@/components/marketing/integrations/logo";
import { LIVE_INTEGRATIONS, SOON_INTEGRATIONS, type IntegrationEntry } from "@/lib/integrations";

/*
 * Augment the Fumadocs page tree with the connector pages, the same way
 * Composio injects nodes into source.pageTree. The connector pages are
 * descriptor-derived (dynamic routes), so they are not MDX files and would not
 * appear in the sidebar on their own. We turn the "Integrations" section into a
 * collapsible "Connectors" folder that lists every connector with its real
 * logo, alphabetically, live first then coming-soon, each linking to its own
 * /docs/integrations/[slug] page. This gives the Lovable-style connector list
 * inside Fumadocs' real sidebar tree (search, active state, prev/next intact).
 */
const byName = (a: IntegrationEntry, b: IntegrationEntry) => a.name.localeCompare(b.name);

function connectorItem(entry: IntegrationEntry): PageTree.Item {
  return {
    type: "page",
    name: entry.name,
    url: `/docs/integrations/${entry.slug}`,
    icon: <ConnectorLogo name={entry.name} size={18} />,
  };
}

function connectorsFolder(): PageTree.Folder {
  const live = [...LIVE_INTEGRATIONS].sort(byName).map(connectorItem);
  const soon = [...SOON_INTEGRATIONS].sort(byName).map(connectorItem);
  const children: PageTree.Node[] = [...live];
  if (soon.length > 0) {
    children.push({ type: "separator", name: "Coming soon" });
    children.push(...soon);
  }
  return {
    type: "folder",
    name: "Connectors",
    defaultOpen: true,
    index: { type: "page", name: "All connectors", url: "/docs/integrations" },
    children,
  };
}

export function buildDocsTree(tree: PageTree.Root): PageTree.Root {
  /* Drop the MDX "Integrations" separator and hub page; the Connectors folder
   * (with its own index page) replaces them at the end of the tree. */
  const children = tree.children.filter((node) => {
    if (node.type === "separator" && node.name === "Integrations") return false;
    if (node.type === "page" && node.url === "/docs/integrations") return false;
    return true;
  });
  return { ...tree, children: [...children, connectorsFolder()] };
}
