/**
 * ACCOUNTS — /api/accounts
 *
 * GET → list accounts (id, slug, name). Used to populate the account picker in
 * Settings. Names are not sensitive; reads are open in v0.
 */

import { NextResponse } from "next/server";
import { getStore } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  try {
    const accounts = await getStore().listAccounts();
    return NextResponse.json({ accounts });
  } catch (err) {
    return NextResponse.json({ error: "store_error", message: String(err) }, { status: 500 });
  }
}
