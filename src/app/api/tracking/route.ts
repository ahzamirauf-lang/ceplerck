import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { trackingLookupSchema } from "@/lib/validation/schemas";
import { clientIp, isSameOrigin, rateLimit } from "@/lib/security/rate-limit";
import { getAppUrl } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) {
    return NextResponse.json({ error: "Origin tidak diizinkan." }, { status: 403 });
  }
  const limit = rateLimit(`tracking:${clientIp(req)}`, 25, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json({ error: "Terlalu banyak percobaan." }, { status: 429 });
  }
  const json = await req.json().catch(() => null);
  const parsed = trackingLookupSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Data tidak valid." }, { status: 400 });
  }
  try {
    const order = await getStore().findOrderForTracking(
      parsed.data.orderNumber.toUpperCase(),
      parsed.data.whatsappNumber
    );
    if (!order) {
      return NextResponse.json(
        { error: "Pesanan tidak ditemukan. Periksa nomor pesanan dan nomor WhatsApp." },
        { status: 404 }
      );
    }
    return NextResponse.json({
      ok: true,
      url: `${getAppUrl()}/tracking/${encodeURIComponent(order.orderNumber)}?token=${encodeURIComponent(order.trackingToken)}`,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Gagal mencari pesanan." },
      { status: 500 }
    );
  }
}
