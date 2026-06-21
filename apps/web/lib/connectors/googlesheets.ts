/**
 * GOOGLE SHEETS CONNECTOR - the cleanest reversibility demo.
 *
 * Spreadsheet edits are genuinely reversible: an append can be cleared, and an
 * update can be restored to the exact prior values warg captured before the
 * write. Like Postgres, this connector REFUSES to guess - it acts only when it
 * has the coordinates (spreadsheet + range) and, for a restore, the captured
 * prior values. Otherwise it declines (recorded mode), never a fabricated undo.
 *
 * It executes through Composio's tool API (GOOGLESHEETS_*) rather than a stored
 * Google token: Google access tokens expire hourly, so Composio holds and
 * refreshes the connection while warg supplies the account's user id at call
 * time. The connector therefore declares no credentialKeys - the connection
 * itself is the credential.
 *
 * Compensating actions it owns (deliberately distinct names so it never shadows
 * Postgres' generic create/update/delete_record):
 *   - clear_sheet_values   reverses an append/write (clear the written range)
 *   - restore_sheet_values reverses an update (rewrite the captured prior values)
 */

import type { CompensationContext, CompensationResult } from "@accountability/core";
import { str } from "./http";
import { executeComposioTool } from "./composio-execute";
import type {
  CompensationPlan,
  Connector,
  ConnectorRuntime,
  InverseOutcome,
  PriorState,
} from "./types";

/** spreadsheet id from the compensation inputs or the original event. */
function sheetCoords(ctx: CompensationContext): { spreadsheetId: string | null } {
  const inputs = ctx.compensation.inputs ?? {};
  const original = (ctx.original?.inputs ?? {}) as Record<string, unknown>;
  return {
    spreadsheetId: str(
      inputs.spreadsheet_id ?? inputs.spreadsheetId ?? original.spreadsheet_id ?? original.spreadsheetId,
    ),
  };
}

/** Reverse an append/write by clearing the A1 range it wrote. */
function clearValuesPlan(ctx: CompensationContext): InverseOutcome {
  const inputs = ctx.compensation.inputs ?? {};
  const original = (ctx.original?.inputs ?? {}) as Record<string, unknown>;
  const originalOutcome = (ctx.original?.outcome ?? {}) as Record<string, unknown>;
  const { spreadsheetId } = sheetCoords(ctx);
  // The written range is the only safe target: prefer the range the write
  // reported (updated_range/updatedRange in the outcome), then an explicit range.
  const range = str(
    inputs.range ??
      inputs.updated_range ??
      originalOutcome.updated_range ??
      originalOutcome.updatedRange ??
      original.range,
  );
  if (!spreadsheetId || !range) {
    return {
      decline:
        "Google Sheets needs the spreadsheet id and the written range to clear an append.",
    };
  }
  return {
    summary: "googlesheets.clear_values",
    destructive: true,
    request: {
      tool: "GOOGLESHEETS_CLEAR_VALUES",
      args: { spreadsheet_id: spreadsheetId, range },
      outcome: { sheet_range: `${spreadsheetId}!${range}` },
    },
  };
}

/** Reverse an update by rewriting the captured prior values into the same cells. */
function restoreValuesPlan(ctx: CompensationContext, priorState: PriorState): InverseOutcome {
  const inputs = ctx.compensation.inputs ?? {};
  const original = (ctx.original?.inputs ?? {}) as Record<string, unknown>;
  const { spreadsheetId } = sheetCoords(ctx);
  // Prior cell values must have been captured before the write; this connector
  // refuses to invent them (it cannot know what the cells held).
  const prior = (priorState ?? {}) as Record<string, unknown>;
  const values =
    asMatrix(prior.values) ??
    asMatrix((inputs as { _previous_values?: unknown })._previous_values) ??
    asMatrix(prior);
  const sheetName = str(prior.sheet_name ?? inputs.sheet_name ?? original.sheet_name);
  const firstCell = str(
    prior.first_cell_location ?? inputs.first_cell_location ?? original.first_cell_location,
  );
  if (!spreadsheetId || !values) {
    return {
      decline:
        "Google Sheets has no confirmed prior cell values to restore, so it will not guess.",
    };
  }
  return {
    summary: "googlesheets.restore_values",
    destructive: true,
    request: {
      tool: "GOOGLESHEETS_VALUES_UPDATE",
      args: {
        spreadsheet_id: spreadsheetId,
        sheet_name: sheetName ?? undefined,
        first_cell_location: firstCell ?? undefined,
        values,
      },
      outcome: { sheet_restored: spreadsheetId },
    },
  };
}

/** Coerce a captured value into a 2D string/number matrix, or null. */
function asMatrix(v: unknown): unknown[][] | null {
  if (!Array.isArray(v) || v.length === 0) return null;
  if (Array.isArray(v[0])) return v as unknown[][];
  return null;
}

export const googleSheetsConnector: Connector = {
  id: "googlesheets",
  name: "Google Sheets",
  category: "Productivity",
  capabilities: ["compensates"],
  // No stored token: Composio holds and refreshes the Google connection. The
  // connection row (saved at OAuth callback) is the only credential.
  credentialKeys: [],
  auth: {
    kind: "oauth2",
    composioApp: "googlesheets",
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  },
  actions: [
    { type: "clear_sheet_values", compensable: true, destructive: true, inverse: clearValuesPlan },
    {
      type: "restore_sheet_values",
      compensable: true,
      destructive: true,
      inverse: restoreValuesPlan,
    },
  ],

  async perform(
    plan: CompensationPlan,
    _ctx: CompensationContext,
    runtime: ConnectorRuntime,
  ): Promise<CompensationResult> {
    const userId = runtime.composio?.userId;
    if (!userId) {
      return {
        executed: false,
        outcome: { reason: "Google Sheets connection is unavailable (Composio not configured)." },
      };
    }
    const req = plan.request as {
      tool: string;
      args: Record<string, unknown>;
      outcome?: Record<string, unknown>;
    };
    const result = await executeComposioTool({
      userId,
      toolSlug: req.tool,
      args: req.args,
      fetchImpl: runtime.fetchImpl,
    });
    if (!result.ok) {
      return {
        executed: false,
        outcome: { reason: "Google Sheets compensation did not execute.", ...(req.outcome ?? {}) },
        error: result.error,
      };
    }
    return { executed: true, outcome: { ...(req.outcome ?? {}), composio: req.tool } };
  },
};
