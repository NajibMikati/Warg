# AGENTS.md

## Cursor Cloud specific instructions

These notes capture non-obvious gotchas for developing this repo (`warg`, a pnpm
workspace; Node 22, pnpm 11.1.2). Standard commands live in `README.md` and the
`package.json` scripts — prefer those; only the caveats below are non-obvious.

### Services / how to run

- **`web` (the product)** — the Next.js console + every API route. Run `pnpm web`
  → http://localhost:3000/console. It runs with **zero config**: with no Supabase
  env vars it falls back to a local file store (`.local-store/`), so the full
  record → intercept → approve → reverse → prove loop works out of the box. All
  the `.env.example` keys (Supabase, `APP_ENCRYPTION_KEY`, `ANTHROPIC_API_KEY`,
  Composio, Slack, etc.) are optional and degrade gracefully.
- **`@accountability/core`** must be built before the web app / demos consume it
  (it resolves to `packages/core/dist`). See the build caveat below.
- Optional: `pnpm demo:openai` / `pnpm demo:langchain` (need LLM provider keys),
  `pnpm test-agents`, and the standalone `apps/docs` site (its own install, it is
  excluded from the workspace).

### Dependency install caveat (important)

pnpm 11.1.2 flags esbuild's (no-op) build script as an "ignored build" and makes
`pnpm install` **exit 1 on reruns** (`ERR_PNPM_IGNORED_BUILDS`). The repo's
intended fixes for this — `.npmrc verify-deps-before-run=false` and
`pnpm-workspace.yaml onlyBuiltDependencies: [esbuild]` — are **not honored** by
this pnpm version. The startup update script already works around it by running:

```
pnpm install --config.dangerouslyAllowAllBuilds=true
```

If you ever reinstall dependencies by hand, use that same flag (esbuild's build
is a no-op; its binary ships via a platform package). After it runs once, the
build is recorded as done, so plain `pnpm web` / `pnpm test` no longer trip the
pre-run deps check.

### Build caveat (root `pnpm build` is fragile)

The root script is `pnpm -r --filter ./packages/* build`. In a shell that
glob-expands, `./packages/*` expands before pnpm parses it and the run fails with
`ERR_PNPM_RECURSIVE_RUN_NO_SCRIPT`. Build with the glob quoted, or build a package
directly:

```
pnpm -r --filter "./packages/*" build      # both packages
pnpm --filter @accountability/core build   # just core (what the web app needs)
```

### Lint caveat

`pnpm --filter web lint` (`next lint`) is **interactive and unconfigured** — there
is no ESLint config in the repo, so it prompts "How would you like to configure
ESLint?" and cannot be run non-interactively as-is.

### Tests

`pnpm test` runs the core vitest suite then the web vitest suite (151 tests).
The `[warg:...] engine boom` / `APP_ENCRYPTION_KEY unset` lines in test output are
intentional fail-closed/ephemeral-key test paths, not failures.
