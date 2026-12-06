import { NextRequest, NextResponse } from "next/server";
import { canManage, getCurrentAdmin } from "@/lib/auth";
import { isSameOrigin } from "@/lib/security/rate-limit";
import type { AdminUser } from "@/types";

type GuardResult = { admin: AdminUser } | { response: NextResponse };

export async function adminGuard(req: NextRequest, requireManage = true): Promise<GuardResult> {
  if (!isSameOrigin(req)) {
    return { response: NextResponse.json({ error: "Origin tidak diizinkan." }, { status: 403 }) };
  }
  const admin = await getCurrentAdmin();
  if (!admin) {
    return { response: NextResponse.json({ error: "Silakan login sebagai admin." }, { status: 401 }) };
  }
  if (requireManage && !canManage(admin)) {
    return {
      response: NextResponse.json(
        { error: "Role staff tidak memiliki izin untuk tindakan ini." },
        { status: 403 }
      ),
    };
  }
  return { admin };
}

export function failure(error: unknown, fallback = "Terjadi kesalahan.") {
  return NextResponse.json(
    { error: error instanceof Error ? error.message : fallback },
    { status: 400 }
  );
}
