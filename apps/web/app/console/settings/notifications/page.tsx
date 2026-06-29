import Link from "next/link";
import {
  BellSimple,
  CaretRight,
  ChatCircleDots,
  EnvelopeSimple,
  SlackLogo,
} from "@phosphor-icons/react/dist/ssr";
import { PageHeader, ScaffoldContainer, ScaffoldSection, SettingsCard, StatusDot } from "../ui";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

/*
 * SETTINGS ▸ NOTIFICATIONS, organized by channel (Linear's model): one card of
 * methods, each row a bold label + the channel's current state on the right.
 * Honest about warg's reality, the only channel that reaches a human today is
 * Slack (held actions post an approval card via the outbound connector). Email
 * and in-app are reserved rows, they read as "Coming soon", never fake toggles.
 */
type Channel = {
  icon: React.ReactNode;
  label: string;
  description: string;
  value: string;
  tone: "verified" | "muted";
  href?: string;
};

const CHANNELS: Channel[] = [
  {
    icon: <SlackLogo size={17} />,
    label: "Slack",
    description: "Held actions post an approval card you can decide inline.",
    value: "Via connector",
    tone: "verified",
    href: "/console/settings/connectors",
  },
  {
    icon: <EnvelopeSimple size={17} />,
    label: "Email",
    description: "Digests and per-event mail, set per person.",
    value: "Coming soon",
    tone: "muted",
  },
  {
    icon: <ChatCircleDots size={17} />,
    label: "In-app",
    description: "Inbox alerts inside the console.",
    value: "Coming soon",
    tone: "muted",
  },
];

function ChannelRow({ icon, label, description, value, tone, href }: Channel) {
  const body = (
    <>
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-border bg-card text-muted">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-medium text-foreground">{label}</div>
        <p className="mt-0.5 truncate text-[12px] text-muted">{description}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2 text-[12.5px] text-muted">
        <span>{value}</span>
        <StatusDot tone={tone} />
        {href && (
          <CaretRight
            size={13}
            className="text-faint transition-transform duration-150 [@media(hover:hover)and(pointer:fine)]:group-hover:translate-x-0.5"
          />
        )}
      </div>
    </>
  );

  const cls = "flex min-h-[56px] items-center gap-3 px-4 py-2.5";
  if (href) {
    return (
      <Link
        href={href}
        className={cn(
          cls,
          "group outline-none transition-colors [@media(hover:hover)and(pointer:fine)]:hover:bg-foreground/[0.02] focus-visible:bg-foreground/[0.02]",
        )}
      >
        {body}
      </Link>
    );
  }
  return <div className={cls}>{body}</div>;
}

export default function NotificationsPage() {
  return (
    <ScaffoldContainer>
      <PageHeader
        title="Notifications"
        description="Where warg reaches you. Approval routing is live today; personal channels arrive with Members."
      />

      <ScaffoldSection
        title="Notification methods"
        description="Choose how warg reaches you. Notifications about held actions will always also appear in the console."
      >
        <SettingsCard mode="list">
          {CHANNELS.map((c) => (
            <ChannelRow key={c.label} {...c} />
          ))}
        </SettingsCard>
      </ScaffoldSection>

      <ScaffoldSection
        title="Personal preferences"
        description="What you're told about, and how often. These arrive with the Members + roles pass so they can be set per person."
      >
        <div className="rounded-xl border border-border bg-card">
          <div className="flex flex-col items-center gap-2.5 px-6 py-12 text-center">
            <span className="grid h-10 w-10 place-items-center rounded-xl border border-border text-faint">
              <BellSimple size={20} />
            </span>
            <p className="text-[13px] font-medium text-foreground">Coming soon</p>
            <p className="max-w-sm text-pretty text-[12.5px] leading-relaxed text-muted">
              Per-event preferences and digests will be set here once accounts are tied to people.
            </p>
          </div>
        </div>
      </ScaffoldSection>
    </ScaffoldContainer>
  );
}
