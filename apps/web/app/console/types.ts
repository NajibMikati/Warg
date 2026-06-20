import type { Status } from "@/components/badges";

/**
 * The canonical run read-model lives in lib/run.ts (one definition, derived from
 * events). Re-exported here so console views can import it alongside AgentEvent.
 */
export type { Run, RunSummary, RunStatus, RunIntegrity } from "@/lib/run";

/** The client-side shape of an event row, shared across console views. */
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
