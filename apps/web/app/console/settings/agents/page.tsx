import { Sparkle, Lightning, GraduationCap } from "@phosphor-icons/react/dist/ssr";
import {
  PageHeader,
  ScaffoldContainer,
  ScaffoldSection,
  StatusChip,
  Switch,
} from "../ui";

/*
 * SETTINGS ▸ AI & AGENTS, the warg agent's configuration home (Linear's
 * "AI & Agents"). warg's agent is a first-class workspace ACTOR, a teammate you
 * can ask, @-mention, and assign work to, not a corner chat widget. Its
 * conversational surface ("Ask warg") lives bottom-right of the canvas; THIS is
 * where its identity, skills, and automations are governed.
 *
 * Reserved/placeholder for now: the seam exists so the agent has a real home (not
 * an orphan widget) and grows here in its own deliberate pass, plan-gated, with
 * skills + automations, mirroring Linear's model. Authored from the settings
 * primitives; no improvised agent UX beyond this shell.
 */
export default function AgentsSettingsPage() {
  return (
    <ScaffoldContainer>
      <PageHeader
        title="AI & Agents"
        description="warg's agent is a workspace teammate, ask it questions, @-mention it on a run or approval, and delegate work. Configure its identity, skills, and automations here."
      />

      <ScaffoldSection
        title="warg agent"
        description="The built-in assistant. It appears as an actor across the workspace, on the records it touches and in the Ask warg panel, not only as a chat box."
      >
        <div className="rounded-xl border border-border bg-card">
          <div className="flex min-h-[56px] items-center gap-3 px-4 py-3.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent/10 text-accent">
              <Sparkle size={18} weight="fill" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-medium text-foreground">warg</span>
                <StatusChip tone="accent">Beta</StatusChip>
              </div>
              <p className="mt-0.5 text-[12px] text-muted">
                Reads your agents, runs, approvals, and integrity. Acting on records arrives in a
                later pass.
              </p>
            </div>
            <Switch checked={false} disabled label="Enable warg agent" />
          </div>
        </div>
      </ScaffoldSection>

      <ScaffoldSection
        title="Skills"
        description="Scoped capabilities the agent may use, querying runs, triaging approvals, explaining a reversal. Each skill is opt-in and audited like any other actor."
      >
        <ReservedCard
          icon={<GraduationCap size={18} />}
          title="Skills arrive with the agent"
          body="When the agent ships, its skills are configured here, granted, scoped, and revocable per workspace."
        />
      </ScaffoldSection>

      <ScaffoldSection
        title="Automations"
        description="Standing instructions that let the agent act on its own within policy, always inside warg's approval + integrity guarantees."
      >
        <ReservedCard
          icon={<Lightning size={18} />}
          title="Automations arrive with the agent"
          body="Plan-gated. Define when the agent runs unattended and what it's allowed to do without a human in the loop."
        />
      </ScaffoldSection>
    </ScaffoldContainer>
  );
}

/** A reserved-section placeholder, names what will live here without pretending
 *  it's built (consistent with the rest of the console's authored empty states). */
function ReservedCard({
  icon,
  title,
  body,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-card">
      <div className="flex flex-col items-center gap-2.5 py-10 text-center">
        <span className="grid h-10 w-10 place-items-center rounded-lg border border-border text-faint">
          {icon}
        </span>
        <p className="text-[13px] font-medium text-foreground">{title}</p>
        <p className="max-w-sm text-pretty text-[13px] text-muted">{body}</p>
      </div>
    </div>
  );
}
