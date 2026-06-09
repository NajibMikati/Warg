/**
 * WEBHOOK TEST FIRE — POST /api/compensation-endpoints/test
 *
 * Sends a SIGNED sample CompensationContext to the configured endpoint (single
 * attempt, 10s timeout) and returns the HTTP status, so the Connectors page
 * can verify the integration inline. The signing secret is decrypted
 * transiently for the signature only and never returned.
 */

import { NextResponse } from "next/server";
import { z } from "zod";
import { getStore } from "@/lib/store";
import { checkSecret } from "@/lib/auth";
import { decryptSecret, isEncryptionConfigured } from "@/lib/crypto";
import { signWebhookPayload } from "@/lib/executors/webhook";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ account_id: z.string().min(1).optional() });

export async function POST(request: Request): Promise<NextResponse> {
  if (!checkSecret(request).ok) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  let json: unknown = {};
  try {
    json = await request.json();
  } catch {
    /* empty body is fine */
  }
  const parsed = Body.safeParse(json ?? {});
  const accountSlug = parsed.success ? (parsed.data.account_id ?? "default") : "default";

  if (!isEncryptionConfigured()) {
    return NextResponse.json(
      { error: "encryption_unconfigured", message: "APP_ENCRYPTION_KEY is not set." },
      { status: 503 },
    );
  }

  const endpoint = await getStore().getCompensationEndpoint(accountSlug);
  if (!endpoint) {
    return NextResponse.json(
      { error: "not_configured", message: "No compensation webhook configured." },
      { status: 404 },
    );
  }

  const payload = {
    test: true,
    original: {
      id: "evt_test",
      action_type: "issue_refund",
      tool_name: "issue_refund",
      inputs: { amount_usd: 1, customer: "test_customer" },
    },
    compensation: { action_type: "charge", inputs: { amount_usd: 1, customer: "test_customer" } },
    idempotency_key: "compensate:evt_test",
    projection: null,
  };
  const rawBody = JSON.stringify(payload);
  const signature = signWebhookPayload(decryptSecret(endpoint.encrypted_signing_secret), rawBody);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(endpoint.url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-warg-signature": signature,
        "x-warg-idempotency-key": payload.idempotency_key,
      },
      body: rawBody,
      signal: controller.signal,
    });
    return NextResponse.json({ ok: res.ok, status: res.status });
  } catch (err) {
    const timedOut = err instanceof Error && err.name === "AbortError";
    return NextResponse.json({
      ok: false,
      status: 0,
      message: timedOut ? "Request timed out after 10s." : "Request failed to reach the endpoint.",
    });
  } finally {
    clearTimeout(timer);
  }
}
