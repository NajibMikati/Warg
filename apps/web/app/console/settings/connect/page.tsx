import { redirect } from "next/navigation";

/* Connect agents merged into the Connectors page (hero = connection methods).
 * Preserve a deep-linked ?path= door on the way through. */
export default function ConnectRedirect({
  searchParams,
}: {
  searchParams?: { path?: string };
}) {
  const path = searchParams?.path;
  redirect(path ? `/console/settings/connectors?path=${encodeURIComponent(path)}` : "/console/settings/connectors");
}
