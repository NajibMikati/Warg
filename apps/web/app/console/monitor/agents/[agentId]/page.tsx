import { EventsView } from "../../../events-view";

/*
 * Agent drill-in — the same events grid + runs timeline, locked to one agent.
 * The agent_id is taken straight from the route (URL-decoded), so any agent the
 * account has sent events under is reachable — no list to keep in sync.
 */
export default function AgentDetailPage({
  params,
}: {
  params: { agentId: string };
}) {
  const agentId = decodeURIComponent(params.agentId);
  return <EventsView fixedAgentId={agentId} />;
}
