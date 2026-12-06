import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { clientIp, rateLimit } from "@/lib/security/rate-limit";
import { toPublicDTO } from "@/lib/public";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const limit = rateLimit(`live:${clientIp(req)}`, 120, 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json({ error: "Terlalu banyak permintaan." }, { status: 429 });
  }
  try {
    const overview = await getStore().getPublicOverview();
    return NextResponse.json(toPublicDTO(overview), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Gagal memuat data." },
      { status: 500 }
    );
  }
}
