import type { MDXComponents } from "mdx/types";
import defaultMdxComponents from "fumadocs-ui/mdx";
import { Callout } from "fumadocs-ui/components/callout";
import { Step, Steps } from "fumadocs-ui/components/steps";
import { Tab, Tabs } from "fumadocs-ui/components/tabs";
import {
  CapabilityBento,
  CapabilityGrid,
  DocCard,
  DocCards,
  DocsHero,
  EventFeed,
  Eyebrow,
  MoreLinks,
  QuickstartPanel,
} from "@/components/docs/landing";
import { ConnectorIndex } from "@/components/docs/connector-index";

/*
 * The component map every MDX doc renders with. Fumadocs defaults (prose,
 * code blocks, links) plus the doc primitives (Callout / Steps / Tabs) and the
 * warg landing components used on the docs home.
 */
export function getMDXComponents(components?: MDXComponents): MDXComponents {
  return {
    ...defaultMdxComponents,
    Callout,
    Step,
    Steps,
    Tab,
    Tabs,
    CapabilityBento,
    CapabilityGrid,
    DocCard,
    DocCards,
    DocsHero,
    EventFeed,
    Eyebrow,
    MoreLinks,
    QuickstartPanel,
    ConnectorIndex,
    ...components,
  };
}
