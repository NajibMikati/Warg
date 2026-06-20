/**
 * Connector OAuth (one-click connect via Composio) tests:
 *   • the descriptor auth block parses; api_key connectors are unaffected (parity);
 *   • /connect 302-redirects an oauth2 connector STRAIGHT to the provider consent
 *     URL Composio returns, never to a warg interstitial; an api_key connector
 *     returns the key path;
 *   • /callback maps the granted connection onto the connector's credentialKeys and
 *     encrypts it, and resolveCredentials then reads it IDENTICALLY to a pasted key;
 *   • per-account isolation: account A's connection never resolves account B's creds;
 *   • Composio unconfigured → an oauth2 connector gracefully offers the api_key path;
 *   • tokens never appear in a redirect URL or in any log line.
 *
 * Runs against the dev file store in a temp dir; fetch is stubbed so Composio is
 * never actually contacted. The stub keys the returned token off the request's
 * user_id, which is how it proves per-account isolation.
 */

import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const ACCOUNT_A = "default";
const ACCOUNT_B = "second-account";
const CONSENT_URL = "https://github.com/login/oauth/authorize?client_id=warg&state=xyz";

/** Per-account tokens. The stub returns the token for whichever user_id it sees. */
const TOKEN: Record<string, string> = {
  "warg:default": "gho_token_for_account_A_never_leak_AAAA",
  "warg:second-account": "gho_token_for_account_B_never_leak_BBBB",
};

let connectRoute: typeof import("../app/api/connectors/[id]/connect/route");
let callbackRoute: typeof import("../app/api/connectors/[id]/callback/route");
let store: typeof import("../lib/store");
let crypto: typeof import("../lib/crypto");
let credentials: typeof import("../lib/connectors/credentials");
let composio: typeof import("../lib/connectors/composio");
let github: typeof import("../lib/connectors/github");
let shopify: typeof import("../lib/connectors/shopify");
let stripe: typeof import("../lib/connectors/stripe");
let postgres: typeof import("../lib/connectors/postgres");

/** Every fetched URL, so we can prove no token ever appears in one. */
const fetchedUrls: string[] = [];

/** Turn the configured Composio env on (key + per-app auth config ids). */
function enableComposio(): void {
  process.env.COMPOSIO_API_KEY = "composio-secret";
  process.env.COMPOSIO_GITHUB_AUTH_CONFIG_ID = "ac_github_test";
  process.env.COMPOSIO_SHOPIFY_AUTH_CONFIG_ID = "ac_shopify_test";
}

beforeAll(async () => {
  process.chdir(mkdtempSync(path.join(tmpdir(), "warg-oauth-")));
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.SUPABASE_ANON_KEY;
  delete process.env.INGEST_SECRET;
  process.env.APP_ENCRYPTION_KEY = "oauth-test-key";
  delete process.env.COMPOSIO_BASE_URL; // default https://backend.composio.dev

  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: unknown, init?: RequestInit) => {
      const u = String(url);
      fetchedUrls.push(u);

      // initiate → return the provider consent URL to redirect straight to.
      if (u.endsWith("/api/v3/connected_accounts/link")) {
        const body = JSON.parse(String(init?.body ?? "{}")) as { user_id?: string };
        // The token is bound to user_id at connection time (isolation); none yet.
        expect(body.user_id).toBeTruthy();
        return new Response(JSON.stringify({ redirect_url: CONSENT_URL }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }

      // list connected accounts for a user_id → one ACTIVE item with the token.
      if (u.includes("/api/v3/connected_accounts?")) {
        const userId = new URL(u).searchParams.get("user_ids") ?? "";
        const access_token = TOKEN[userId];
        if (!access_token) {
          return new Response(JSON.stringify({ items: [] }), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        return new Response(
          JSON.stringify({
            items: [
              {
                id: `ca_${userId}`,
                status: "ACTIVE",
                // Shopify also needs a shop field; harmless for GitHub.
                data: { access_token, shop: "acme-store" },
              },
            ],
          }),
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
  composio = await import("../lib/connectors/composio");
  github = await import("../lib/connectors/github");
  shopify = await import("../lib/connectors/shopify");
  stripe = await import("../lib/connectors/stripe");
  postgres = await import("../lib/connectors/postgres");
});

afterEach(() => {
  delete process.env.COMPOSIO_API_KEY;
  delete process.env.COMPOSIO_GITHUB_AUTH_CONFIG_ID;
  delete process.env.COMPOSIO_SHOPIFY_AUTH_CONFIG_ID;
});

describe("descriptor auth block (additive, non-breaking)", () => {
  it("oauth2 connectors declare a Composio app + token mapping onto existing keys", () => {
    expect(github.githubConnector.auth?.kind).toBe("oauth2");
    expect(github.githubConnector.auth?.composioApp).toBe("github");
    // The OAuth token maps onto the SAME credentialKey a paste fills.
    expect(github.githubConnector.auth?.tokenMapping?.token).toBe("access_token");
    expect(Object.keys(github.githubConnector.auth?.tokenMapping ?? {})).toEqual(
      github.githubConnector.credentialKeys,
    );
    expect(shopify.shopifyConnector.auth?.kind).toBe("oauth2");
    expect(shopify.shopifyConnector.auth?.composioApp).toBe("shopify");
  });

  it("api_key connectors are unchanged (no auth block ⇒ paste path)", () => {
    expect(stripe.stripeConnector.auth).toBeUndefined();
    expect(postgres.postgresConnector.auth).toBeUndefined();
    expect(composio.isOAuthConnector(stripe.stripeConnector)).toBe(false);
    expect(composio.isOAuthConnector(postgres.postgresConnector)).toBe(false);
    expect(composio.isOAuthConnector(github.githubConnector)).toBe(true);
  });
});

describe("/connect — direct redirect, graceful fallback", () => {
  it("302s an oauth2 connector STRAIGHT to the provider consent URL, no interstitial", async () => {
    enableComposio();
    const res = await connectRoute.GET(
      new Request("http://localhost/api/connectors/github/connect?account_id=default"),
      { params: { id: "github" } },
    );
    expect(res.status).toBe(302);
    const loc = res.headers.get("location")!;
    // Exactly the URL Composio returned — the provider's own consent screen.
    expect(loc).toBe(CONSENT_URL);
    // NOT a warg page in between.
    expect(loc).not.toContain("/console/");
  });

  it("returns the api-key path for an api_key connector", async () => {
    enableComposio();
    const res = await connectRoute.GET(
      new Request("http://localhost/api/connectors/postgres/connect?account_id=default"),
      { params: { id: "postgres" } },
    );
    expect(res.status).toBe(302);
    const loc = res.headers.get("location")!;
    expect(loc).toBe("http://localhost/console/settings/connectors?connect=postgres");
    expect(loc).not.toContain("composio");
  });

  it("falls back to the api-key path for oauth2 when Composio is unconfigured", async () => {
    // COMPOSIO_* unset (afterEach clears it).
    const res = await connectRoute.GET(
      new Request("http://localhost/api/connectors/github/connect?account_id=default"),
      { params: { id: "github" } },
    );
    expect(res.status).toBe(302);
    const loc = res.headers.get("location")!;
    expect(loc).toBe("http://localhost/console/settings/connectors?connect=github");
    expect(loc).not.toContain("composio");
  });
});

describe("/callback — token → credentialKeys, indistinguishable from a paste", () => {
  it("maps the granted token onto the connector's config and persists it encrypted", async () => {
    enableComposio();
    const res = await callbackRoute.GET(
      new Request("http://localhost/api/connectors/github/callback?account_id=default"),
      { params: { id: "github" } },
    );
    expect(res.status).toBe(302);
    const loc = res.headers.get("location")!;
    expect(loc).toBe("http://localhost/console/settings/connectors?connected=github");

    // The persisted blob decrypts to exactly the credentialKeys a paste would write.
    const ciphertext = await store.getStore().getConnectorCiphertext(ACCOUNT_A, "github");
    expect(ciphertext).toBeTruthy();
    const oauthConfig = JSON.parse(crypto.decryptSecret(ciphertext!)) as Record<string, unknown>;
    expect(oauthConfig).toEqual({ token: TOKEN["warg:default"] });

    // The "can't tell the difference" test: resolveCredentials reads an OAuth-written
    // config and a hand-pasted config identically.
    const fromOAuth = credentials.resolveCredentials(github.githubConnector, oauthConfig);
    const fromPaste = credentials.resolveCredentials(github.githubConnector, {
      token: TOKEN["warg:default"],
    });
    expect(fromOAuth).toEqual(fromPaste);
    expect(fromOAuth.ok && fromOAuth.credentials.token).toBe(TOKEN["warg:default"]);
  });

  it("falls back (error path) when Composio is unconfigured, without writing anything", async () => {
    const res = await callbackRoute.GET(
      new Request("http://localhost/api/connectors/shopify/callback?account_id=default"),
      { params: { id: "shopify" } },
    );
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toContain("error=oauth_unconfigured");
    // Nothing persisted for shopify.
    expect(await store.getStore().getConnectorCiphertext(ACCOUNT_A, "shopify")).toBeNull();
  });
});

describe("per-account isolation — tokens never cross accounts", () => {
  it("account B's callback resolves B's token, never A's", async () => {
    enableComposio();
    await callbackRoute.GET(
      new Request(
        "http://localhost/api/connectors/github/callback?account_id=second-account",
      ),
      { params: { id: "github" } },
    );

    const aCipher = await store.getStore().getConnectorCiphertext(ACCOUNT_A, "github");
    const bCipher = await store.getStore().getConnectorCiphertext(ACCOUNT_B, "github");
    expect(aCipher).toBeTruthy();
    expect(bCipher).toBeTruthy();

    const aConfig = JSON.parse(crypto.decryptSecret(aCipher!)) as Record<string, string>;
    const bConfig = JSON.parse(crypto.decryptSecret(bCipher!)) as Record<string, string>;
    expect(aConfig.token).toBe(TOKEN["warg:default"]);
    expect(bConfig.token).toBe(TOKEN["warg:second-account"]);
    expect(aConfig.token).not.toBe(bConfig.token);
  });
});

describe("token never leaks (urls + logs)", () => {
  it("no fetched URL and no redirect URL ever contains a token", () => {
    for (const u of fetchedUrls) {
      for (const tok of Object.values(TOKEN)) expect(u).not.toContain(tok);
    }
  });

  it("the connect URL carries no token (there is none yet at connect time)", async () => {
    enableComposio();
    const res = await connectRoute.GET(
      new Request("http://localhost/api/connectors/github/connect?account_id=default"),
      { params: { id: "github" } },
    );
    const loc = res.headers.get("location")!;
    for (const tok of Object.values(TOKEN)) expect(loc).not.toContain(tok);
  });

  it("callback logs nothing containing the token", async () => {
    enableComposio();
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
    for (const line of logged) {
      for (const tok of Object.values(TOKEN)) expect(line).not.toContain(tok);
    }
  });
});

describe("pure token mapping + normalize", () => {
  it("shopify builds a full shop domain from a returned shop slug", () => {
    const config = composio.mapConnectionToConfig(shopify.shopifyConnector.auth!, {
      data: { access_token: "shpat_x", shop: "acme-store" },
    });
    expect(config.access_token).toBe("shpat_x");
    expect(config.shop).toBe("acme-store.myshopify.com");
  });

  it("leaves an already-qualified domain untouched", () => {
    const config = composio.mapConnectionToConfig(shopify.shopifyConnector.auth!, {
      data: { access_token: "shpat_x", shop: "acme.myshopify.com" },
    });
    expect(config.shop).toBe("acme.myshopify.com");
  });
});
