import { NextRequest, NextResponse } from "next/server";
import { logoutAdmin } from "@/lib/auth";
import { isSameOrigin } from "@/lib/security/rate-limit";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) {
    return NextResponse.json({ error: "Origin tidak diizinkan." }, { status: 403 });
  }
  await logoutAdmin();
  return NextResponse.json({ ok: true });
}
