/**
 * Connector OAuth (one-click connect via Nango) tests:
 *   • the descriptor auth block parses; api_key connectors are unaffected (parity);
 *   • /connect 302-redirects an oauth2 connector STRAIGHT to the provider (Nango),
 *     never to a warg interstitial; an api_key connector returns the key path;
 *   • /callback maps the token onto the connector's credentialKeys and encrypts it,
 *     and resolveCredentials then reads it IDENTICALLY to a pasted key;
 *   • Nango unconfigured → an oauth2 connector gracefully offers the api_key path;
 *   • tokens never appear in a redirect URL or in any log line.
 *
 * Runs against the dev file store in a temp dir; fetch is stubbed so Nango is
 * never actually contacted.
 */

import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const ACCOUNT = "default";
const GH_TOKEN = "gho_secrettoken_should_never_leak_1234";

let connectRoute: typeof import("../app/api/connectors/[id]/connect/route");
let callbackRoute: typeof import("../app/api/connectors/[id]/callback/route");
let store: typeof import("../lib/store");
let crypto: typeof import("../lib/crypto");
let credentials: typeof import("../lib/connectors/credentials");
let nango: typeof import("../lib/connectors/nango");
let github: typeof import("../lib/connectors/github");
let shopify: typeof import("../lib/connectors/shopify");
let stripe: typeof import("../lib/connectors/stripe");
let postgres: typeof import("../lib/connectors/postgres");

/** Every fetched URL, so we can prove no token ever appears in one. */
const fetchedUrls: string[] = [];

beforeAll(async () => {
  process.chdir(mkdtempSync(path.join(tmpdir(), "warg-oauth-")));
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.SUPABASE_ANON_KEY;
  delete process.env.INGEST_SECRET;
  process.env.APP_ENCRYPTION_KEY = "oauth-test-key";
  delete process.env.NANGO_HOST; // default https://api.nango.dev

  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: unknown) => {
      const u = String(url);
      fetchedUrls.push(u);
      if (u.includes("/connection/")) {
        // Nango returns the stored connection (token lives under credentials).
        return new Response(
          JSON.stringify({ credentials: { access_token: GH_TOKEN }, connection_config: {} }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      throw new Error(`unexpected fetch in test: ${u}`);
    }),
  );

  connectRoute = await import("../app/api/connectors/[id]/connect/route");
  callbackRoute = await import("../app/api/connectors/[id]/callback/route");
  store = await import("../lib/store");
  crypto = await import("../lib/crypto");
  credentials = await import("../lib/connectors/credentials");
  nango = await import("../lib/connectors/nango");
  github = await import("../lib/connectors/github");
  shopify = await import("../lib/connectors/shopify");
  stripe = await import("../lib/connectors/stripe");
  postgres = await import("../lib/connectors/postgres");
});

afterEach(() => {
  delete process.env.NANGO_SECRET_KEY;
});

describe("descriptor auth block (additive, non-breaking)", () => {
  it("oauth2 connectors declare a provider + token mapping onto existing keys", () => {
    expect(github.githubConnector.auth?.kind).toBe("oauth2");
    expect(github.githubConnector.auth?.provider).toBe("github");
    // The OAuth token maps onto the SAME credentialKey a paste fills.
    expect(github.githubConnector.auth?.tokenMapping?.token).toBe("credentials.access_token");
    expect(Object.keys(github.githubConnector.auth?.tokenMapping ?? {})).toEqual(
      github.githubConnector.credentialKeys,
    );
    expect(shopify.shopifyConnector.auth?.kind).toBe("oauth2");
  });

  it("api_key connectors are unchanged (no auth block ⇒ paste path)", () => {
    expect(stripe.stripeConnector.auth).toBeUndefined();
    expect(postgres.postgresConnector.auth).toBeUndefined();
    expect(nango.isOAuthConnector(stripe.stripeConnector)).toBe(false);
    expect(nango.isOAuthConnector(postgres.postgresConnector)).toBe(false);
    expect(nango.isOAuthConnector(github.githubConnector)).toBe(true);
  });
});

describe("/connect — direct redirect, graceful fallback", () => {
  it("302s an oauth2 connector STRAIGHT to the provider (Nango), no interstitial", async () => {
    process.env.NANGO_SECRET_KEY = "nango-secret";
    const res = await connectRoute.GET(
      new Request("http://localhost/api/connectors/github/connect?account_id=default"),
      { params: { id: "github" } },
    );
    expect(res.status).toBe(302);
    const loc = res.headers.get("location")!;
    expect(loc.startsWith("https://api.nango.dev/oauth/connect/github")).toBe(true);
    expect(loc).toContain("connection_id=default%3A%3Agithub");
    // NOT a warg page in between.
    expect(loc).not.toContain("/console/");
  });

  it("returns the api-key path for an api_key connector", async () => {
    process.env.NANGO_SECRET_KEY = "nango-secret";
    const res = await connectRoute.GET(
      new Request("http://localhost/api/connectors/postgres/connect?account_id=default"),
      { params: { id: "postgres" } },
    );
    expect(res.status).toBe(302);
    const loc = res.headers.get("location")!;
    expect(loc).toBe("http://localhost/console/settings/connectors?connect=postgres");
    expect(loc).not.toContain("nango");
  });

  it("falls back to the api-key path for oauth2 when Nango is unconfigured", async () => {
    // NANGO_SECRET_KEY unset (afterEach clears it).
    const res = await connectRoute.GET(
      new Request("http://localhost/api/connectors/github/connect?account_id=default"),
      { params: { id: "github" } },
    );
    expect(res.status).toBe(302);
    const loc = res.headers.get("location")!;
    expect(loc).toBe("http://localhost/console/settings/connectors?connect=github");
    expect(loc).not.toContain("nango");
  });
});

describe("/callback — token → credentialKeys, indistinguishable from a paste", () => {
  it("maps the granted token onto the connector's config and persists it encrypted", async () => {
    process.env.NANGO_SECRET_KEY = "nango-secret";
    const res = await callbackRoute.GET(
      new Request("http://localhost/api/connectors/github/callback?account_id=default"),
      { params: { id: "github" } },
    );
    expect(res.status).toBe(302);
    const loc = res.headers.get("location")!;
    expect(loc).toBe("http://localhost/console/settings/connectors?connected=github");

    // The persisted blob decrypts to exactly the credentialKeys a paste would write.
    const ciphertext = await store.getStore().getConnectorCiphertext(ACCOUNT, "github");
    expect(ciphertext).toBeTruthy();
    const oauthConfig = JSON.parse(crypto.decryptSecret(ciphertext!)) as Record<string, unknown>;
    expect(oauthConfig).toEqual({ token: GH_TOKEN });

    // The "can't tell the difference" test: resolveCredentials reads an OAuth-written
    // config and a hand-pasted config identically.
    const fromOAuth = credentials.resolveCredentials(github.githubConnector, oauthConfig);
    const fromPaste = credentials.resolveCredentials(github.githubConnector, { token: GH_TOKEN });
    expect(fromOAuth).toEqual(fromPaste);
    expect(fromOAuth.ok && fromOAuth.credentials.token).toBe(GH_TOKEN);
  });

  it("falls back (error path) when Nango is unconfigured, without writing anything", async () => {
    const res = await callbackRoute.GET(
      new Request("http://localhost/api/connectors/shopify/callback?account_id=default"),
      { params: { id: "shopify" } },
    );
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toContain("error=oauth_unconfigured");
    // Nothing persisted for shopify.
    expect(await store.getStore().getConnectorCiphertext(ACCOUNT, "shopify")).toBeNull();
  });
});

describe("token never leaks (urls + logs)", () => {
  it("no fetched URL and no redirect URL ever contains the token", () => {
    for (const u of fetchedUrls) expect(u).not.toContain(GH_TOKEN);
  });

  it("the connect URL carries no token (there is none yet at connect time)", async () => {
    process.env.NANGO_SECRET_KEY = "nango-secret";
    const res = await connectRoute.GET(
      new Request("http://localhost/api/connectors/github/connect?account_id=default"),
      { params: { id: "github" } },
    );
    expect(res.headers.get("location")).not.toContain(GH_TOKEN);
  });

  it("callback logs nothing containing the token", async () => {
    process.env.NANGO_SECRET_KEY = "nango-secret";
    const logged: string[] = [];
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation((...args: unknown[]) => {
        logged.push(args.map(String).join(" "));
      }),
    );
    try {
      await callbackRoute.GET(
        new Request("http://localhost/api/connectors/github/callback?account_id=default"),
        { params: { id: "github" } },
      );
    } finally {
      spies.forEach((s) => s.mockRestore());
    }
    for (const line of logged) expect(line).not.toContain(GH_TOKEN);
  });
});

describe("pure token mapping + normalize", () => {
  it("shopify builds a full shop domain from a Nango subdomain", () => {
    const config = nango.mapConnectionToConfig(shopify.shopifyConnector.auth!, {
      credentials: { access_token: "shpat_x" },
      connection_config: { subdomain: "acme-store" },
    });
    expect(config.access_token).toBe("shpat_x");
    expect(config.shop).toBe("acme-store.myshopify.com");
  });

  it("leaves an already-qualified domain untouched", () => {
    const config = nango.mapConnectionToConfig(shopify.shopifyConnector.auth!, {
      credentials: { access_token: "shpat_x" },
      connection_config: { subdomain: "acme.myshopify.com" },
    });
    expect(config.shop).toBe("acme.myshopify.com");
  });
});
