import Link from "next/link";
import { ArrowRight, BellSimple } from "@phosphor-icons/react/dist/ssr";
import { PageHeader, ScaffoldContainer, ScaffoldSection, SettingsCard, StateRow } from "../ui";

export const dynamic = "force-dynamic";

/*
 * SETTINGS ▸ NOTIFICATIONS, per-channel notification preferences (email,
 * in-app, digests) are not wired yet. What IS real today: approval requests
 * route to Slack via the connector. This page names that honestly and links to
 * where it's configured, rather than showing toggles that do nothing.
 */
export default function NotificationsPage() {
  return (
    <ScaffoldContainer>
      <PageHeader
        title="Notifications"
        description="Where warg reaches you. Channel-by-channel preferences are on the way; approval routing is live today."
      />

      <ScaffoldSection
        title="Approval requests"
        description="When a held action needs a human decision, warg can post an approval card to Slack. Configure the Slack connection under Connectors."
      >
        <SettingsCard mode="list">
          <StateRow
            mono={false}
            name="Slack approvals"
            meta="Post approval cards to a channel and decide inline. Configured as an outbound connector."
            trailing={
              <Link
                href="/console/settings/connectors"
                className="inline-flex items-center gap-1 text-[13px] font-medium text-accent underline-offset-2 hover:underline"
              >
                Connectors <ArrowRight size={13} />
              </Link>
            }
          />
        </SettingsCard>
      </ScaffoldSection>

      <ScaffoldSection
        title="Personal notifications"
        description="Email and in-app preferences, what you're told about, and how often. These arrive with the Members + roles pass so they can be set per person."
      >
        <div className="rounded-xl border border-border bg-card">
          <div className="flex flex-col items-center gap-2.5 px-6 py-12 text-center">
            <span className="grid h-10 w-10 place-items-center rounded-xl border border-border text-faint">
              <BellSimple size={20} />
            </span>
            <p className="text-[13px] font-medium text-foreground">Coming soon</p>
            <p className="max-w-sm text-pretty text-[12.5px] leading-relaxed text-muted">
              Per-channel preferences and digests will be set here once accounts are tied to people.
            </p>
          </div>
        </div>
      </ScaffoldSection>
    </ScaffoldContainer>
  );
}
