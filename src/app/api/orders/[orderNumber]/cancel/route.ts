import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { cancelOrder } from "@/lib/orders/service";
import { clientIp, isSameOrigin, rateLimit } from "@/lib/security/rate-limit";

export const runtime = "nodejs";

export async function POST(req: NextRequest, ctx: { params: Promise<{ orderNumber: string }> }) {
  if (!isSameOrigin(req)) {
    return NextResponse.json({ error: "Origin tidak diizinkan." }, { status: 403 });
  }
  const limit = rateLimit(`cancel:${clientIp(req)}`, 8, 10 * 60 * 1000);
  if (!limit.ok) return NextResponse.json({ error: "Terlalu banyak permintaan." }, { status: 429 });

  const { orderNumber } = await ctx.params;
  const body = (await req.json().catch(() => null)) as { token?: string; reason?: string } | null;
  if (!body?.token) return NextResponse.json({ error: "Token tidak valid." }, { status: 400 });

  try {
    const store = getStore();
    const order = await store.getOrderByNumber(orderNumber, body.token);
    if (!order) return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
    if (order.orderStatus === "CANCELLED") {
      return NextResponse.json({ error: "Pesanan sudah dibatalkan." }, { status: 409 });
    }
    if (order.paymentStatus === "PAID" || order.orderStatus === "COMPLETED") {
      return NextResponse.json(
        { error: "Pesanan sudah dibayar. Hubungi owner GEPRRREK untuk pembatalan/refund." },
        { status: 409 }
      );
    }
    const updated = await cancelOrder(
      order.id,
      { id: null, label: `Customer (${order.whatsappNumber})` },
      body.reason?.trim() || "Dibatalkan oleh customer dari halaman pembayaran",
      { byOwner: false }
    );
    return NextResponse.json({
      ok: true,
      orderStatus: updated.orderStatus,
      paymentStatus: updated.paymentStatus,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Gagal membatalkan pesanan." },
      { status: 400 }
    );
  }
}
