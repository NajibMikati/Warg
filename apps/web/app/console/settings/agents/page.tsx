import { Sparkle, Lightning, GraduationCap } from "@phosphor-icons/react/dist/ssr";
import {
  PageHeader,
  ScaffoldContainer,
  ScaffoldSection,
  StatusChip,
  Switch,
  ReservedPanel,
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
        description="The warg agent's identity, skills, and automations."
      />

      <ScaffoldSection
        title="warg agent"
        description="The built-in assistant — a workspace actor, not just a chat box."
      >
        <div className="rounded-surface border border-border bg-card">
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
                Reads your agents, runs, approvals, and integrity. On for every workspace during
                the beta; acting on records arrives in a later pass.
              </p>
            </div>
            {/* The agent IS live (Ask warg reads this workspace today), so the
                switch shows ON — a control saying "off" about a running agent
                would be lying. Locked until per-workspace opt-out ships. */}
            <Switch checked disabled label="warg agent enabled" />
          </div>
        </div>
      </ScaffoldSection>

      <ScaffoldSection
        title="Skills"
        description="Scoped, opt-in capabilities — audited like any other actor."
      >
        <ReservedPanel
          compact
          icon={<GraduationCap size={18} />}
          note="When the agent ships, its skills are configured here, granted, scoped, and revocable per workspace."
        />
      </ScaffoldSection>

      <ScaffoldSection
        title="Automations"
        description="Standing instructions that let the agent act on its own within policy."
      >
        <ReservedPanel
          compact
          icon={<Lightning size={18} />}
          note="Plan-gated. Define when the agent runs unattended and what it's allowed to do without a human in the loop."
        />
      </ScaffoldSection>
    </ScaffoldContainer>
  );
}
