import { NextResponse } from "next/server";
import { runCausalGraph } from "@/lib/reversibility";

export const dynamic = "force-dynamic";

/**
 * GET — the causal dependency graph for a session: nodes (actions) and edges
 * (an action depends on an earlier one that touched the same entity or produced
 * an id it used). Backs the causal-graph visualization.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const accountId = url.searchParams.get("account_id") ?? "default";
  const sessionId = url.searchParams.get("session_id");
  if (!sessionId) {
    return NextResponse.json({ error: "missing_session_id" }, { status: 400 });
  }
  try {
    const graph = await runCausalGraph(accountId, sessionId);
    return NextResponse.json(graph);
  } catch (err) {
    return NextResponse.json(
      { error: "graph_failed", message: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
