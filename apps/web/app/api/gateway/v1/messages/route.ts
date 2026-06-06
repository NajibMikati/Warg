/**
 * Anthropic-compatible gateway endpoint.
 *
 * Point any Anthropic SDK at this base URL and set its api key to your WARG key:
 *   baseURL: "https://<host>/api/gateway"
 * The SDK then calls POST /api/gateway/v1/messages (with the warg key in the
 * x-api-key header). We authenticate it, run the policy check, forward to
 * Anthropic with the account's real (decrypted) key, and return it unchanged.
 */
import { handleGateway, ANTHROPIC } from "@/lib/gateway";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function POST(request: Request): Promise<Response> {
  return handleGateway(request, ANTHROPIC);
}
