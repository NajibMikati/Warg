/**
 * POSTGRES CONNECTOR — the careful one.
 *
 * Every governed write is expected to capture the prior row state BEFORE it
 * runs. The inverse RESTORES that captured state inside a single transaction:
 *
 *   • update_record — restore the previous column values (UPDATE … WHERE pk).
 *   • create_record — re-insert a row that was deleted (INSERT …).
 *   • delete_record — remove a row that was created (DELETE … WHERE pk).
 *
 * THE HARD RULE: Postgres NEVER acts destructively without a confirmed captured
 * prior state. If no prior state was captured, every inverse REFUSES (a decline,
 * recorded mode) rather than guess. Identifiers are validated; all values are
 * bound as positional parameters, never interpolated. Execution goes through a
 * transactional SqlRunner the host wires to the customer's own DB (or a test DB
 * via WARG_POSTGRES_URL) — the connector imports no driver itself.
 */

import type { CompensationContext, CompensationResult } from "@accountability/core";
import { str } from "./http";
import type {
  CompensationPlan,
  Connector,
  ConnectorRuntime,
  InverseOutcome,
  PriorState,
  SqlStatement,
} from "./types";

const REFUSE =
  "Postgres refuses to act: no confirmed prior row state was captured before the write. It will not guess.";

/** Postgres identifier (optionally schema-qualified). Anything else is rejected. */
function ident(name: unknown): string | null {
  if (typeof name !== "string") return null;
  const parts = name.split(".");
  if (parts.length > 2) return null;
  for (const p of parts) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(p)) return null;
  }
  return parts.map((p) => `"${p}"`).join(".");
}

function pkOf(ctx: CompensationContext): { column: string; raw: string } | null {
  const inputs = ctx.compensation.inputs ?? {};
  const original = (ctx.original?.inputs ?? {}) as Record<string, unknown>;
  const rawColumn = (inputs.pk_column ?? original.pk_column ?? "id") as unknown;
  const column = ident(rawColumn);
  return column ? { column, raw: typeof rawColumn === "string" ? rawColumn : "id" } : null;
}

function tableOf(ctx: CompensationContext): string | null {
  const inputs = ctx.compensation.inputs ?? {};
  const original = (ctx.original?.inputs ?? {}) as Record<string, unknown>;
  return ident(inputs.table ?? original.table);
}

function idValue(ctx: CompensationContext, prior: PriorState, pkRaw: string): unknown {
  const inputs = ctx.compensation.inputs ?? {};
  const original = (ctx.original?.inputs ?? {}) as Record<string, unknown>;
  return (
    inputs.id ??
    inputs.record_id ??
    original.id ??
    original.record_id ??
    (prior ? prior[pkRaw] : undefined)
  );
}

function restorePlan(ctx: CompensationContext, prior: PriorState): InverseOutcome {
  if (!prior || Object.keys(prior).length === 0) return { decline: REFUSE };
  const table = tableOf(ctx);
  const pk = pkOf(ctx);
  if (!table || !pk) return { decline: "Postgres needs a valid table and primary key column." };
  const id = idValue(ctx, prior, pk.raw);
  if (id === undefined || id === null) return { decline: "Postgres needs the row id to restore it." };

  const cols = Object.keys(prior).filter((c) => c !== pk.raw && ident(c) !== null);
  if (cols.length === 0) return { decline: "No prior column values were captured to restore." };

  const set = cols.map((c, i) => `${ident(c)} = $${i + 1}`).join(", ");
  const text = `UPDATE ${table} SET ${set} WHERE ${pk.column} = $${cols.length + 1}`;
  const params = [...cols.map((c) => prior[c]), id];
  return {
    summary: "postgres.restore_row",
    destructive: true,
    request: { statements: [{ text, params }] },
  };
}

function reinsertPlan(ctx: CompensationContext, prior: PriorState): InverseOutcome {
  if (!prior || Object.keys(prior).length === 0) return { decline: REFUSE };
  const table = tableOf(ctx);
  if (!table) return { decline: "Postgres needs a valid table to re-insert the row." };
  const cols = Object.keys(prior).filter((c) => ident(c) !== null);
  if (cols.length === 0) return { decline: "No prior row was captured to re-insert." };
  const columnList = cols.map((c) => ident(c)).join(", ");
  const placeholders = cols.map((_, i) => `$${i + 1}`).join(", ");
  const text = `INSERT INTO ${table} (${columnList}) VALUES (${placeholders})`;
  const params = cols.map((c) => prior[c]);
  return {
    summary: "postgres.reinsert_row",
    destructive: true,
    request: { statements: [{ text, params }] },
  };
}

function deletePlan(ctx: CompensationContext, prior: PriorState): InverseOutcome {
  // Removing a row the agent created. Requires a confirmed captured row so we
  // delete EXACTLY what was written, never a guessed match.
  if (!prior || Object.keys(prior).length === 0) return { decline: REFUSE };
  const table = tableOf(ctx);
  const pk = pkOf(ctx);
  if (!table || !pk) return { decline: "Postgres needs a valid table and primary key column." };
  const id = idValue(ctx, prior, pk.raw);
  if (id === undefined || id === null) return { decline: "Postgres needs the row id to delete it." };
  const text = `DELETE FROM ${table} WHERE ${pk.column} = $1`;
  return {
    summary: "postgres.delete_row",
    destructive: true,
    request: { statements: [{ text, params: [id] }] },
  };
}

export const postgresConnector: Connector = {
  id: "postgres",
  name: "Postgres",
  category: "Data",
  capabilities: ["compensates"],
  apiBaseEnv: "WARG_POSTGRES_URL",
  credentialKeys: ["connection_string"],
  actions: [
    { type: "update_record", compensable: true, destructive: true, inverse: restorePlan },
    { type: "create_record", compensable: true, destructive: true, inverse: reinsertPlan },
    { type: "delete_record", compensable: true, destructive: true, inverse: deletePlan },
  ],

  async perform(
    plan: CompensationPlan,
    _ctx: CompensationContext,
    runtime: ConnectorRuntime,
  ): Promise<CompensationResult> {
    const statements = (plan.request.statements ?? []) as SqlStatement[];
    if (!runtime.sql) {
      // No transactional runner wired (e.g. no DB configured): record, don't guess.
      return {
        executed: false,
        outcome: {
          reason: "No Postgres transactional runner is configured; recording without acting.",
        },
      };
    }
    try {
      const result = await runtime.sql(statements);
      if (result.ok) {
        return {
          executed: true,
          outcome: {
            statements: statements.length,
            ...(result.rowsAffected !== undefined ? { rows_affected: result.rowsAffected } : {}),
          },
        };
      }
      return {
        executed: false,
        outcome: { statements: statements.length },
        error: result.error ?? "Postgres transaction failed.",
      };
    } catch (err) {
      return {
        executed: false,
        outcome: {},
        error: `Postgres transaction failed: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  },
};
