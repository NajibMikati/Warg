import { redirect } from "next/navigation";

/* Webhooks merged into Integrations: the compensation webhook is configured
 * from the "Compensation webhook" card in the outbound catalog (same drawer,
 * same /api/compensation-endpoints source of truth). This old route stays only
 * to catch bookmarks and stale links. */
export default function LegacyWebhooksRedirect() {
  redirect("/console/settings/connectors");
}
