/**
 * OpenAI-compatible gateway endpoint.
 *
 * Point any OpenAI SDK at this base URL and set its api key to your WARG key:
 *   baseURL: "https://<host>/api/gateway/v1"
 * The SDK then calls POST /api/gateway/v1/chat/completions. We authenticate the
 * warg key, run the policy check, forward to OpenAI with the account's real
 * (decrypted) key, and return the response unchanged.
 */
import { handleGateway, OPENAI } from "@/lib/gateway";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function POST(request: Request): Promise<Response> {
  return handleGateway(request, OPENAI);
}
