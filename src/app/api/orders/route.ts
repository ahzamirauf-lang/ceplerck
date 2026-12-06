import { NextRequest, NextResponse } from "next/server";
import { createOrderSchema } from "@/lib/validation/schemas";
import { placeOrder } from "@/lib/orders/service";
import { clientIp, isSameOrigin, rateLimit } from "@/lib/security/rate-limit";
import { getAppUrl } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) {
    return NextResponse.json({ error: "Origin tidak diizinkan." }, { status: 403 });
  }
  const limit = rateLimit(`order:${clientIp(req)}`, 12, 60 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Terlalu banyak percobaan. Silakan coba lagi nanti." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Body permintaan tidak valid." }, { status: 400 });
  }

  const parsed = createOrderSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data pesanan tidak valid.", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const phoneLimit = rateLimit(`order-phone:${parsed.data.whatsappNumber}`, 4, 10 * 60 * 1000);
  if (!phoneLimit.ok) {
    return NextResponse.json(
      { error: "Nomor WhatsApp ini sudah membuat beberapa pesanan. Tunggu beberapa menit atau hubungi admin." },
      { status: 429 }
    );
  }

  try {
    const { order, session, reused } = await placeOrder(parsed.data);
    return NextResponse.json({
      ok: true,
      reused,
      orderNumber: order.orderNumber,
      token: order.trackingToken,
      quantity: order.quantity,
      totalPrice: order.totalPrice,
      unitPrice: order.unitPriceSnapshot,
      sessionDate: session.sessionDate,
      paymentUrl: `${getAppUrl()}/payment/${encodeURIComponent(order.orderNumber)}?token=${encodeURIComponent(order.trackingToken)}`,
      trackingUrl: `${getAppUrl()}/tracking/${encodeURIComponent(order.orderNumber)}?token=${encodeURIComponent(order.trackingToken)}`,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Pesanan gagal dibuat.";
    const status = /kuota|penuh|minimum|ditutup|lewat|tersedia/i.test(message) ? 409 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
