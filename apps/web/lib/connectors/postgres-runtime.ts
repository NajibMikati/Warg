/**
 * POSTGRES TRANSACTIONAL RUNNER — host-wired, dependency-free by default.
 *
 * The Postgres connector executes its inverse statements through a SqlRunner
 * the HOST provides; it never imports a driver itself (keeping the platform and
 * the test suite free of a DB dependency). A deployment that wants live SQL
 * compensation installs `pg`, points WARG_POSTGRES_URL at the customer's own
 * database (or a test DB in dev), and registers a runner here via
 * `setPostgresRunnerFactory`. Until then the connector records honestly instead
 * of guessing — it never fabricates a write it did not make.
 *
 * The runner MUST be transactional: it wraps the statements in BEGIN/COMMIT and
 * rolls back on any error, so a partial restore can never land.
 */

import type { SqlRunner } from "./types";

export type PostgresRunnerFactory = (connectionString: string) => SqlRunner | undefined;

let factory: PostgresRunnerFactory | null = null;

/** Wire a transactional runner factory (e.g. a pg Pool). Idempotent. */
export function setPostgresRunnerFactory(f: PostgresRunnerFactory | null): void {
  factory = f;
}

/** Build a transactional runner for one connection string, or undefined when none is wired. */
export function getPostgresRunner(connectionString: string | undefined): SqlRunner | undefined {
  if (!connectionString || !factory) return undefined;
  try {
    return factory(connectionString);
  } catch {
    return undefined;
  }
}
