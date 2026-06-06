"use client";

/*
 * EVENTS (account-wide). The events grid + runs timeline live in <EventsView>,
 * which is reused — unscoped here, and locked to one agent under
 * /console/agents/[agentId]. The AgentEvent type is defined here because both
 * runs.tsx and event-format.ts import it from "./page".
 */

import { EventsView } from "./events-view";
import type { Status } from "@/components/badges";

export interface AgentEvent {
  id: string;
  timestamp: string;
  agent_id: string;
  session_id: string;
  action_type: string;
  tool_name: string | null;
  inputs: Record<string, unknown>;
  reasoning: string | null;
  authority: string;
  outcome: Record<string, unknown>;
  status: Status;
  metadata: Record<string, unknown>;
  prev_hash: string | null;
  hash: string | null;
}

export default function EventsPage() {
  return <EventsView />;
}
