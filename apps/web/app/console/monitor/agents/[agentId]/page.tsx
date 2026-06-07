import { AgentDetail } from "./agent-detail";

/*
 * Agent detail — an agent's first-class home (identity, verified status, KPIs,
 * the rules that govern it, recent runs and activity). The agent_id comes
 * straight from the route (URL-decoded), so any agent the account has sent
 * events under is reachable with no list to keep in sync.
 */
export default function AgentDetailPage({
  params,
}: {
  params: { agentId: string };
}) {
  return <AgentDetail agentId={decodeURIComponent(params.agentId)} />;
}
