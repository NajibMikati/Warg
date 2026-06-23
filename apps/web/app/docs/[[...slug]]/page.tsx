import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from "fumadocs-ui/page";
import { source } from "@/lib/source";
import { getMDXComponents } from "@/mdx-components";

/* Next 14 passes params synchronously (no Promise wrapper). */
type PageParams = { params: { slug?: string[] } };

export default function Page({ params }: PageParams) {
  const page = source.getPage(params.slug);
  if (!page) notFound();

  const MDX = page.data.body;
  /* The home is a landing page: its hero owns the headline, so we skip the
   * default title/description and let the MDX lead. Every other page keeps the
   * standard docs header. */
  const isHome = !params.slug || params.slug.length === 0;

  return (
    <DocsPage
      toc={page.data.toc}
      full={isHome ? true : page.data.full}
      footer={{ enabled: false }}
      tableOfContentPopover={{ enabled: false }}
    >
      {!isHome && <DocsTitle>{page.data.title}</DocsTitle>}
      {!isHome && <DocsDescription>{page.data.description}</DocsDescription>}
      <DocsBody>
        <MDX components={getMDXComponents()} />
      </DocsBody>
    </DocsPage>
  );
}

export function generateStaticParams() {
  return source.generateParams();
}

export function generateMetadata({ params }: PageParams): Metadata {
  const page = source.getPage(params.slug);
  if (!page) notFound();
  return {
    title: page.data.title,
    description: page.data.description,
  };
}
