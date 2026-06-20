/**
 * GITHUB CONNECTOR — clean, naturally-idempotent inverses.
 *
 * The inverses GitHub can perform without guessing:
 *   • close_pull_request — reverses opening a PR (PATCH state=closed).
 *   • close_issue        — reverses opening an issue (PATCH state=closed).
 *   • delete_ref         — reverses creating a branch/ref it pushed
 *                          (DELETE the ref it created — removes only what the
 *                          agent added, so it is not destructive of prior state).
 *
 * Each call uses the CUSTOMER's GitHub token. Re-closing an already-closed PR
 * or re-deleting a missing ref is a no-op on GitHub's side, so the inverses are
 * safe to repeat under the same idempotency key.
 */

import type { CompensationContext, CompensationResult } from "@accountability/core";
import { performHttpPlan, str } from "./http";
import type { CompensationPlan, Connector, ConnectorRuntime, InverseOutcome } from "./types";

const GITHUB_API = "https://api.github.com";

/** owner/repo from either the compensation inputs or the original event. */
function repoCoords(ctx: CompensationContext): { owner: string | null; repo: string | null } {
  const original = (ctx.original?.inputs ?? {}) as Record<string, unknown>;
  const inputs = ctx.compensation.inputs ?? {};
  return {
    owner: str(inputs.owner ?? original.owner),
    repo: str(inputs.repo ?? original.repo ?? original.repository),
  };
}

function num(v: unknown): string | null {
  if (typeof v === "number" && Number.isInteger(v) && v > 0) return String(v);
  return str(v);
}

function closePlan(kind: "pulls" | "issues", label: string) {
  return (ctx: CompensationContext): InverseOutcome => {
    const { owner, repo } = repoCoords(ctx);
    const inputs = ctx.compensation.inputs ?? {};
    const original = (ctx.original?.inputs ?? {}) as Record<string, unknown>;
    const number = num(inputs.number ?? inputs.pull_number ?? inputs.issue_number ?? original.number);
    if (!owner || !repo || !number) {
      return { decline: `GitHub needs owner, repo, and a ${label} number to close it.` };
    }
    return {
      summary: `github.close_${label}`,
      destructive: false,
      request: {
        method: "PATCH",
        path: `/repos/${owner}/${repo}/${kind}/${number}`,
        json: { state: "closed" },
        outcome: { github_resource: `${owner}/${repo}#${number}` },
      },
    };
  };
}

function deleteRefPlan(ctx: CompensationContext): InverseOutcome {
  const { owner, repo } = repoCoords(ctx);
  const inputs = ctx.compensation.inputs ?? {};
  const original = (ctx.original?.inputs ?? {}) as Record<string, unknown>;
  const branch = str(inputs.branch ?? inputs.ref ?? original.branch ?? original.ref);
  if (!owner || !repo || !branch) {
    return { decline: "GitHub needs owner, repo, and the branch/ref it created to delete it." };
  }
  const ref = branch.replace(/^refs\/heads\//, "");
  return {
    summary: "github.delete_ref",
    destructive: false,
    request: {
      method: "DELETE",
      path: `/repos/${owner}/${repo}/git/refs/heads/${encodeURIComponent(ref)}`,
      outcome: { github_ref: `${owner}/${repo}@${ref}` },
    },
  };
}

export const githubConnector: Connector = {
  id: "github",
  name: "GitHub",
  category: "Developer",
  capabilities: ["compensates", "captures"],
  apiBase: GITHUB_API,
  apiBaseEnv: "WARG_GITHUB_API_BASE",
  credentialKeys: ["token"],
  // One-click OAuth: the granted access token populates `token`, the exact same
  // key a pasted PAT writes. perform() and resolveCredentials never change.
  auth: {
    kind: "oauth2",
    provider: "github",
    scopes: ["repo"],
    tokenMapping: { token: "credentials.access_token" },
  },
  actions: [
    {
      type: "close_pull_request",
      compensable: true,
      destructive: false,
      inverse: closePlan("pulls", "pull_request"),
    },
    { type: "close_issue", compensable: true, destructive: false, inverse: closePlan("issues", "issue") },
    { type: "delete_ref", compensable: true, destructive: false, inverse: deleteRefPlan },
  ],

  async perform(
    plan: CompensationPlan,
    _ctx: CompensationContext,
    runtime: ConnectorRuntime,
  ): Promise<CompensationResult> {
    return performHttpPlan(plan, {
      connectorName: "GitHub",
      apiBase: runtime.apiBase,
      headers: {
        authorization: `Bearer ${runtime.credentials.token}`,
        accept: "application/vnd.github+json",
        "x-github-api-version": "2022-11-28",
        "user-agent": "warg-connector",
      },
      idempotencyKey: _ctx.idempotency_key,
      fetchImpl: runtime.fetchImpl,
    });
  },
};
