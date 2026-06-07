/*
 * Environment loading + config. Reads test-agents/.env (if present) without any
 * dependency, then exposes a typed config the rest of the suite uses.
 */

import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const envPath = resolve(here, "../../.env");

// Node 20.12+/22 ships process.loadEnvFile; fall back to a no-op if missing.
const loadEnvFile = (process as unknown as { loadEnvFile?: (p: string) => void }).loadEnvFile;
if (existsSync(envPath) && typeof loadEnvFile === "function") {
  try {
    loadEnvFile(envPath);
  } catch {
    /* malformed .env — rely on the ambient environment */
  }
}

function clean(v: string | undefined): string {
  return (v ?? "").trim();
}

const providerName = (clean(process.env["LLM_PROVIDER"]) || "openai").toLowerCase();
const isAnthropic = providerName === "anthropic";

export const config = {
  baseUrl: clean(process.env["WARG_BASE_URL"]) || "http://localhost:3000",
  account: clean(process.env["WARG_ACCOUNT"]) || "default",
  wargKey: clean(process.env["WARG_API_KEY"]) || null,
  ingestSecret: clean(process.env["INGEST_SECRET"]) || null,
  provider: providerName,
  // The provider key the runner pushes into warg (encrypted) so the gateway can
  // forward real completions. Reads the var that matches LLM_PROVIDER.
  providerKey:
    (isAnthropic
      ? clean(process.env["ANTHROPIC_API_KEY"])
      : clean(process.env["OPENAI_API_KEY"])) || null,
  // Kept for back-compat with the OpenAI-only agents.
  openaiKey: clean(process.env["OPENAI_API_KEY"]) || null,
  model: isAnthropic
    ? clean(process.env["ANTHROPIC_MODEL"]) || "claude-3-5-sonnet-20241022"
    : clean(process.env["OPENAI_MODEL"]) || "gpt-4o-mini",
};

export type Config = typeof config;

export const eventsEndpoint = () => `${config.baseUrl}/api/events`;
export const policiesEndpoint = () => `${config.baseUrl}/api/policies`;
export const gatewayChatUrl = () => `${config.baseUrl}/api/gateway/v1/chat/completions`;
/** Anthropic-native messages endpoint (real tool-use completions). */
export const gatewayMessagesUrl = () => `${config.baseUrl}/api/gateway/v1/messages`;
